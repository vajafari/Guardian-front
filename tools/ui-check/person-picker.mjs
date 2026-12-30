import { chooseOption, optionTexts } from './searchable-select.mjs';
// Live check of choosing people on a grid (PersonPickerField / PersonPickerDialog) instead of drop-downs:
// - car form on /cars: type shows «شخصی» only, the person is chosen in single mode (radios, a row click chooses, a double
//   click chooses and confirms, required → translated message, reopen shows the chosen person ticked), saved, and fixed on
//   edit; the person's own cars tab has no type field;
// - user group: multiple mode in add (choices kept between openings) and edit (saved people open ticked, «selected only»);
// - access group: chips, removing a chip, reopen shows only what is left; Escape closes only the picker;
// - reservation: the reserver cannot be ticked again as a companion;
// - door access report: the chosen people are sent with the report;
// - a user with the cars menu but not the persons menu gets the summary grid; en / dark layout.
// Test data: car «PW Picker Car» (removed before and after), user group «PW Picker Group» (kept, with the first two people).
// Needs GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD (admin), GUARDIAN_UI_TEST_PASSWORD (pw_check_edit_4: the contracts menu, not the persons menu);
// GUARDIAN_UI_DB names the database (default Guardian). node tools/ui-check/person-picker.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { BASE_URL, openSession } from './session.mjs';
import { choosePeople, findPerson, personRowIn, pickerDialog } from './person-picker-helpers.mjs';

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
const API = process.env.GUARDIAN_API_URL ?? 'https://localhost:44318';
const L = Object.fromEntries(['fa', 'en'].map((language) => [language,
  JSON.parse(readFileSync(new URL(`../../src/i18n/locales/${language}.json`, import.meta.url), 'utf8'))]));
const fa = L.fa;
const results = [];
const pageErrors = [];

function check(name, ok, detail = '') {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`);
}
function sql(query) {
  return execFileSync('sqlcmd', ['-S', '.', '-U', 'sa', '-P', 'master', '-d', process.env.GUARDIAN_UI_DB ?? 'Guardian', '-C', '-h', '-1', '-W', '-f', '65001',
    '-Q', `SET NOCOUNT ON; ${query}`], { encoding: 'utf8' }).trim();
}
async function call(path, token, body) {
  const response = await fetch(`${API}${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`${path} ${response.status} ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : null;
}
const fill = (template, values) => Object.entries(values).reduce((text, [key, value]) => text.replace(`{{${key}}}`, value), template);
const cleanup = () => sql(`DELETE core.CarPerson WHERE CarId IN (SELECT Id FROM core.Car WHERE Title = 'PW Picker Car');
  DELETE core.Car WHERE Title = 'PW Picker Car'`);

// Two active people with both names, by device number (ids from SQL; names from the API, sqlcmd garbles Persian).
const { token } = await call('/api/core/Auth/Token', null, { userId: process.env.GUARDIAN_UI_USER, secret: process.env.GUARDIAN_UI_PASSWORD });
const ids = sql(`SELECT TOP 2 LOWER(CONVERT(varchar(36), Id)) FROM core.Person
  WHERE IsActive = 1 AND ISNULL(FirstName, '') <> '' AND ISNULL(LastName, '') <> ''
    AND NOT EXISTS (SELECT 1 FROM core.Person o WHERE o.Id <> Person.Id AND o.FirstName = Person.FirstName AND o.LastName = Person.LastName)
  ORDER BY PersonNumberOnDevice`).split(/\r?\n/).map((line) => line.trim());
const summaries = await call('/api/core/Person/GetSummaryByIds', token, { ids });
const people = ids.map((id) => summaries.find((person) => person.id.toLowerCase() === id))
  .map(({ id, firstName, lastName }) => ({ id: id.toLowerCase(), first: firstName, last: lastName, name: `${firstName} ${lastName}` }));
const [p1, p2] = people;
console.log('people:', p1.name, '/', p2.name);
cleanup();

// A user group that already has both people (edit mode must open them ticked).
const groups = await call('/api/core/UserGroup/GetAll', token);
const groupId = groups.find((group) => group.title === 'PW Picker Group')?.id ?? crypto.randomUUID();
await call(groups.some((group) => group.id === groupId) ? '/api/core/UserGroup/Save' : '/api/core/UserGroup/Add', token, {
  id: groupId, title: 'PW Picker Group', accessType: 4, maxConcurrentSessions: 5, cidrPrefix: null, cidrPrefixLength: null,
  userGroupBuildings: [], userGroupContractors: [], userGroupAccesses: [], userGroupMenus: [],
  userGroupPersons: [p1, p2].map(({ id }) => ({ userGroupId: groupId, personId: id })),
});

const radioOf = (picker, person) => personRowIn(picker, person).first().locator('input.grid-view-checkbox');
const confirmPicker = async (picker) => {
  await picker.getByRole('button', { name: fa.common.confirmTitle, exact: true }).click();
  await picker.waitFor({ state: 'detached' });
};
/** Waits (up to 5 s) for the element's text to become `text`: names of newly chosen people are read back from the API. */
async function hasText(locator, text) {
  for (let attempt = 0; attempt < 25; attempt += 1) {
    if ((await locator.textContent())?.includes(text)) return true;
    await locator.page().waitForTimeout(200);
  }
  return false;
}
const selectedOnlyRows = async (picker) => {
  await picker.getByLabel(fa.picker.selectedOnly).check();
  await picker.page().waitForTimeout(800);
  return picker.locator('tr.grid-view-row').count();
};

// ---------- admin, fa ----------
{
  const { page, shot, close } = await openSession();
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await page.goto(`${BASE_URL}/cars`, { waitUntil: 'commit' });
  await page.waitForResponse((response) => response.url().includes('Car/GridView'));
  await page.getByRole('button', { name: fa.cars.addButton }).click();
  const dialog = page.getByRole('dialog').filter({ has: page.locator('#carTitle') });
  await dialog.locator('#carTitle').waitFor();

  const types = await optionTexts(dialog, '#carType');
  check('car: the standalone form shows the car type, «شخصی» only', types.length === 1 && types[0] === fa.cars.carTypes['1'], types.join(','));
  const summary = dialog.locator('#carPersonSummary');
  check('car: person field is a grid button, nothing chosen', await dialog.locator('select#carPerson').count() === 0
    && await summary.textContent() === fa.personPicker.none);

  // Required: saving without a person is blocked with the translated message.
  await dialog.locator('#carTitle').fill('PW Picker Car');
  const plate = String(10 + Math.floor(Math.random() * 89));
  await dialog.locator('#carPlateString').fill(plate);
  await chooseOption(dialog, '#carPlateString-1', { value: 'ب' });
  await dialog.locator('#carPlateString-2').fill('357');
  await dialog.locator('#carPlateString-3').fill('91');
  let sent = false;
  const onRequest = (request) => { if (request.url().includes('AddPersonCar')) sent = true; };
  page.on('request', onRequest);
  await dialog.locator('button[type=submit]').click();
  await page.waitForTimeout(800);
  page.off('request', onRequest);
  const message = await dialog.locator('div:has(> div #carPerson) > input[required][aria-hidden="true"]').evaluate((input) => input.validationMessage);
  check('car: no person → save blocked with «choose a person» message', !sent && message === fa.personPicker.required, message);

  // Single mode: radios, no «select page» box; a row click chooses, another row replaces it.
  await dialog.locator('#carPerson').click();
  let picker = pickerDialog(page, fa.cars.fields.person);
  await picker.waitFor();
  await picker.locator('tr.grid-view-row').first().waitFor();
  check('single: hint, radios per row, no select-all box', await picker.getByText(fa.personPicker.singleHint).isVisible()
    && await picker.locator('tbody input[type=radio]').count() > 0 && await picker.locator('tbody input[type=checkbox].grid-view-checkbox').count() === 0
    && await picker.locator('thead input.grid-view-checkbox').count() === 0);
  let row = await findPerson(picker, fa, p1);
  await row.locator('td').nth(2).click();
  check('single: a click on the row chooses it', await radioOf(picker, p1).isChecked());
  row = await findPerson(picker, fa, p2);
  await row.locator('td').nth(2).click();
  check('single: choosing another person replaces the first', await radioOf(picker, p2).isChecked()
    && await picker.getByText(fill(fa.gridView.selectionCount, { count: 1 })).isVisible());
  await shot('person-picker-single-fa');
  await page.keyboard.press('Escape');
  await picker.waitFor({ state: 'detached' });
  check('Escape: closes only the picker, nothing chosen, car form still open',
    await dialog.locator('#carTitle').isVisible() && await summary.textContent() === fa.personPicker.none);

  await choosePeople(page, fa, dialog.locator('#carPerson'), fa.cars.fields.person, [p2]);
  check('confirm: the chosen person is shown in the form', await hasText(summary, p2.name), await summary.textContent());
  await dialog.locator('#carPerson').click();
  picker = pickerDialog(page, fa.cars.fields.person);
  await findPerson(picker, fa, p2);
  check('reopen: the chosen person opens ticked', await radioOf(picker, p2).isChecked());
  await picker.getByLabel(fa.persons.searchPlaceholder, { exact: true }).fill('');
  await picker.getByLabel(fa.persons.searchPlaceholder, { exact: true }).press('Enter');
  check('reopen: «selected only» shows just that person', await selectedOnlyRows(picker) === 1);
  await picker.getByLabel(fa.picker.selectedOnly).uncheck();
  row = await findPerson(picker, fa, p1);
  await row.locator('td').nth(2).dblclick();
  await picker.waitFor({ state: 'detached' });
  check('double click: chooses and confirms', await hasText(summary, p1.name), await summary.textContent());
  await shot('person-picker-car-form-fa');

  const added = page.waitForResponse((response) => response.url().includes('AddPersonCar'));
  await dialog.locator('button[type=submit]').click();
  const addResponse = await added;
  await dialog.waitFor({ state: 'detached' });
  const owner = sql(`SELECT LOWER(CONVERT(varchar(36), cp.PersonId)) FROM core.CarPerson cp JOIN core.Car c ON c.Id = cp.CarId WHERE c.Title = 'PW Picker Car'`);
  check('save: the car is added for the chosen person, as a personal car', addResponse.status() === 200 && owner === p1.id
    && sql("SELECT CarType FROM core.Car WHERE Title = 'PW Picker Car'") === '1', `${owner} / ${p1.id}`);

  // Edit: the person is fixed, the type shown and locked.
  // The cars grid holds hundreds of rows, so the car is found by its title; a text filter searches on Enter.
  const carFiltered = page.waitForResponse((response) => /Car\/GridView/u.test(response.url())
    && (new URL(response.url()).searchParams.get('C') ?? '').includes('PW Picker Car'));
  const carTitleFilter = page.locator('tr.grid-view-filters input').first();
  await carTitleFilter.fill('PW Picker Car');
  await carTitleFilter.press('Enter');
  await carFiltered;
  const carRow = page.locator('tr.grid-view-row', { hasText: 'PW Picker Car' }).first();
  await carRow.waitFor();
  await carRow.locator('.grid-view-row-actions button').first().click();
  await dialog.locator('#carTitle').waitFor();
  check('edit: person shown and fixed, type «شخصی» locked', await dialog.locator('input#carPerson').isDisabled()
    && await dialog.locator('input#carPerson').inputValue() === p1.name && await dialog.locator('#carType').isDisabled()
    && await dialog.locator('#carType').getAttribute('data-value') === '1', await dialog.locator('input#carPerson').inputValue());
  await dialog.getByRole('button', { name: fa.common.cancel }).click();

  // The person's own cars tab: no type field, the person fixed.
  await page.goto(`${BASE_URL}/persons/${p1.id}/edit`, { waitUntil: 'commit' });
  await page.getByRole('tab', { name: fa.persons.tabs.cars }).click();
  await page.getByRole('button', { name: fa.persons.cars.add }).click();
  const personCar = page.getByRole('dialog').filter({ has: page.locator('#carTitle') });
  await personCar.locator('#carTitle').waitFor();
  check('person form: the car dialog has no type field and a fixed person', await personCar.locator('#carType').count() === 0
    && await personCar.locator('input#carPerson').isDisabled());
  await shot('person-picker-person-car-fa');
  await personCar.getByRole('button', { name: fa.common.cancel }).click();

  // ---------- user group: multiple, add then edit ----------
  await page.goto(`${BASE_URL}/user-groups`, { waitUntil: 'commit' });
  await page.getByRole('button', { name: fa.userGroups.addButton }).click();
  const groupDialog = page.getByRole('dialog', { name: fa.userGroups.addTitle });
  await groupDialog.locator('#userGroupPersons').waitFor();
  picker = await choosePeople(page, fa, groupDialog.locator('#userGroupPersons'), fa.userGroups.fields.persons, [p1], { confirm: false });
  check('multiple: hint and a select-all box', await picker.getByText(fa.personPicker.multipleHint).isVisible()
    && await picker.locator('thead input.grid-view-checkbox').count() === 1);
  await confirmPicker(picker);
  const groupCount = () => groupDialog.locator('#userGroupPersonsSummary').textContent();
  check('add: one person chosen', await groupCount() === fill(fa.common.selectedCount, { count: 1 }), await groupCount());
  picker = await choosePeople(page, fa, groupDialog.locator('#userGroupPersons'), fa.userGroups.fields.persons, [p2], { confirm: false });
  await findPerson(picker, fa, p1);
  check('add: reopening shows the person chosen before ticked', await radioOf(picker, p1).isChecked());
  await confirmPicker(picker);
  check('add: both chosen', await groupCount() === fill(fa.common.selectedCount, { count: 2 }), await groupCount());
  await page.keyboard.press('Escape');
  await groupDialog.waitFor({ state: 'detached' });

  const groupRow = page.locator('tr', { hasText: 'PW Picker Group' }).first();
  await groupRow.waitFor();
  await groupRow.locator('button').first().click();
  const editDialog = page.getByRole('dialog', { name: fa.userGroups.editTitle });
  await editDialog.getByRole('tab', { name: fa.userGroups.tabs.access }).click();
  await editDialog.locator('#userGroupPersons').click();
  picker = pickerDialog(page, fa.userGroups.fields.persons);
  await picker.waitFor();
  check('edit: «selected only» lists the two saved people', await selectedOnlyRows(picker) === 2);
  check('edit: the saved people open ticked', await radioOf(picker, p1).isChecked() && await radioOf(picker, p2).isChecked());
  await shot('person-picker-user-group-edit-fa');
  await page.keyboard.press('Escape');
  await picker.waitFor({ state: 'detached' });
  check('edit: Escape closes only the picker', await editDialog.isVisible());
  await page.keyboard.press('Escape');
  await editDialog.waitFor({ state: 'detached' });

  // ---------- access group: chips ----------
  await page.goto(`${BASE_URL}/access-groups`, { waitUntil: 'commit' });
  await page.getByRole('button', { name: fa.accessGroups.addButton }).click();
  const accessDialog = page.getByRole('dialog').filter({ has: page.locator('#accessGroupPersons') });
  await accessDialog.getByRole('tab', { name: fa.accessGroups.tabs.members, exact: true }).click();
  await accessDialog.locator('#accessGroupPersons').waitFor();
  await choosePeople(page, fa, accessDialog.locator('#accessGroupPersons'), fa.accessGroups.fields.persons, [p1, p2]);
  const chips = accessDialog.locator(`ul[aria-label="${fa.accessGroups.fields.persons}"] li`);
  // the names are read after the choice; until then a chip shows «…»
  for (const { name } of [p1, p2]) await chips.filter({ hasText: name }).first().waitFor({ timeout: 15000 }).catch(() => {});
  const chipTexts = (await chips.allTextContents()).sort();
  check('access group: both people listed as chips', chipTexts.length === 2 && chipTexts.includes(p1.name) && chipTexts.includes(p2.name), chipTexts.join(','));
  await shot('person-picker-access-group-fa');
  await accessDialog.getByRole('button', { name: fill(fa.picker.remove, { name: p2.name }) }).click();
  check('access group: a chip can be removed', await chips.count() === 1 && await chips.first().textContent() === p1.name);
  await accessDialog.locator('#accessGroupPersons').click();
  picker = pickerDialog(page, fa.accessGroups.fields.persons);
  await picker.waitFor();
  check('access group: reopening ticks only the remaining person', await selectedOnlyRows(picker) === 1 && await radioOf(picker, p1).isChecked());
  await picker.getByRole('button', { name: fa.common.cancel, exact: true }).click();
  await page.keyboard.press('Escape');

  // ---------- reservation: the reserver is not offered as a companion ----------
  await page.goto(`${BASE_URL}/reservations`, { waitUntil: 'commit' });
  await page.getByRole('button', { name: fa.reservations.addButton }).click();
  const reservation = page.getByRole('dialog').filter({ has: page.locator('#reservationReserver') });
  await reservation.waitFor();
  for (const tab of await reservation.getByRole('tab').all()) {
    if (await reservation.locator('#reservationReserver').isVisible()) break;
    await tab.click();
  }
  await choosePeople(page, fa, reservation.locator('#reservationReserver'), fa.reservations.fields.reserver, [p1]);
  await reservation.locator('#reservationCompanions').click();
  picker = pickerDialog(page, fa.reservations.fields.companions);
  await findPerson(picker, fa, p1);
  check('reservation: the reserver cannot be chosen as a companion', await radioOf(picker, p1).isDisabled());
  await picker.getByRole('button', { name: fa.common.cancel, exact: true }).click();
  await page.keyboard.press('Escape');

  // ---------- door access report ----------
  await page.goto(`${BASE_URL}/door-access-report`, { waitUntil: 'commit' });
  await page.locator('#doorAccessReportPeople').waitFor();
  check('report: no person chosen means «all»', await page.locator('#doorAccessReportPeopleSummary').textContent() === fa.gridView.allValues);
  await choosePeople(page, fa, page.locator('#doorAccessReportPeople'), fa.doorAccessReport.fields.people, [p1, p2]);
  const report = page.waitForRequest((request) => request.method() === 'POST' && request.url().endsWith('/Person/DoorAccessReport'));
  await page.getByRole('button', { name: fa.doorAccessReport.runButton }).click();
  const body = JSON.parse((await report).postData() ?? '{}');
  check('report: the chosen people are sent', JSON.stringify([...(body.personIds ?? [])].sort()) === JSON.stringify([p1.id, p2.id].sort()),
    JSON.stringify(body));

  check('no page errors (admin fa)', pageErrors.length === 0, pageErrors.join(' | '));
  await close();
}

// ---------- contracts user without the persons menu (pw_check_edit_4): summary grid ----------
{
  const { page, close } = await openSession({ user: 'pw_check_edit_4', password: process.env.GUARDIAN_UI_TEST_PASSWORD });
  await page.goto(`${BASE_URL}/contracts`, { waitUntil: 'commit' });
  await page.getByRole('button', { name: fa.contracts.addButton }).click();
  const dialog = page.getByRole('dialog').filter({ has: page.getByRole('tab', { name: fa.contracts.formTabs.people }) });
  await dialog.getByRole('tab', { name: fa.contracts.formTabs.people }).click();
  check('contract: the new-row person is a grid button showing «choose a person»',
    await dialog.locator('#contractNewPersonSummary').textContent() === fa.contracts.contractPersons.selectPerson);
  await dialog.locator('#contractNewPerson').click();
  const picker = pickerDialog(page, fa.contracts.contractPersons.person);
  await picker.waitFor();
  await findPerson(picker, fa, p1);
  const headers = (await picker.locator('thead tr.grid-view-headings th').allInnerTexts()).map((text) => text.trim()).filter(Boolean);
  check('no persons menu: the picker lists people with the summary columns', headers.length === 3, headers.join(' | '));
  await radioOf(picker, p1).check();
  await confirmPicker(picker);
  check('contract: the chosen person is shown for the new row', await hasText(dialog.locator('#contractNewPersonSummary'), p1.name));
  await close();
}

// ---------- en, dark ----------
{
  const en = L.en;
  const { page, shot, close } = await openSession({ locale: 'en-US', colorScheme: 'dark' });
  await page.goto(`${BASE_URL}/cars`, { waitUntil: 'commit' });
  await page.getByRole('button', { name: en.cars.addButton }).click();
  const dialog = page.getByRole('dialog').filter({ has: page.locator('#carTitle') });
  await dialog.locator('#carPerson').click();
  const picker = pickerDialog(page, en.cars.fields.person);
  await findPerson(picker, en, p1);
  check('en: picker in English, left to right', await picker.getByText(en.personPicker.singleHint).isVisible()
    && await page.evaluate(() => document.documentElement.dir) === 'ltr');
  await shot('person-picker-single-en-dark');
  await close();
}

cleanup();
const failed = results.filter((result) => !result.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
