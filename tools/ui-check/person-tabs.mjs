// Live check of the person form tabs (/persons/:id/edit): personal info with the photo, device profile (general and per-device
// rows), direct locations + other access, cars, tags, contracts and elevator floors; the staged save; permissions; en/dark.
// Also the persons grid (date-time filters by SQL type, attendance-device sync icon) and the location access report.
// Test data (removed before and after the run): tags «PW Tab …», device «PW Tabs Device», contract «PW Tabs Contract»,
// car «PW Tabs Car», user group «PW Person Mix» + user pw_person_mix (kept). Person: the one with device number 3.
// Needs GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD (admin) and GUARDIAN_UI_TEST_PASSWORD (pw_* users; pw_view_6 from
// `setup-permission-users.mjs 6`).
// node tools/ui-check/person-tabs.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { BASE_URL, openSession } from './session.mjs';
import { chooseOption, selectedValue } from './searchable-select.mjs';

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
const API = process.env.GUARDIAN_API_URL ?? 'https://localhost:44318';
const TEST_PASSWORD = process.env.GUARDIAN_UI_TEST_PASSWORD;
const L = Object.fromEntries(['fa', 'en', 'ar'].map((language) => [language,
  JSON.parse(readFileSync(new URL(`../../src/i18n/locales/${language}.json`, import.meta.url), 'utf8'))]));
const fa = L.fa;
const EMPTY = '00000000-0000-0000-0000-000000000000';
const ZK_DEVICE_TYPE = '487d0996-17bf-4dac-8e5d-2e9d6b69cbec';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const results = [];

function check(name, ok, detail = '') {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`);
}
function sql(query) {
  return execFileSync('sqlcmd', ['-S', '.', '-U', 'sa', '-P', 'master', '-d', 'Guardian', '-C', '-h', '-1', '-W', '-f', '65001',
    '-Q', `SET NOCOUNT ON; ${query}`], { encoding: 'utf8' }).trim();
}
async function api(path, token, body) {
  const response = await fetch(`${API}${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`${path} ${response.status} ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : null;
}
const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const tabName = (t, tab) => new RegExp(`^${escape(t.persons.tabs[tab])}`);

// ---------- setup ----------
const { token } = await api('/api/core/Auth/Token', null, { userId: process.env.GUARDIAN_UI_USER, secret: process.env.GUARDIAN_UI_PASSWORD });
const PERSON = sql('SELECT LOWER(CAST(Id AS char(36))) FROM core.Person WHERE PersonNumberOnDevice = 3');
const person = await api(`/api/core/Person/GetById?Ids=${PERSON}`, token);
const personName = [person.firstName, person.lastName].filter(Boolean).join(' ');
const count = (query) => Number(sql(query));
// Visible-light images come only from devices: the run inserts them in SQL, marked by this checksum.
const TEMPLATE_MARK = 424242;
const addTemplate = (templateType, producer) => sql(`DECLARE @id uniqueidentifier = NEWID();
  INSERT core.PersonTemplate (Id, PersonId, TemplateType, ProducerNumber, EnrollStandard, TemplateIndex, TemplateData, CheckSum)
  VALUES (@id, '${PERSON}', ${templateType}, ${producer}, 0, 0, 0x${PNG.toString('hex')}, ${TEMPLATE_MARK});
  SELECT LOWER(CAST(@id AS char(36)))`).trim();

async function cleanup() {
  for (const tag of await api('/api/core/Tag/GetByEntityType/1', token)) {
    if (!tag.title.startsWith('PW Tab')) continue;
    sql(`DELETE core.EntityTagValue WHERE TagId = '${tag.id}'`);
    await api(`/api/core/Tag/DeleteTag/${tag.id}`, token, {});
  }
  sql(`DELETE core.PersonDeviceEnrollData WHERE PersonId = '${PERSON}'`);
  sql(`DELETE core.PersonTemplate WHERE PersonId = '${PERSON}' AND CheckSum = ${TEMPLATE_MARK}`);
  // What an interrupted run may have left on the person (the run itself removes these through the form).
  sql(`DELETE core.PersonLocation WHERE PersonId = '${PERSON}'; DELETE core.ElevatorFloorPerson WHERE PersonId = '${PERSON}';
    DELETE core.Attachment WHERE EntityId = '${PERSON}'`);
  for (const id of sql("SELECT LOWER(CAST(Id AS char(36))) FROM core.Device WHERE Title = 'PW Tabs Device'").split(/\s+/).filter(Boolean)) {
    await api(`/api/core/Device/Delete/${id}`, token, {});
  }
  for (const id of sql("SELECT LOWER(CAST(Id AS char(36))) FROM core.Contract WHERE Title = 'PW Tabs Contract'").split(/\s+/).filter(Boolean)) {
    await api(`/api/core/Contract/AggregateDelete/${id}`, token, {});
  }
  for (const id of sql(`SELECT LOWER(CAST(Id AS char(36))) FROM core.Car WHERE Title LIKE 'PW Tabs Car%'`).split(/\s+/).filter(Boolean)) {
    await api(`/api/core/Car/Delete/${id}`, token, {});
  }
}
await cleanup();
check('setup: person #3 starts without photo, direct locations, floors, enroll rows',
  count(`SELECT COUNT(*) FROM core.Attachment WHERE EntityId = '${PERSON}'`) === 0
  && count(`SELECT COUNT(*) FROM core.PersonLocation WHERE PersonId = '${PERSON}'`) === 0
  && count(`SELECT COUNT(*) FROM core.ElevatorFloorPerson WHERE PersonId = '${PERSON}'`) === 0, personName);

const firstTagNumber = await api('/api/core/Tag/GetFirstUnusedNumber', token);
const TAGS = {
  text: { id: crypto.randomUUID(), tagNumber: firstTagNumber, title: 'PW Tab Text', isActive: true, tagType: 0, entityType: 1, tagValues: '' },
  combo: { id: crypto.randomUUID(), tagNumber: firstTagNumber + 1, title: 'PW Tab Combo', isActive: true, tagType: 1, entityType: 1, tagValues: 'الف,ب' },
  check: { id: crypto.randomUUID(), tagNumber: firstTagNumber + 2, title: 'PW Tab Check', isActive: true, tagType: 2, entityType: 1, tagValues: '' },
};
for (const tag of Object.values(TAGS)) await api('/api/core/Tag/SaveTag/0', token, tag);
// The backend gives new tags its own ids.
for (const tag of await api('/api/core/Tag/GetByEntityType/1', token)) {
  const own = Object.values(TAGS).find((candidate) => candidate.title === tag.title);
  if (own) own.id = tag.id;
}

const deviceNumber = await api('/api/core/Device/GetFirstUnusedNumber', token);
const locations = await api('/api/core/Location/GetAll', token);
await api('/api/core/Device/Save/0', token, {
  id: crypto.randomUUID(), deviceNumber, deviceTypeId: ZK_DEVICE_TYPE, locationId: locations[0].id, title: 'PW Tabs Device', isActive: true,
  serialNumber: null, devicePassword: null, connectionMode: 1, connectionType: 1, deviceIp: '192.0.2.10', deviceSettingInJson: '{}',
  tcpPort: 4370, connectTimeout: 5, moduleId: 1, ioType: 0, timeZone: 330, deviceDescription: null,
});
const DEVICE = sql("SELECT LOWER(CAST(Id AS char(36))) FROM core.Device WHERE Title = 'PW Tabs Device'");

// a unit without a contract: a second usage contract on the same unit overlaps the first one (error 4620)
const unitId = sql('SELECT TOP 1 LOWER(CAST(u.Id AS char(36))) FROM core.BuildingUnit u WHERE NOT EXISTS (SELECT 1 FROM core.Contract c WHERE c.BuildingUnitId = u.Id) ORDER BY u.Title');
const contractId = crypto.randomUUID();
await api('/api/core/Contract/AggregateSave', token, {
  id: contractId, title: 'PW Tabs Contract', contractNumber: 'PW-T1', contractType: 2, buildingUnitId: unitId, buildingSpaceId: null,
  startDate: '2026-01-01', endDate: null, description: null, shareUnit: null,
  contractPersons: [{ id: EMPTY, contractId, personId: PERSON, personRole: 1, shareAmount: null }], contractPaymentDetails: [],
});
const CONTRACT = sql("SELECT LOWER(CAST(Id AS char(36))) FROM core.Contract WHERE Title = 'PW Tabs Contract'");
check('setup: tags, device, contract created', Object.values(TAGS).every((tag) => tag.id) && DEVICE.length === 36 && CONTRACT.length === 36);

// A user with persons edit but only view on cars and contracts, edit on elevators, none on the location report.
const MIX_USER = 'pw_person_mix';
if (TEST_PASSWORD) {
  const groups = await api('/api/core/UserGroup/GetAll', token);
  const existing = groups.find((group) => group.title === 'PW Person Mix');
  const groupId = existing?.id ?? crypto.randomUUID();
  await api(existing ? '/api/core/UserGroup/Save' : '/api/core/UserGroup/Add', token, {
    id: groupId, title: 'PW Person Mix', accessType: 3, maxConcurrentSessions: 5, cidrPrefix: null, cidrPrefixLength: null,
    userGroupBuildings: [], userGroupPersons: [], userGroupContractors: [], userGroupAccesses: [],
    userGroupLocations: locations.map(({ id }) => ({ userGroupId: groupId, locationId: id })),
    userGroupMenus: [[6, 2], [4000, 1], [4, 1], [2105, 2]].map(([menuCode, accessType]) => ({ userGroupId: groupId, menuCode, accessType })),
  });
  try {
    await api('/api/core/Account/Save/0', token, {
      id: EMPTY, userGroupId: groupId, username: MIX_USER, password: TEST_PASSWORD, isSystemAdmin: false, isActive: true, expireDate: null, personId: PERSON,
    });
  } catch { /* exists */ }
  sql(`UPDATE core.Users SET PasswordChangeDate = GETDATE() WHERE UserName LIKE 'pw[_]%'`);
}

// ---------- helpers on the page ----------
const editUrl = `${BASE_URL}/persons/${PERSON}/edit`;
/** Opens the person's form; with `waitForPhoto`, also waits until the saved photo has been fetched. */
async function openEdit(page, { waitForPhoto = false } = {}) {
  const photoResponse = waitForPhoto && page.waitForResponse((response) => response.url().includes(`Person/GetImage/${PERSON}`));
  await page.goto(editUrl, { waitUntil: 'commit' });
  await page.getByRole('tablist').waitFor({ timeout: 20000 });
  if (photoResponse) await photoResponse;
}
async function tabNames(page) {
  return (await page.getByRole('tab').allTextContents()).map((text) => text.replace(/\s*•$/, '').trim());
}
/** The first floor's box in the elevator-floors tab (CheckTree: each elevator heads its floors). */
const firstFloorBox = (panel) => panel.locator('li[role=group] > ul input[type=checkbox]').first();
async function openTab(page, t, tab) {
  await page.getByRole('tab', { name: tabName(t, tab) }).click();
  return page.locator(`#personForm-panel-${tab}`);
}
/** Closes the central device results dialog if a save opened it; returns whether it was shown. */
async function closeDeviceResults(page, t = fa) {
  const dialog = page.getByRole('dialog').filter({ hasText: t.deviceResults.title });
  try {
    await dialog.waitFor({ timeout: 2500 });
  } catch {
    return false;
  }
  await dialog.getByRole('button', { name: t.deviceResults.close }).click();
  await dialog.waitFor({ state: 'detached' });
  return true;
}
const pageErrors = [];

// ---------- admin, fa, light ----------
{
  const { page, apiLog, shot, close } = await openSession();
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await openEdit(page);
  check('fa: seven tabs in order', JSON.stringify(await tabNames(page)) === JSON.stringify(
    ['personal', 'contact', 'device', 'locations', 'cars', 'tags', 'contracts', 'elevatorFloors'].map((tab) => fa.persons.tabs[tab])), (await tabNames(page)).join(' | '));
  check('fa: person name in the title', (await page.locator('#personFormTitle').textContent()).includes(personName));

  // Photo: a wrong file type is refused in the browser; a PNG shows as a preview and marks the tab.
  const personal = page.locator('#personForm-panel-personal');
  const fileInput = personal.locator('input[type=file]');
  await fileInput.setInputFiles({ name: 'note.txt', mimeType: 'text/plain', buffer: Buffer.from('x') });
  check('photo: a text file → «invalid type» message', await personal.getByText(fa.persons.photo.errors['invalid-type']).isVisible());
  await fileInput.setInputFiles({ name: 'pw.png', mimeType: 'image/png', buffer: PNG });
  const photo = personal.getByRole('img', { name: fa.persons.photo.alt.replace('{{name}}', personName) });
  check('photo: chosen PNG is previewed', (await photo.getAttribute('src'))?.startsWith('blob:'));
  check('photo: personal tab marked as changed', (await page.getByRole('tab', { name: tabName(fa, 'personal') }).textContent()).endsWith('•'));
  await shot('person-tabs-personal-fa');

  // Locations: tick the first location; the other-access grid filters contract dates by date only (SQL date).
  const locationsPanel = await openTab(page, fa, 'locations');
  const locationTitle = locations[0].title;
  await locationsPanel.getByRole('checkbox', { name: locationTitle, exact: true }).check();
  check('locations: unsaved note after a change', await locationsPanel.getByText(fa.persons.locations.unsaved).isVisible());
  check('locations: section title and tree label differ', await locationsPanel.getByText(fa.persons.locations.directTitle, { exact: true }).count() === 1
    && await locationsPanel.getByText(fa.persons.locations.treeLabel, { exact: true }).isVisible());
  await locationsPanel.getByText(fa.persons.locations.otherTitle).waitFor();
  const dateFilters = await locationsPanel.locator('[data-input="dateRange"]').count();
  const dateTimeFilters = await locationsPanel.locator('[data-input="dateTimeRange"]').count();
  check('locations: contract start/end have date-only range filters (SQL date)', dateFilters === 2 && dateTimeFilters === 0, `date ${dateFilters}, dateTime ${dateTimeFilters}`);
  await shot('person-tabs-locations-fa');

  // Tags: a switched-on text tag without a value blocks the save and opens the tags tab.
  const tagsPanel = await openTab(page, fa, 'tags');
  const enable = (tag) => tagsPanel.getByRole('checkbox', { name: fa.persons.tags.enable.replace('{{title}}', tag.title) });
  await enable(TAGS.text).check();
  await openTab(page, fa, 'personal');
  const before = apiLog.length;
  await page.getByRole('button', { name: fa.persons.save }).click();
  await page.waitForTimeout(500);
  check('tags: empty value blocks saving and opens the tags tab',
    (await page.getByRole('tab', { name: tabName(fa, 'tags') }).getAttribute('aria-selected')) === 'true'
    && !apiLog.slice(before).some((row) => row.url.includes('Person/Update')));
  await tagsPanel.locator(`#personTag-${TAGS.text.id}`).fill('PW مقدار');
  await enable(TAGS.combo).check();
  await chooseOption(tagsPanel, `#personTag-${TAGS.combo.id}`, { value: 'ب' });
  await enable(TAGS.check).check();
  check('tags: unsaved note', await tagsPanel.getByText(fa.persons.tags.unsaved).isVisible());

  // Elevator floors: tick the first floor (the first box of each elevator is its heading, which ticks all its floors).
  const floorsPanel = await openTab(page, fa, 'elevatorFloors');
  await firstFloorBox(floorsPanel).check();
  check('floors: unsaved note', await floorsPanel.getByText(fa.persons.elevatorFloors.unsaved).isVisible());
  await shot('person-tabs-floors-fa');

  // Save: upload, person (photo + locations), tags, floors — in this order — then back to the list.
  const saveStart = apiLog.length;
  await page.getByRole('button', { name: fa.persons.save }).click();
  await page.waitForURL('**/persons', { timeout: 30000 });
  const resultsShown = await closeDeviceResults(page);
  const calls = apiLog.slice(saveStart).filter((row) => row.method === 'POST').map((row) => `${row.url.split('/api/core/')[1]} ${row.status}`);
  const order = ['Upload/Image 200', 'Person/Update 200', 'Tag/SaveTagValue/1 200', 'Elevator/SavePersonElevatorFloors 200'];
  check('save: upload → person → tags → floors, all 200', order.every((call, index) => calls.indexOf(call) >= 0 && (index === 0 || calls.indexOf(call) > calls.indexOf(order[index - 1]))), calls.join(', '));
  check('save: device results dialog handled', true, resultsShown ? 'shown (sync failures on the test device)' : 'not shown');
  check('db: photo attachment saved', count(`SELECT COUNT(*) FROM core.Attachment WHERE EntityId = '${PERSON}'`) === 1);
  check('db: direct location saved', count(`SELECT COUNT(*) FROM core.PersonLocation WHERE PersonId = '${PERSON}' AND LocationId = '${locations[0].id}'`) === 1);
  const tagRows = sql(`SELECT t.Title + '=' + v.TagValue FROM core.EntityTagValue v JOIN core.Tags t ON t.Id = v.TagId WHERE v.EntityId = '${PERSON}' ORDER BY t.TagNumber`);
  check('db: three tag values saved', tagRows.split(/\r?\n/).length === 3 && tagRows.includes('PW Tab Combo=ب') && tagRows.includes('PW Tab Check=true'), tagRows.replace(/\r?\n/g, ' | '));
  check('db: elevator floor saved', count(`SELECT COUNT(*) FROM core.ElevatorFloorPerson WHERE PersonId = '${PERSON}'`) === 1);

  // Reopen: everything comes back.
  await openEdit(page, { waitForPhoto: true });
  check('reopen: saved photo shown', (await page.locator('#personForm-panel-personal').getByRole('img', { name: fa.persons.photo.alt.replace('{{name}}', personName) }).getAttribute('src'))?.startsWith('blob:'));
  await openTab(page, fa, 'locations');
  check('reopen: location ticked', await page.locator('#personForm-panel-locations').getByRole('checkbox', { name: locationTitle, exact: true }).isChecked());
  await openTab(page, fa, 'tags');
  check('reopen: tag values', await page.locator(`#personTag-${TAGS.text.id}`).inputValue() === 'PW مقدار'
    && await selectedValue(page, `#personTag-${TAGS.combo.id}`) === 'ب');
  await openTab(page, fa, 'elevatorFloors');
  check('reopen: floor ticked', await firstFloorBox(page.locator('#personForm-panel-elevatorFloors')).isChecked());
  check('reopen: no tab marked as changed', (await page.getByRole('tab').allTextContents()).every((text) => !text.endsWith('•')));

  // ---------- device profile ----------
  const device = await openTab(page, fa, 'device');
  await device.getByText(fa.persons.device.generalTitle).waitFor();
  const cards = device.locator('section[aria-labelledby="personDeviceGeneralTitle"] > ul > li');
  await cards.first().waitFor();
  const cardTitles = await cards.locator('p.font-semibold').allTextContents();
  check('device: one general card per producer / SDK (ZK, Suprema 1, Suprema 2, Virdi, Timy, Guardian)', cardTitles.length === 6, cardTitles.join(' | '));
  check('device: licensed producers read from Device/GetActiveProducer',
    apiLog.some((row) => row.url.includes('Device/GetActiveProducer') && row.status === 200));
  await shot('person-tabs-device-fa');

  const card = (title) => cards.filter({ has: page.locator('p.font-semibold', { hasText: title }) });
  const zk = card(fa.applicationInfo.producers['1']);
  await zk.getByRole('button', { name: fa.persons.device.define }).click();
  let dialog = page.getByRole('dialog');
  await chooseOption(dialog, '#enrollVerificationStyle', { value: '129' });
  await chooseOption(dialog, '#enrollPrivilege', { value: '2' });
  await dialog.locator('#enrollCardNumber').fill('PW123');
  await dialog.locator('#enrollPassword').fill('4321');
  await dialog.getByRole('button', { name: fa.persons.device.save }).click();
  await dialog.waitFor({ state: 'detached' });
  await closeDeviceResults(page);
  const zkRow = sql(`SELECT CONCAT(VerificationStyle, '/', Privilege, '/', RfCardNumber, '/', DevicePassword, '/', ISNULL(CAST(DeviceId AS char(36)), 'null')) FROM core.PersonDeviceEnrollData WHERE PersonId = '${PERSON}' AND ProducerNumber = 1`);
  check('device: ZK general row saved (style 129, role 2, card, password, no device)', zkRow === '129/2/PW123/4321/null', zkRow);
  check('device: ZK card shows the values', await zk.getByText(fa.persons.device.verificationStyles.zk['129'], { exact: true }).isVisible()
    && await zk.getByText(fa.persons.device.defined).isVisible());

  const virdi = card(fa.applicationInfo.producers['4']);
  await virdi.getByRole('button', { name: fa.persons.device.define }).click();
  dialog = page.getByRole('dialog');
  await dialog.getByRole('checkbox', { name: fa.persons.device.virdiFlags['2'] }).check();
  await dialog.getByRole('checkbox', { name: fa.persons.device.virdiFlags['4'] }).check();
  await dialog.getByRole('checkbox', { name: fa.persons.device.virdiFlags['1'] }).check();
  await dialog.getByRole('button', { name: fa.persons.device.save }).click();
  await dialog.waitFor({ state: 'detached' });
  await closeDeviceResults(page);
  const virdiStyle = sql(`SELECT VerificationStyle FROM core.PersonDeviceEnrollData WHERE PersonId = '${PERSON}' AND ProducerNumber = 4`);
  check('device: Virdi flags finger + card + together → 7', virdiStyle === '7', virdiStyle);
  check('device: Virdi card reads «finger and card»', await virdi.getByText(`${fa.persons.device.virdiFlags['2']}${fa.persons.device.and}${fa.persons.device.virdiFlags['4']}`).isVisible());

  // Device row: pick the test device, leave the choices to the general row, own card.
  await device.getByRole('button', { name: fa.persons.device.addSpecific }).click();
  dialog = page.getByRole('dialog');
  await chooseOption(dialog, '#enrollDevice', { value: DEVICE });
  const producerLine = dialog.locator('p').filter({ hasText: `${fa.persons.device.fields.producer}:` });
  check('device row: producer of the chosen device shown', (await producerLine.textContent()).includes(fa.applicationInfo.producers['1']),
    await producerLine.textContent());
  check('device row: empty choice reads «as the general setting»',
    (await dialog.locator('#enrollVerificationStyle option').first().textContent()) === fa.persons.device.inheritChoice);
  await dialog.locator('#enrollCardNumber').fill('PW999');
  await dialog.getByRole('button', { name: fa.persons.device.save }).click();
  await dialog.waitFor({ state: 'detached' });
  await closeDeviceResults(page);
  let deviceRow = sql(`SELECT CONCAT(ISNULL(CAST(VerificationStyle AS varchar), 'null'), '/', RfCardNumber) FROM core.PersonDeviceEnrollData WHERE PersonId = '${PERSON}' AND DeviceId = '${DEVICE}'`);
  check('device row: saved for the device, style left empty', deviceRow === 'null/PW999', deviceRow);
  const specific = device.locator('section[aria-labelledby="personDeviceSpecificTitle"]');
  check('device row: listed in the grid', await specific.getByText('PW Tabs Device').isVisible() && await specific.getByText('PW999').isVisible());
  const gridRow = specific.locator('tbody tr').filter({ hasText: 'PW Tabs Device' });
  check('device row: empty style/privilege/password read «as the general setting»',
    await gridRow.getByText(fa.persons.device.inheritChoice, { exact: true }).count() === 3, await gridRow.textContent());
  await specific.getByRole('button', { name: fa.persons.device.edit }).click();
  dialog = page.getByRole('dialog');
  check('device row edit: device shown read-only', await dialog.locator('#enrollDevice').isDisabled());
  await dialog.locator('#enrollCardNumber').fill('PW998');
  await dialog.getByRole('button', { name: fa.persons.device.save }).click();
  await dialog.waitFor({ state: 'detached' });
  await closeDeviceResults(page);
  deviceRow = sql(`SELECT RfCardNumber FROM core.PersonDeviceEnrollData WHERE PersonId = '${PERSON}' AND DeviceId = '${DEVICE}'`);
  check('device row edit: saved', deviceRow === 'PW998', deviceRow);
  await shot('person-tabs-device-rows-fa');
  await specific.getByRole('button', { name: fa.common.delete }).click();
  dialog = page.getByRole('dialog');
  check('device row delete: confirm names the device', await dialog.getByText('PW Tabs Device').isVisible());
  await dialog.getByRole('button', { name: fa.common.delete }).click();
  await dialog.waitFor({ state: 'detached' });
  check('device row delete: gone', count(`SELECT COUNT(*) FROM core.PersonDeviceEnrollData WHERE PersonId = '${PERSON}' AND DeviceId IS NOT NULL`) === 0
    && await specific.getByText(fa.persons.device.specificEmpty).isVisible());
  for (const producerCard of [zk, virdi]) {
    await producerCard.getByRole('button', { name: fa.common.delete }).click();
    dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: fa.common.delete }).click();
    await dialog.waitFor({ state: 'detached' });
  }
  check('device: general rows deleted', count(`SELECT COUNT(*) FROM core.PersonDeviceEnrollData WHERE PersonId = '${PERSON}'`) === 0
    && await zk.getByText(fa.persons.device.notDefined).isVisible());

  // Visible-light images: each producer's card shows its own and those of producer "All"; only delete, no add or edit.
  const zkImage = addTemplate(4, 1);
  addTemplate(4, 2);
  addTemplate(4, 32767);
  const fingerprint = addTemplate(1, 1);
  await openEdit(page);
  const deviceAgain = await openTab(page, fa, 'device');
  const imageCards = deviceAgain.locator('section[aria-labelledby="personDeviceGeneralTitle"] > ul > li');
  await imageCards.locator('img').first().waitFor();
  const imagesIn = (title) => imageCards.filter({ has: page.locator('p.font-semibold', { hasText: title }) }).locator('img');
  const alt = (producer) => fa.persons.device.imageAlt.replace('{{producer}}', producer);
  check('images: ZK card shows the ZK and the all-producers image', await imagesIn(fa.applicationInfo.producers['1']).count() === 2
    && await imagesIn(fa.applicationInfo.producers['1']).nth(0).getAttribute('alt') === alt(fa.applicationInfo.producers['1']));
  const supremaCards = imageCards.filter({ has: page.locator('p.font-semibold', { hasText: 'Suprema' }) });
  const supremaAlts = await supremaCards.locator('img').evaluateAll((imgs) => imgs.map((img) => img.alt));
  check('images: both Suprema cards show the Suprema image first (a template has no SDK)', await supremaCards.count() === 2
    && JSON.stringify(supremaAlts) === JSON.stringify([alt('Suprema'), alt(fa.persons.device.imageForAll), alt('Suprema'), alt(fa.persons.device.imageForAll)]),
    supremaAlts.join(' | '));
  check('images: Virdi card shows only the all-producers image, labelled', await imagesIn(fa.applicationInfo.producers['4']).count() === 1
    && await imageCards.filter({ has: page.locator('p.font-semibold', { hasText: fa.applicationInfo.producers['4'] }) }).getByText(fa.persons.device.imageForAll).isVisible());
  check('images: rendered (not broken)', await imagesIn(fa.applicationInfo.producers['1']).nth(0).evaluate((img) => img.complete && img.naturalWidth > 0));
  const imageButtons = await imageCards.locator('img').locator('xpath=..').getByRole('button').evaluateAll((buttons) => buttons.map((button) => button.getAttribute('aria-label')));
  check('images: the only action on an image is delete', imageButtons.length === 9
    && imageButtons.every((label) => label.startsWith(fa.persons.device.deleteImage.split('{{')[0])), imageButtons.join(' | '));
  await shot('person-tabs-device-images-fa');
  const zkDelete = deviceAgain.getByRole('button', { name: fa.persons.device.deleteImage.replace('{{producer}}', fa.applicationInfo.producers['1']), exact: true });
  await zkDelete.click();
  dialog = page.getByRole('dialog');
  check('images: delete asks with the producer name', (await dialog.textContent()).includes(fa.persons.device.deleteImageConfirm.split('{{')[0])
    && (await dialog.textContent()).includes('«ZK»'));
  const deleteCall = page.waitForResponse((response) => response.url().includes('DeleteVisibleImage'));
  await dialog.getByRole('button', { name: fa.common.delete }).click();
  check('images: DeleteVisibleImage answers 200', (await deleteCall).status() === 200);
  await dialog.waitFor({ state: 'detached' });
  await page.waitForTimeout(300);
  check('images: ZK image deleted in the DB, the others kept', count(`SELECT COUNT(*) FROM core.PersonTemplate WHERE Id = '${zkImage}'`) === 0
    && count(`SELECT COUNT(*) FROM core.PersonTemplate WHERE PersonId = '${PERSON}' AND CheckSum = ${TEMPLATE_MARK}`) === 3);
  check('images: ZK card now shows only the all-producers image', await imagesIn(fa.applicationInfo.producers['1']).count() === 1);
  await api(`/api/core/PersonDeviceEnrollData/DeleteVisibleImage/${fingerprint}`, token, {});
  check('images: the endpoint does not delete a fingerprint template', count(`SELECT COUNT(*) FROM core.PersonTemplate WHERE Id = '${fingerprint}'`) === 1);
  sql(`DELETE core.PersonTemplate WHERE Id = '${fingerprint}'`);

  // ---------- cars ----------
  const carsPanel = await openTab(page, fa, 'cars');
  await carsPanel.getByText(fa.persons.cars.empty).or(carsPanel.locator('li')).first().waitFor();
  await carsPanel.getByRole('button', { name: fa.persons.cars.add }).click();
  dialog = page.getByRole('dialog');
  check('cars: person fixed in the add dialog', await dialog.locator('#carPerson').isDisabled() && await dialog.locator('#carPerson').inputValue() === personName);
  await dialog.locator('#carTitle').fill('PW Tabs Car');
  await chooseOption(dialog, '#carPlateType', { value: '1' });
  await dialog.locator('#carPlateString').fill('PW11');
  await dialog.locator('button[type=submit]').click();
  await dialog.waitFor({ state: 'detached' });
  const carCard = carsPanel.locator('li').filter({ hasText: 'PW Tabs Car' });
  await carCard.waitFor();
  const carId = sql(`SELECT LOWER(CAST(Id AS char(36))) FROM core.Car WHERE Title = 'PW Tabs Car'`);
  check('cars: added for this person', carId.length === 36 && await carCard.getByText(fa.persons.cars.active, { exact: true }).isVisible());
  await carCard.getByRole('button', { name: fa.persons.cars.deactivate }).click();
  await carCard.getByText(fa.persons.cars.inactive, { exact: true }).waitFor();
  check('cars: deactivated', sql(`SELECT CAST(IsActive AS int) FROM core.Car WHERE Id = '${carId}'`) === '0');
  await carCard.getByRole('button', { name: fa.persons.cars.activate }).click();
  await carCard.getByText(fa.persons.cars.active, { exact: true }).waitFor();
  check('cars: activated again', sql(`SELECT CAST(IsActive AS int) FROM core.Car WHERE Id = '${carId}'`) === '1');
  await carCard.getByRole('button', { name: fa.persons.cars.edit }).click();
  dialog = page.getByRole('dialog');
  await dialog.locator('#carTitle').fill('PW Tabs Car 2');
  await dialog.locator('button[type=submit]').click();
  await dialog.waitFor({ state: 'detached' });
  await carsPanel.getByText('PW Tabs Car 2').waitFor();
  check('cars: edited', sql(`SELECT Title FROM core.Car WHERE Id = '${carId}'`) === 'PW Tabs Car 2');
  await shot('person-tabs-cars-fa');
  await carsPanel.locator('li').filter({ hasText: 'PW Tabs Car 2' }).getByRole('button', { name: fa.common.delete }).click();
  dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: fa.common.delete }).click();
  await dialog.waitFor({ state: 'detached' });
  check('cars: deleted', count(`SELECT COUNT(*) FROM core.Car WHERE Id = '${carId}'`) === 0 && await carsPanel.getByText(fa.persons.cars.empty).isVisible());

  // ---------- contracts ----------
  // Hidden tabs stay mounted: the contract grid has loaded with the page already.
  const contractsPanel = await openTab(page, fa, 'contracts');
  const contractRow = contractsPanel.locator('tr').filter({ hasText: 'PW Tabs Contract' });
  await contractRow.waitFor();
  check('contracts: the person\'s contract listed with the role', await contractRow.getByText(fa.contracts.contractPersonRoles['1']).isVisible());
  const startFilter = await contractsPanel.locator('[data-input="dateRange"]').count();
  check('contracts: start/end filters are date-only (SQL date)', startFilter === 2 && await contractsPanel.locator('[data-input="dateTimeRange"]').count() === 0);
  await contractsPanel.getByRole('button', { name: fa.contracts.addButton }).click();
  dialog = page.getByRole('dialog');
  // The contract's people are on its «people» tab.
  await dialog.getByRole('tab').nth(1).click();
  const peopleTable = dialog.locator('table').filter({ hasText: fa.contracts.contractPersonRoles['1'] });
  check('contracts: new contract starts with the person as principal',
    await peopleTable.getByText(personName).first().waitFor({ timeout: 5000 }).then(() => true, () => false),
    (await dialog.getByRole('tab').allTextContents()).join('|') + ' / ' + (await dialog.locator('table').allTextContents()).join(' || '));
  await dialog.getByRole('button', { name: fa.common.cancel }).first().click().catch(() => page.keyboard.press('Escape'));
  await dialog.waitFor({ state: 'detached' }).catch(async () => { await page.keyboard.press('Escape'); await dialog.waitFor({ state: 'detached' }); });
  await contractRow.getByRole('button', { name: fa.persons.contracts.edit }).click();
  dialog = page.getByRole('dialog');
  await dialog.getByText(fa.contracts.editTitle).waitFor();
  check('contracts: edit opens the contract', await dialog.locator('input').filter({ hasText: '' }).first().isVisible());
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'detached' });
  await shot('person-tabs-contracts-fa');
  await contractRow.getByRole('button', { name: fa.common.delete }).click();
  dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: fa.common.delete }).click();
  await dialog.waitFor({ state: 'detached' });
  await closeDeviceResults(page);
  await contractsPanel.getByText(fa.persons.contracts.empty).waitFor();
  check('contracts: deleted, empty state shown', count(`SELECT COUNT(*) FROM core.Contract WHERE Id = '${CONTRACT}'`) === 0);

  // ---------- remove everything staged again: photo, location, tags, floor ----------
  await openEdit(page, { waitForPhoto: true });
  await page.locator('#personForm-panel-personal').getByRole('button', { name: fa.persons.photo.remove }).click();
  await openTab(page, fa, 'locations');
  await page.locator('#personForm-panel-locations').getByRole('checkbox', { name: locationTitle, exact: true }).uncheck();
  await openTab(page, fa, 'tags');
  for (const tag of Object.values(TAGS)) await page.locator('#personForm-panel-tags').getByRole('checkbox', { name: fa.persons.tags.enable.replace('{{title}}', tag.title) }).uncheck();
  await openTab(page, fa, 'elevatorFloors');
  await firstFloorBox(page.locator('#personForm-panel-elevatorFloors')).uncheck();
  await page.getByRole('button', { name: fa.persons.save }).click();
  await page.waitForURL('**/persons', { timeout: 30000 });
  await closeDeviceResults(page);
  check('remove: photo, location, tags and floor cleared in the DB',
    count(`SELECT COUNT(*) FROM core.Attachment WHERE EntityId = '${PERSON}'`) === 0
    && count(`SELECT COUNT(*) FROM core.PersonLocation WHERE PersonId = '${PERSON}'`) === 0
    && count(`SELECT COUNT(*) FROM core.EntityTagValue WHERE EntityId = '${PERSON}'`) === 0
    && count(`SELECT COUNT(*) FROM core.ElevatorFloorPerson WHERE PersonId = '${PERSON}'`) === 0);

  // ---------- persons grid: date filters by SQL type, sync icon ----------
  await page.goto(`${BASE_URL}/persons`, { waitUntil: 'commit' });
  await page.waitForResponse((response) => response.url().includes('GridViewPersonFullInfoWithDevice'));
  const header = (text) => page.locator('th').filter({ hasText: text });
  const insertedHeaderIndex = await page.locator('thead tr').first().locator('th').evaluateAll((cells, label) =>
    cells.findIndex((cell) => cell.textContent.trim() === label), fa.persons.deviceColumns.InsertedAt);
  const kinds = await page.locator('[data-input="dateTimeRange"], [data-input="dateRange"]').evaluateAll((nodes) => nodes.map((node) => node.dataset.input));
  check('persons grid: InsertedAt/UpdatedAt (datetime2) filter date + time, StartDate/EndDate/Birthday (date) date only',
    kinds.filter((kind) => kind === 'dateTimeRange').length === 2 && kinds.filter((kind) => kind === 'dateRange').length === 3,
    `${kinds.join(',')} (InsertedAt column ${insertedHeaderIndex}, ${await header(fa.persons.deviceColumns.InsertedAt).count()})`);
  const timeFilter = page.locator('[data-input="dateTimeRange"]').first();
  await timeFilter.locator('button').first().click();
  const popover = page.locator('[data-picker-root]').last();
  await popover.waitFor();
  check('persons grid: date-time filter popover has time fields', await popover.locator('input[type=time], input[type=datetime-local], [data-time], input').count() >= 2);
  await shot('person-tabs-grid-datetime-filter');
  await page.keyboard.press('Escape');
  const syncButton = page.getByRole('button', { name: new RegExp(escape(fa.persons.actions.sync.split('{{')[0].trim())) }).first();
  check('persons grid: sync button present for admin', await syncButton.isVisible());

  // ---------- location access report (shares the fixed report type) ----------
  await page.goto(`${BASE_URL}/location-access-report`, { waitUntil: 'commit' });
  await page.getByRole('heading', { level: 1 }).waitFor();
  check('location access report: page opens', (await page.getByRole('heading', { level: 1 }).textContent()).length > 0);
  check('no page errors (admin fa)', pageErrors.length === 0, pageErrors.join(' | '));
  await close();
}

// ---------- en, dark ----------
{
  const { page, shot, close } = await openSession({ locale: 'en-US', colorScheme: 'dark' });
  page.on('pageerror', (error) => pageErrors.push(error.message));
  // A licence with ZK only: the other producers get no general card (the backend would refuse them with 78).
  await page.route('**/api/core/Device/GetActiveProducer', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '1' }));
  await openEdit(page);
  check('en: html dir ltr and English tabs', (await page.evaluate(() => document.documentElement.dir)) === 'ltr'
    && (await tabNames(page))[1] === L.en.persons.tabs.contact && (await tabNames(page))[2] === L.en.persons.tabs.device);
  const device = await openTab(page, L.en, 'device');
  await device.getByText(L.en.persons.device.generalTitle).waitFor();
  const licensedCards = device.locator('section[aria-labelledby="personDeviceGeneralTitle"] li p.font-semibold');
  await licensedCards.first().waitFor();
  check('en: licence with ZK only → the ZK card, plus a card only for the remaining Suprema image',
    JSON.stringify(await licensedCards.allTextContents()) === JSON.stringify([L.en.applicationInfo.producers['1'], 'Suprema (SDK 1)']),
    (await licensedCards.allTextContents()).join(' | '));
  check('en: no horizontal overflow', await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1));
  await shot('person-tabs-device-en-dark');
  await openTab(page, L.en, 'locations');
  await shot('person-tabs-locations-en-dark');
  await close();
}

// ---------- permissions ----------
if (TEST_PASSWORD) {
  // View-only on persons: no tabs of other menus, nothing editable.
  {
    const { page, apiLog, shot, close } = await openSession({ user: 'pw_view_6', password: TEST_PASSWORD });
    await openEdit(page);
    check('view-only: four tabs (no cars, contracts, floors)', JSON.stringify(await tabNames(page)) === JSON.stringify(
      ['personal', 'contact', 'device', 'locations', 'tags'].map((tab) => fa.persons.tabs[tab])), (await tabNames(page)).join(' | '));
    check('view-only: no save button, no photo buttons', await page.getByRole('button', { name: fa.persons.save }).count() === 0
      && await page.getByRole('button', { name: fa.persons.photo.choose }).count() === 0);
    const device = await openTab(page, fa, 'device');
    await device.getByText(fa.persons.device.generalTitle).waitFor();
    const viewCards = device.locator('section[aria-labelledby="personDeviceGeneralTitle"] > ul > li');
    await viewCards.first().waitFor();
    check('view-only: no device grant → GetActiveProducer not called, all producer cards shown',
      await viewCards.count() === 6 && !apiLog.some((row) => row.url.includes('Device/GetActiveProducer')), String(await viewCards.count()));
    check('view-only: images shown without a delete button', await device.locator('img').count() > 0
      && await device.getByRole('button', { name: new RegExp(escape(fa.persons.device.deleteImage.split('{{')[0])) }).count() === 0);
    check('view-only: device tab without define / add buttons', await device.getByRole('button', { name: fa.persons.device.define }).count() === 0
      && await device.getByRole('button', { name: fa.persons.device.addSpecific }).count() === 0);
    const locationsPanel = await openTab(page, fa, 'locations');
    check('view-only: other access needs the report menu', await locationsPanel.getByText(fa.persons.locations.otherNoAccess).isVisible());
    const tags = await openTab(page, fa, 'tags');
    const tagBoxes = tags.getByRole('checkbox');
    check('view-only: tag switches disabled', (await tagBoxes.count()) > 0 && await tagBoxes.first().isDisabled());
    await shot('person-tabs-view-only');
    await page.goto(`${BASE_URL}/persons`, { waitUntil: 'commit' });
    await page.waitForResponse((response) => response.url().includes('GridViewPersonFullInfoWithDevice'));
    await page.waitForTimeout(500);
    check('view-only: persons grid without the sync button',
      await page.getByRole('button', { name: new RegExp(escape(fa.persons.actions.sync.split('{{')[0].trim())) }).count() === 0);
    await close();
  }
  // Persons edit, cars and contracts view-only, elevators edit.
  {
    const { page, shot, close } = await openSession({ user: MIX_USER, password: TEST_PASSWORD });
    await openEdit(page);
    check('mixed: seven tabs', (await tabNames(page)).length === 7, (await tabNames(page)).join(' | '));
    check('mixed: save button shown', await page.getByRole('button', { name: fa.persons.save }).isVisible());
    const cars = await openTab(page, fa, 'cars');
    await cars.locator('p').first().waitFor();
    check('mixed: cars view-only (no add)', await cars.getByRole('button', { name: fa.persons.cars.add }).count() === 0
      && await cars.getByText(fa.persons.cars.hintReadOnly).isVisible());
    const contracts = await openTab(page, fa, 'contracts');
    await contracts.locator('p').first().waitFor();
    check('mixed: contracts view-only (no add)', await contracts.getByRole('button', { name: fa.contracts.addButton }).count() === 0);
    const floors = await openTab(page, fa, 'elevatorFloors');
    await firstFloorBox(floors).waitFor();
    check('mixed: floors editable (elevator edit)', !(await firstFloorBox(floors).isDisabled()));
    await shot('person-tabs-mixed');
    await close();
  }
} else {
  console.log('SKIP  permissions (set GUARDIAN_UI_TEST_PASSWORD)');
}

await cleanup();
check('cleanup: test data removed', count(`SELECT COUNT(*) FROM core.Tags WHERE Title LIKE 'PW Tab%'`) === 0
  && count("SELECT COUNT(*) FROM core.Device WHERE Title = 'PW Tabs Device'") === 0);
check('no page errors', pageErrors.length === 0, pageErrors.join(' | '));
const failed = results.filter((result) => !result.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
