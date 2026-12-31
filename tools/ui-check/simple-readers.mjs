// Live check of the simple readers (producer «سایر»): an antenna, a card reader, a QR reader, a keypad, or several of them in one device. Such
// a reader is wired to a board, so its form asks for no address and no connection, and it stores nobody: a person has no settings for it and
// the sync leaves it out. A door chooses it like any other reader, in the door form and in the board designer.
// The type and the building of a saved device never change: a reader of another type or in another building is a new device, which the
// door takes in place of the old one, also with the same serial number once the old one is turned off.
// The parts run at the same time, each on readers of its own. Test data: access-world.mjs (made and deleted through the API).
// Needs GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD (admin), GUARDIAN_API_URL and GUARDIAN_UI_URL; optional: GUARDIAN_UI_VIEW_USER /
// GUARDIAN_UI_VIEW_PASSWORD (view-only on the devices menu). node tools/ui-check/simple-readers.mjs
import { readFileSync } from 'node:fs';
import { BASE_URL, browserPart } from './session.mjs';
import { createResults, createWorld, fill, filterGrid, fitsSideways, formReady, gridRow, locales, openTab, sameIds, selectedTab } from './access-world.mjs';
import { designerPart, dragTo, openDesigner, saveDesign } from './board-designer-helpers.mjs';
import { confirmPicker, findRecord, openPicker, pickerText } from './equipment-picker-helpers.mjs';
import { setFilterValues } from './multiselect-filter-helpers.mjs';
import { pickerDialog } from './person-picker-helpers.mjs';
import { chooseOption, isValid, optionTexts, selectedLabel, waitForOptions } from './searchable-select.mjs';

const PRODUCER_OTHER = 32;
const TYPE_TITLES = [
  'Keypad', 'Long Range UHF Antenna', 'Other Reader', 'QR Reader', 'QR Reader + Keypad', 'RF Card + QR Reader', 'RF Card + QR Reader + Keypad',
  'RF Card Reader', 'RF Card Reader + Keypad',
];
const results = createResults();
const { check, finish } = results;
const world = await createWorld('Simple');
const { api, prefix, people } = world;
const GRID = 'Device/GridViewData';
const t = locales.fa;
const v = t.devices;
const f = t.buildingDoors.fields;
const other = t.applicationInfo.producers[PRODUCER_OTHER];
const person = people[0];
const personName = `${person.firstName} ${person.lastName}`;

const antenna = await world.addSimpleReader('آنتن', { deviceTypeId: (await api('/api/core/DeviceType/GetAllDeviceTypes')).find(({ title }) => title === 'Long Range UHF Antenna')?.id });
const [cardReader, designerReader] = [await world.addSimpleReader('کارتخوان درب'), await world.addSimpleReader('کارتخوان برد')];
const storing = await world.addReader('ریدر اثر انگشت');
const formBoard = await world.addBoard('برد فرم');
const formDoor = await world.addDoor(1, 'درب فرم', { deviceId: formBoard.id });
const SERIAL = `${prefix}-SN`;
const oldReader = await world.addSimpleReader('کارتخوان قدیمی', { serialNumber: SERIAL });
const newBuilding = await world.addBuilding('برج دو');
const newFloor = await world.addFloor(1, 'طبقه یک برج دو', newBuilding.id);
const replacedDoor = await world.addDoor(2, 'درب تعویض', { deviceId: formBoard.id, readerDeviceId: oldReader.id });
const drawnBoard = await world.addBoard('برد طراحی');
const drawnDoor = await world.addDoor(1, 'درب طراحی', { deviceId: drawnBoard.id });

const deviceOf = async (id) => (await api('/api/core/Device/GetFullInfoByIds', { ids: [id] }))[0];
const rowOf = async (title) => (await api(`/api/core/${GRID}?C=&S=&P=1&I=100000`)).rows.find((row) => row.Title === title);
const readerOf = async (door) => (await api(`/api/core/BuildingDoor/GetById/${door.id}`)).readerDeviceId;
/** A device without an address, a password or a setting of the connection. */
const hasNoAddress = (device) => device.deviceIp === null && device.tcpPort === 0 && device.devicePassword === null && device.connectionMode === 1;
const tabNames = async (dialog) => (await dialog.getByRole('tab').allInnerTexts()).map((text) => text.trim()).join(' | ');
const ALL_TABS = [v.sections.identity, v.sections.connection, v.sections.configuration].join(' | ');

/** Opens the page with the devices that have `text` in their title. */
async function openPage(page, text, texts = t) {
  const loaded = page.waitForResponse((response) => response.url().includes(GRID));
  await page.goto(`${BASE_URL}/devices`, { waitUntil: 'commit' });
  await loaded;
  await filterGrid(page, texts, texts.devices.fields.title, text, GRID);
}
async function save(page, dialog) {
  const answered = page.waitForResponse((response) => response.url().includes('/api/core/Device/Save/'));
  await dialog.locator('button[type=submit]').click();
  const response = await answered;
  if (response.status() === 200) await dialog.waitFor({ state: 'detached' });
  return { status: response.status(), body: response.request().postDataJSON() };
}
async function openAdd(page, title, buildingId = world.buildingId) {
  await page.getByRole('button', { name: v.reader.addTitle, exact: true }).click();
  const dialog = page.getByRole('dialog', { name: v.reader.addTitle });
  await waitForOptions(dialog, '#deviceType', TYPE_TITLES.length);
  await waitForOptions(dialog, '#deviceBuilding', 2);
  await dialog.locator('#deviceTitle').fill(title);
  await chooseOption(dialog, '#deviceBuilding', { value: buildingId });
  return dialog;
}
async function openEdit(page, title, texts = t) {
  await gridRow(page, title).getByRole('button', { name: texts.devices.reader.editTitle }).click();
  const dialog = page.getByRole('dialog', { name: `${texts.devices.reader.editTitle} - ${title}` });
  await dialog.waitFor();
  return dialog;
}
/** The cells of a row by the headings of the grid. */
async function cellsOf(page, title) {
  const headers = (await page.locator('thead tr.grid-view-headings th').allInnerTexts()).map((text) => text.trim());
  const cells = (await gridRow(page, title).locator('td').allInnerTexts()).map((text) => text.trim());
  return (heading) => cells[headers.findIndex((text) => text.startsWith(heading))];
}

async function formPart({ page, shot }) {
  const title = `${prefix} کارتخوان تازه`;
  await openPage(page, title);
  let dialog = await openAdd(page, title);
  const types = await optionTexts(dialog, '#deviceType');
  check('the nine types of the simple readers stand together at the end of the types of a reader', types.slice(-TYPE_TITLES.length).join(' | ') === TYPE_TITLES.join(' | '), types.join(' | '));
  check('the type of a new reader is still to be chosen', !await isValid(dialog, '#deviceType') && await dialog.getByText(v.fixedAfterSaveHint).isVisible());
  await chooseOption(dialog, '#deviceType', { value: world.readerType.id });
  check('a reader that stores people has its three tabs and no hint', await tabNames(dialog) === ALL_TABS && await dialog.getByText(v.simpleReaderHint).count() === 0);
  await openTab(dialog, v.sections.connection);
  await dialog.locator('#deviceIp').fill('10.96.0.7');
  await dialog.locator('#devicePassword').fill('typed');
  await openTab(dialog, v.sections.configuration);
  await dialog.locator('label', { hasText: v.settings.isMasterDevice }).locator('input').check();
  await openTab(dialog, v.sections.identity);
  await chooseOption(dialog, '#deviceType', { label: 'RF Card Reader' });
  check('a simple reader has only its own fields, and the form says why', await tabNames(dialog) === v.sections.identity && await dialog.getByText(v.simpleReaderHint).isVisible()
    && await dialog.locator('#deviceIp, #deviceTcpPort, #deviceConnectionMode, #devicePassword, #deviceTimeZone').count() === 0, await tabNames(dialog));
  await shot('simple-reader-form');
  await chooseOption(dialog, '#deviceType', { value: world.readerType.id });
  await openTab(dialog, v.sections.connection);
  check('back to the other type, what was typed is still there', await dialog.locator('#deviceIp').inputValue() === '10.96.0.7' && await dialog.locator('#devicePassword').inputValue() === 'typed');
  await openTab(dialog, v.sections.identity);
  await chooseOption(dialog, '#deviceType', { label: 'RF Card Reader' });
  let { status, body } = await save(page, dialog);
  check('it is saved, and nothing of the other type is sent', status === 200 && hasNoAddress(body) && body.deviceSettingInJson === '{}', JSON.stringify(body));
  await gridRow(page, title).waitFor();
  const { Id: id } = await rowOf(title);
  let device = await deviceOf(id);
  check('stored without an address, as a device without people', hasNoAddress(device) && device.producerNumber === PRODUCER_OTHER && device.hasUserStorage === false && device.deviceTypeTitle === 'RF Card Reader', JSON.stringify(device));

  // The type and the building of a saved device never change: the form shows them, says what to do instead and does not read the list of the types.
  let typeReadings = 0;
  const countReadings = (request) => { typeReadings += Number(request.url().includes('/DeviceType/GetAllDeviceTypes')); };
  page.on('request', countReadings);
  dialog = await openEdit(page, title);
  await waitForOptions(dialog, '#deviceBuilding', 2);
  check('its edit form has one tab; its type and its building are shown but cannot be changed', await tabNames(dialog) === v.sections.identity && await dialog.getByText(v.simpleReaderHint).isVisible()
    && await dialog.locator('#deviceType').isDisabled() && await selectedLabel(dialog, '#deviceType') === 'RF Card Reader'
    && await dialog.locator('#deviceBuilding').isDisabled() && await selectedLabel(dialog, '#deviceBuilding') === world.buildingTitle && await dialog.getByText(v.errors['type-or-building-cannot-change']).isVisible());
  await shot('simple-reader-edit');
  await dialog.locator('#deviceSerialNumber').fill(`${prefix}-RF`);
  ({ status, body } = await save(page, dialog));
  page.off('request', countReadings);
  device = await deviceOf(id);
  check('an edit keeps the type, without an address', status === 200 && typeReadings === 0 && sameIds([body.deviceTypeId], [device.deviceTypeId]) && device.serialNumber === `${prefix}-RF`
    && device.deviceTypeTitle === 'RF Card Reader' && hasNoAddress(device), JSON.stringify(device));

  // Another type or another building that reaches the server all the same.
  for (const [name, change] of [['type', { deviceTypeId: world.readerType.id, deviceIp: '10.96.0.8', tcpPort: 4370 }], ['building', { buildingId: newBuilding.id }]]) {
    await page.route('**/Device/Save/1', (route) => route.continue({ postData: JSON.stringify({ ...route.request().postDataJSON(), ...change }) }));
    dialog = await openEdit(page, title);
    await dialog.locator('#deviceSerialNumber').fill(`${prefix}-RF2`);
    ({ status } = await save(page, dialog));
    await dialog.locator('.alert', { hasText: v.errors['type-or-building-cannot-change'] }).waitFor();
    check(`the server refuses another ${name} and changes nothing`, status === 500 && await selectedTab(dialog) === v.sections.identity && JSON.stringify(await deviceOf(id)) === JSON.stringify(device), JSON.stringify(await deviceOf(id)));
    await page.unroute('**/Device/Save/1');
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'detached' });
  }
  await gridRow(page, title).getByRole('button', { name: t.common.delete }).click();
  await page.getByRole('dialog').last().getByRole('button', { name: t.common.delete }).click();
  await gridRow(page, title).waitFor({ state: 'detached' });
  check('it is deleted', !await rowOf(title));
}

async function gridPart({ page, shot }) {
  await openPage(page, prefix);
  let cell = await cellsOf(page, antenna.title);
  check('its row: the producer «سایر», its type and no connection mode', cell(v.fields.producer) === other && cell(v.fields.deviceType) === 'Long Range UHF Antenna' && cell(v.fields.connectionMode) === '—',
    [cell(v.fields.producer), cell(v.fields.deviceType), cell(v.fields.connectionMode)].join(' | '));
  cell = await cellsOf(page, storing.title);
  check('the row of another reader keeps its connection mode', cell(v.fields.connectionMode) === v.connectionModes[1], cell(v.fields.connectionMode));
  const loaded = page.waitForResponse((response) => response.url().includes(GRID));
  await setFilterValues(page, fill(t.gridView.filterColumn, { column: v.fields.producer }), [PRODUCER_OTHER]);
  await loaded;
  await gridRow(page, storing.title).waitFor({ state: 'detached' });
  const shown = await page.locator('tr.grid-view-row').allInnerTexts();
  check('the producer filter finds the simple readers', shown.length >= 3 && shown.every((text) => text.includes(other)) && await gridRow(page, antenna.title).isVisible(), shown.join(' / '));
  await shot('simple-readers-grid');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'CSV' }).click()]);
  const line = readFileSync(await download.path(), 'utf8').split(/\r?\n/).find((text) => text.includes(antenna.title)) ?? '';
  check('the file has the same texts', line.includes(other) && line.includes('Long Range UHF Antenna') && line.includes('—') && !line.includes(v.connectionModes[1]), line);

  await gridRow(page, antenna.title).locator('td').first().click();
  await page.locator('#device-section-identity').waitFor();
  const identity = await page.locator('section[aria-labelledby=device-section-identity]').innerText();
  check('its page: the fields of the reader and the hint, nothing of a connection', identity.includes('Long Range UHF Antenna') && identity.includes(v.simpleReaderHint) && identity.includes(world.floorTitle)
    && await page.locator('#device-section-connection, #device-section-configuration').count() === 0, identity);
  await shot('simple-reader-detail');
}

async function doorPart({ page, shot }) {
  await page.goto(`${BASE_URL}/devices/${formBoard.id}`, { waitUntil: 'commit' });
  const row = page.locator('tbody tr', { hasText: formDoor.title });
  await row.waitFor();
  await row.getByRole('button', { name: t.buildingDoors.editTitle }).click();
  const dialog = page.getByRole('dialog', { name: `${t.buildingDoors.editTitle} - ${formDoor.title}` });
  await formReady(dialog);
  const field = dialog.locator('#doorReader');
  const picker = await openPicker(field, f.readerDevice);
  const record = await findRecord(picker, t, cardReader.title);
  check('the picker of a door lists it with its type', (await record.innerText()).includes('RF Card Reader') && (await record.innerText()).includes(other), await record.innerText());
  await shot('simple-reader-picker');
  await record.locator('input.grid-view-checkbox').check();
  await confirmPicker(picker, t);
  check('the door form shows the choice', (await pickerText(field)).startsWith(cardReader.title), await pickerText(field));
  const answered = page.waitForResponse((response) => response.url().includes('/api/core/BuildingDoor/Save/'));
  await dialog.locator('button[type=submit]').click();
  check('the door is saved with it', (await answered).status() === 200);
  await dialog.waitFor({ state: 'detached' });
  await page.locator('tbody tr', { hasText: cardReader.title }).waitFor();
  check('stored', sameIds([await readerOf(formDoor)], [cardReader.id]) && sameIds([(await deviceOf(cardReader.id)).doorId], [formDoor.id]));
  await page.goto(`${BASE_URL}/devices/${cardReader.id}`, { waitUntil: 'commit' });
  await page.locator('#device-section-identity').waitFor();
  check('the page of the reader names its door', new RegExp(`${v.fields.door}\\s*${formDoor.title}`).test(await page.locator('section[aria-labelledby=device-section-identity]').innerText())
    && await page.getByText(v.detail.withoutDoor).count() === 0);
}

/** A door needs a reader of another type and in another building: the old one is turned off, a new one with its serial number is defined and the door takes it. */
async function replacePart({ page, shot }) {
  const title = `${prefix} ریدر جایگزین`;
  const doorOf = async () => (await api('/api/core/BuildingDoor/SearchFullInfo', { filter: { ids: [replacedDoor.id] } }))[0];
  await openPage(page, prefix);
  const fillNewReader = async () => {
    const form = await openAdd(page, title, newBuilding.id);
    await chooseOption(form, '#deviceFloor', { value: newFloor.id });
    await chooseOption(form, '#deviceType', { label: 'RF Card + QR Reader' });
    await form.locator('#deviceSerialNumber').fill(SERIAL);
    return form;
  };
  let dialog = await fillNewReader();
  const refused = await save(page, dialog);
  await dialog.getByText(v.errors['serial-number-must-be-unique']).waitFor();
  check('two active devices never have the same serial number', refused.status === 500 && !await rowOf(title));
  await shot('simple-reader-same-serial');
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'detached' });

  dialog = await openEdit(page, oldReader.title);
  await dialog.locator('label', { hasText: v.fields.isActive }).locator('input').uncheck();
  check('the reader of a door is turned off in its form', (await save(page, dialog)).status === 200 && (await deviceOf(oldReader.id)).isActive === false);
  dialog = await fillNewReader();
  check('now a new reader with the same serial number is defined, of the other type and in the other building', (await save(page, dialog)).status === 200);
  const { Id: newId } = await rowOf(title);

  await page.goto(`${BASE_URL}/devices/${formBoard.id}`, { waitUntil: 'commit' });
  const row = page.locator('tbody tr', { hasText: replacedDoor.title });
  await row.waitFor();
  await row.getByRole('button', { name: t.buildingDoors.editTitle }).click();
  dialog = page.getByRole('dialog', { name: `${t.buildingDoors.editTitle} - ${replacedDoor.title}` });
  await formReady(dialog);
  const field = dialog.locator('#doorReader');
  check('the door still has the old one', (await pickerText(field)).startsWith(oldReader.title), await pickerText(field));
  const picker = await openPicker(field, f.readerDevice);
  await (await findRecord(picker, t, title)).locator('input.grid-view-checkbox').check();
  await confirmPicker(picker, t);
  const answered = page.waitForResponse((response) => response.url().includes('/api/core/BuildingDoor/Save/'));
  await dialog.locator('button[type=submit]').click();
  check('the door takes the new one', (await answered).status() === 200 && sameIds([await readerOf(replacedDoor)], [newId]));
  await dialog.waitFor({ state: 'detached' });
  const door = await doorOf();
  check('the door stands where its new reader is', sameIds([replacedDoor.buildingId, replacedDoor.buildingFloorId], [world.buildingId, world.floorId])
    && sameIds([door.buildingId, door.buildingFloorId], [newBuilding.id, newFloor.id]), JSON.stringify(door));
  const old = await deviceOf(oldReader.id);
  check('the old one stays as it was: its type, building and serial number, turned off, without a door', old.deviceTypeTitle === 'RF Card Reader' && old.serialNumber === SERIAL
    && sameIds([old.buildingId], [world.buildingId]) && old.isActive === false && old.doorId === null, JSON.stringify(old));
  await page.locator('tbody tr', { hasText: title }).waitFor();
  await shot('simple-reader-replaced');
}

async function drawnPart({ page, shot, element, canvas, node, item, point, lines }) {
  const d = t.boardDesigner;
  await openDesigner(page, drawnBoard.id, drawnDoor.title);
  await element(d.kinds.reader).dragTo(canvas, { targetPosition: { x: 420, y: 480 } });
  const picker = pickerDialog(page, d.kinds.reader);
  await (await findRecord(picker, t, designerReader.title)).locator('input.grid-view-checkbox').check();
  await confirmPicker(picker, t);
  await dragTo(page, point(item(designerReader.title), 'right'), node(drawnDoor.title));
  check('the board designer connects it to a door', await lines('reader').count() === 1 && await node(designerReader.title).isVisible());
  await shot('simple-reader-designer');
  await saveDesign(page);
  check('and saves it', sameIds([await readerOf(drawnDoor)], [designerReader.id]));
}

async function personPart({ page, shot }) {
  await page.goto(`${BASE_URL}/persons/${person.id}/edit`, { waitUntil: 'commit' });
  await page.getByRole('tab', { name: t.persons.tabs.device, exact: true }).click();
  const cards = page.locator('section[aria-labelledby="personDeviceGeneralTitle"] > ul > li');
  await cards.first().waitFor();
  const titles = (await cards.allInnerTexts()).map((text) => text.split('\n')[0].trim());
  check('a person has no general settings for the simple readers', titles.length > 0 && !titles.some((text) => text.startsWith(other)) && titles.some((text) => text.startsWith(t.applicationInfo.producers[1])), titles.join(' | '));
  await page.getByRole('button', { name: t.persons.device.addSpecific }).click();
  const dialog = page.getByRole('dialog').last();
  await waitForOptions(dialog, '#enrollDevice', 1);
  const devices = await optionTexts(dialog, '#enrollDevice');
  const isOffered = (title) => devices.some((text) => text.includes(` - ${title} (`));
  check('and none for one of them', isOffered(storing.title) && isOffered(formBoard.title) && ![antenna, cardReader, designerReader].some(({ title }) => isOffered(title)), devices.join(' | '));
  await shot('simple-reader-person');
}

async function syncPart({ page, shot }) {
  const grid = 'Person/GridViewPersonFullInfoWithDevice';
  const loaded = page.waitForResponse((response) => response.url().includes(grid));
  await page.goto(`${BASE_URL}/persons`, { waitUntil: 'commit' });
  await loaded;
  await filterGrid(page, t, t.persons.fields.lastName, person.lastName, grid);
  const synced = page.waitForResponse((response) => response.url().toLowerCase().includes(`/communication/syncperson/${person.id}`));
  await page.getByRole('button', { name: fill(t.persons.actions.sync, { name: personName }), exact: true }).first().click();
  const answer = await (await synced).json();
  const dialog = page.getByRole('dialog').filter({ hasText: fill(t.persons.sync.title, { name: personName }) });
  if (answer.length === 0) {
    await dialog.getByText(t.persons.sync.noResults).waitFor();
    console.log('     (not covered: the automatic sync of this server is off, so nothing was sent)');
    return;
  }
  await dialog.locator('tbody tr').first().waitFor();
  const text = await dialog.innerText();
  check('the sync of a person has a row for a reader that stores people and none for a simple one', text.includes(storing.title) && ![antenna, cardReader, designerReader].some(({ title }) => text.includes(title)), text);
  await shot('simple-reader-sync');
}

async function aboutPart({ page, shot }) {
  await page.goto(`${BASE_URL}/about`, { waitUntil: 'commit' });
  const entry = page.locator('li', { hasText: other }).last();
  await entry.waitFor();
  check('the system information lists «سایر» as active', (await entry.innerText()).replace(/\s+/g, ' ').trim() === `${other} ${t.applicationInfo.licensed}`, await entry.innerText());
  await shot('simple-reader-about');
}

async function viewOnlyPart({ page, shot }) {
  await openPage(page, antenna.title);
  check('view-only: its row has no buttons', await gridRow(page, antenna.title).isVisible() && await gridRow(page, antenna.title).getByRole('button').count() === 0);
  await gridRow(page, antenna.title).locator('td').first().click();
  await page.locator('#device-section-identity').waitFor();
  check('view-only: its page without an edit button', await page.getByText(v.simpleReaderHint).isVisible() && await page.getByRole('button', { name: v.reader.editTitle }).count() === 0);
  await shot('simple-reader-view-only');
}

const languagePart = (language, locale, colorScheme, width) => browserPart(results, `${language} ${colorScheme} ${width}`, async ({ page, shot }) => {
  const texts = locales[language];
  await openPage(page, antenna.title, texts);
  const dialog = await openEdit(page, antenna.title, texts);
  await waitForOptions(dialog, '#deviceBuilding', 1);
  check(`${language} ${width}: the form with its hints fits`, await dialog.getByText(texts.devices.simpleReaderHint).isVisible() && await dialog.getByText(texts.devices.errors['type-or-building-cannot-change']).isVisible()
    && await tabNames(dialog) === texts.devices.sections.identity && await fitsSideways(dialog));
  await page.waitForTimeout(300); // the drop-downs fade in when their lists are read
  await shot(`simple-reader-form-${language}-${colorScheme}-${width}`);
  await page.goto(`${BASE_URL}/devices/${antenna.id}`, { waitUntil: 'commit' });
  await page.locator('#device-section-identity').waitFor();
  check(`${language} ${width}: its page fits`, await page.getByText(texts.devices.simpleReaderHint).isVisible() && await fitsSideways(page.locator('html')));
  await shot(`simple-reader-detail-${language}-${colorScheme}-${width}`);
}, { language, locale, colorScheme, width });

try {
  await Promise.all([
    browserPart(results, 'the form', formPart), browserPart(results, 'the grid and the page of a reader', gridPart), browserPart(results, 'the reader of a door', doorPart),
    designerPart(results, 'the board designer', drawnPart), browserPart(results, 'the devices of a person', personPart),
  ]);
  await Promise.all([
    browserPart(results, 'another reader for a door', replacePart),
    browserPart(results, 'the sync of a person', syncPart), browserPart(results, 'the system information', aboutPart),
    languagePart('en', 'en-US', 'dark', 1440), languagePart('ar', 'ar-SA', 'light', 390),
    ...(process.env.GUARDIAN_UI_VIEW_USER
      ? [browserPart(results, 'a view-only user', viewOnlyPart, { user: process.env.GUARDIAN_UI_VIEW_USER, password: process.env.GUARDIAN_UI_VIEW_PASSWORD })] : []),
  ]);
} finally {
  await world.cleanup();
}
finish();
