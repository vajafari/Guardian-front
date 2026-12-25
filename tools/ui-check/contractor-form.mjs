// Live check of the contractor form (/contractors): the contractor type drop-down (ContactorType), the «قراردادها» tab (a grid of
// the contractor's contracts with add / edit / delete) and the «افراد» tab (everyone under one of the contractor's contracts,
// with the contract of each; people are added, moved to another contract and taken out there).
// - list: columns, type shown as a label, type filter and sort, contract / people counts;
// - add: three tabs, 15 types with «عمومی» chosen, required title, a server-refused date order, then the first save keeps the
//   dialog open as the contractor's edit form (the other tabs need a saved contractor);
// - contracts tab: add, duplicate number, wrong dates, edit, delete refused while people are under the contract;
// - people tab: choose people on the grid + a contract (saved without a device sync, no device-results dialog), a person without
//   gender fails with its reason while the others are saved, change the contract, filter by contract, take out of the contract;
// - edit round trip of the type, the detail page (sections refresh after the dialog's changes), a seeded contractor's tabs
//   against the database counts, delete refused while contracts exist and then done;
// - en/dark, ar and a narrow screen; permissions (view / edit contractors × no / view / edit persons menu, no menu at all).
// Test data (removed before and after the run): contractor «PW Contractor Form …», contracts «PW-CTRF-…», people «PW Ctrf…»
// (created through the API, deleted with SQL), user groups «PW Ctrf …» and users pw_ctrf_* (kept; their contractor links go).
// Needs GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD (admin) and GUARDIAN_UI_TEST_PASSWORD (password of the pw_ctrf_* users, which
// the script creates; pw_check_none must exist). node tools/ui-check/contractor-form.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { BASE_URL, openSession } from './session.mjs';
import { chooseOption, optionTexts, selectedLabel, selectedValue, validationMessage } from './searchable-select.mjs';
import { choosePeople } from './person-picker-helpers.mjs';
import { filterOptionTexts, setFilterValues } from './multiselect-filter-helpers.mjs';

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
const API = process.env.GUARDIAN_API_URL ?? 'https://localhost:44318';
const TEST_PASSWORD = process.env.GUARDIAN_UI_TEST_PASSWORD;
const L = Object.fromEntries(['fa', 'en', 'ar'].map((language) => [language,
  JSON.parse(readFileSync(new URL(`../../src/i18n/locales/${language}.json`, import.meta.url), 'utf8'))]));
const fa = L.fa;
const dates = await import(new URL('../../src/utils/dateTime.ts', import.meta.url));
const results = [];
const pageErrors = [];

function check(name, ok, detail = '') {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`);
}
function sql(query) {
  return execFileSync('sqlcmd', ['-S', '.', '-U', 'sa', '-P', 'master', '-d', 'Guardian', '-C', '-I', '-h', '-1', '-W', '-f', '65001',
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
const latin = (text) => text.replace(/[۰-۹]/g, (digit) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit))).replace(/[٠-٩]/g, (digit) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)));
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
/** Runs one part of the check; an error in it is a failure of its own and the rest — above all the cleanup — still runs. */
async function section(name, run) {
  try {
    await run();
  } catch (error) {
    check(`${name}: ran to the end without an error`, false, String(error.message).split('\n').slice(0, 3).join(' '));
  }
}
/** Polls `read` until it returns something truthy (or the time is up) and returns the last value. */
async function until(read, timeout = 10000) {
  const end = Date.now() + timeout;
  for (;;) {
    const value = await read();
    if (value || Date.now() > end) return value;
    await sleep(200);
  }
}

// ---------- test data ----------
const TITLE = 'PW Contractor Form A';
const C1 = { title: 'PW Contract One', number: 'PW-CTRF-001' };
const C1_EDITED = 'PW Contract One Edited';
const C2 = { title: 'PW Contract Two', number: 'PW-CTRF-002' };
const label = (title, number) => `${title} (${number})`;
const PEOPLE = {
  alpha: { first: 'PW', last: 'CtrfAlpha' },
  beta: { first: 'PW', last: 'CtrfBeta' },
  gamma: { first: 'PW', last: 'CtrfGamma' },
  noGender: { first: 'PW', last: 'CtrfNoGender' },
};
const nameOf = (person) => `${person.first} ${person.last}`;
const GROUPS = {
  pw_ctrf_view: ['PW Ctrf View', [[12, 1]]],
  pw_ctrf_edit: ['PW Ctrf Edit', [[12, 2]]],
  pw_ctrf_view_pv: ['PW Ctrf View Persons View', [[12, 1], [6, 1]]],
  pw_ctrf_edit_pv: ['PW Ctrf Edit Persons View', [[12, 2], [6, 1]]],
  pw_ctrf_edit_pe: ['PW Ctrf Edit Persons Edit', [[12, 2], [6, 2]]],
};

function cleanup() {
  sql(`UPDATE core.Person SET ContractorContractId = NULL WHERE ContractorContractId IN (SELECT Id FROM core.ContractorContract WHERE ContractNumber LIKE 'PW-CTRF-%');
    DELETE core.Person WHERE FirstName = 'PW' AND LastName LIKE 'Ctrf%';
    DELETE core.UserGroupContractor WHERE ContractorId IN (SELECT Id FROM core.Contractor WHERE Title LIKE 'PW Contractor Form%');
    DELETE core.ContractorContract WHERE ContractNumber LIKE 'PW-CTRF-%';
    DELETE core.Contractor WHERE Title LIKE 'PW Contractor Form%'`);
}
const contractorRow = (title) => sql(`SELECT CONCAT(LOWER(CONVERT(varchar(36), Id)), '|', ContactorType, '|', ISNULL(PhoneNumber, ''), '|', ISNULL(EconomicCode, ''),
  '|', ISNULL(CONVERT(varchar(10), StartDate, 23), ''), '|', ISNULL(CONVERT(varchar(10), EndDate, 23), ''), '|', IsActive) FROM core.Contractor WHERE Title = '${title}'`);
const contractorId = () => contractorRow(TITLE).split('|')[0];
const contractRow = (number) => sql(`SELECT CONCAT(LOWER(CONVERT(varchar(36), Id)), '|', Title, '|', ISNULL(CONVERT(varchar(10), StartDate, 23), ''),
  '|', ISNULL(CONVERT(varchar(10), EndDate, 23), '')) FROM core.ContractorContract WHERE ContractNumber = '${number}'`);
const contractId = (number) => contractRow(number).split('|')[0];
/** «contractId|personType» of a test person ('' when the contract is empty). */
const personRow = (person) => sql(`SELECT CONCAT(ISNULL(LOWER(CONVERT(varchar(36), ContractorContractId)), ''), '|', PersonType) FROM core.Person
  WHERE FirstName = 'PW' AND LastName = '${person.last}'`);

// ---------- selectors ----------
const mainDialog = (page, t = fa) => page.getByRole('dialog').filter({ has: page.getByRole('tab', { name: t.contractors.formTabs.details, exact: true }) });
const contractDialog = (page) => page.getByRole('dialog').filter({ has: page.locator('#contractorContractTitle') });
const assignDialog = (page) => page.getByRole('dialog').filter({ has: page.locator('#contractorPersonContract') });
const confirmDialog = (page, t = fa) => page.getByRole('dialog').filter({ has: page.getByRole('heading', { name: t.common.confirmTitle, exact: true }) });
const tabOf = (dialog, t, tab) => dialog.getByRole('tab', { name: t.contractors.formTabs[tab], exact: true });
/** The panel of a tab (named by its tab; hidden panels are not found, so it is only usable while its tab is selected). */
const panelOf = (dialog, t, tab) => dialog.getByRole('tabpanel', { name: t.contractors.formTabs[tab], exact: true });
const rowsOf = (scope) => scope.locator('tbody tr.grid-view-row');
const rowIn = (scope, text) => scope.locator('tbody tr.grid-view-row', { hasText: text });
const actionsOf = (row) => row.locator('.grid-view-row-actions button');
const filterBox = (scope, t, header) => scope.getByLabel(fill(t.gridView.filterColumn, { column: header }), { exact: true });
const sortButton = (page, header) => page.locator('thead tr.grid-view-headings th button.grid-view-sort', { hasText: header });
const gridResponse = (page, pattern) => page.waitForResponse((response) => pattern.test(response.url()) && response.request().method() === 'GET', { timeout: 20000 });
const CONTRACTOR_GRID = /\/Contractor\/GridViewData/;
const CONTRACT_GRID = /\/ContractorContract\/GridViewData/;
const PERSON_GRID = /\/Person\/GridViewPersonFullInfo/;
const faDate = (iso) => dates.formatIsoDate(iso, 'fa');
/** Clicks an export button of a grid and returns the downloaded file's name and text. */
async function download(page, scope, label) {
  const event = page.waitForEvent('download', { timeout: 30000 });
  await scope.getByRole('button', { name: label, exact: true }).click();
  const file = await event;
  return { name: file.suggestedFilename(), text: readFileSync(await file.path(), 'utf8') };
}
const csvLines = (file) => file.text.replace(/^\uFEFF/u, '').split('\r\n');
const excelRows = (file) => (file.text.match(/<Row>/gu) ?? []).length;

async function gotoContractors(page) {
  const loaded = gridResponse(page, CONTRACTOR_GRID);
  await page.goto(`${BASE_URL}/contractors`, { waitUntil: 'commit' });
  return (await loaded).json();
}
/** Searches the list for the title (the text filter searches on Enter) and returns the row. */
async function findContractor(page, title, t = fa) {
  const box = filterBox(page, t, t.contractors.fields.title);
  await box.fill(title);
  // Searching for the text that is already searched sends nothing: do not wait long for a response.
  const loaded = page.waitForResponse((response) => CONTRACTOR_GRID.test(response.url()) && response.request().method() === 'GET', { timeout: 4000 }).catch(() => null);
  await box.press('Enter');
  await loaded;
  const row = rowIn(page, title);
  await row.first().waitFor({ timeout: 10000 });
  return row.first();
}
const openContractorEdit = async (page, title) => {
  const row = await findContractor(page, title);
  await actionsOf(row).nth(0).click();
  const dialog = mainDialog(page);
  await dialog.waitFor();
  return dialog;
};
const alertText = (scope, text) => scope.getByText(text, { exact: true });
const validityMessage = (locator) => locator.evaluate((element) => element.validationMessage);
const selectContractMessage = (scope) => validationMessage(scope, '#contractorPersonContract');

async function addPerson(token, person, number, code) {
  await call('/api/core/Person/Add', token, {
    id: crypto.randomUUID(), personType: 1, gender: 1, contractorContractId: null, personNumberOnDevice: number,
    firstName: person.first, lastName: person.last, nationalId: null, otherUniqueIdentificationCode: code, cellPhoneNumber: null, fixedTel: null,
    email: null, address: null, fatherName: null, startDate: '2026-01-01', endDate: null, birthday: null, emergencyContacts: null,
    additionalDescription: null, isActive: true, fieldOfStudyId: null, positionId: null, inactiveDescription: null, description: null,
    locationIds: [], updateLocations: false, syncWithDevices: false, hasImage: false, imagePath: null, isImageChanged: false,
  });
}

// ---------- setup ----------
cleanup();
const { token } = await call('/api/core/Auth/Token', null, { userId: process.env.GUARDIAN_UI_USER, secret: process.env.GUARDIAN_UI_PASSWORD });
{
  let number = Number(sql('SELECT MAX(PersonNumberOnDevice) FROM core.Person'));
  for (const [key, person] of Object.entries(PEOPLE)) {
    number += 1;
    await addPerson(token, person, number, `PW-CTRF-${key.toUpperCase()}`);
  }
  sql(`UPDATE core.Person SET Gender = 0 WHERE FirstName = 'PW' AND LastName = 'CtrfNoGender'`); // an old person without a gender
}
check('setup: four test people exist, none under a contract', sql(`SELECT COUNT(*) FROM core.Person WHERE FirstName = 'PW' AND LastName LIKE 'Ctrf%' AND ContractorContractId IS NULL`) === '4');

// ============================ admin, fa ============================
await section('admin, fa', async () => {
  const { page, shot, close, apiLog } = await openSession();
  page.on('pageerror', (error) => pageErrors.push(error.message));
  const personUpdates = [];
  page.on('request', (request) => {
    if (/\/Person\/Update/.test(request.url())) personUpdates.push(JSON.parse(request.postData() ?? '{}'));
  });
  const deviceResultsOpen = () => page.getByRole('dialog').filter({ hasText: fa.deviceResults.title }).count();

  // ---------- list ----------
  const firstPage = await gotoContractors(page);
  const headers = (await page.locator('thead tr.grid-view-headings th').allInnerTexts()).map((text) => text.trim());
  const f = fa.contractors.fields;
  const expectedHeaders = [f.title, f.contactorType, f.subjectOfActivity, f.phoneNumber, f.contractCount, f.personCount, f.isActive];
  check('list: columns are title, type, subject, phone, contract count, people count, active',
    expectedHeaders.every((header, index) => headers[index]?.startsWith(header)), headers.join(' | '));
  const typeIndex = headers.findIndex((header) => header.startsWith(f.contactorType));
  const contractCountIndex = headers.findIndex((header) => header.startsWith(f.contractCount));
  const personCountIndex = headers.findIndex((header) => header.startsWith(f.personCount));
  await rowsOf(page).first().waitFor();
  const shown = await rowsOf(page).count();
  let labelsOk = shown > 0;
  const mismatches = [];
  for (let index = 0; index < Math.min(shown, firstPage.rows.length); index += 1) {
    const row = rowsOf(page).nth(index);
    const cells = row.locator('td');
    const type = (await cells.nth(typeIndex).innerText()).trim();
    const contracts = latin((await cells.nth(contractCountIndex).innerText()).trim());
    const peopleCount = latin((await cells.nth(personCountIndex).innerText()).trim());
    const expected = firstPage.rows[index];
    if (type !== fa.contractors.contactorTypes[expected.ContactorType] || contracts !== String(expected.ContractCount) || peopleCount !== String(expected.PersonCount)) {
      labelsOk = false;
      mismatches.push(`${expected.Title}: ${type}/${contracts}/${peopleCount}`);
    }
  }
  check('list: the type column shows the type label, the count columns the contract / people counts', labelsOk, mismatches.join('; '));
  await shot('contractors-list-fa');

  // Type filter (a drop-down) and sort by type.
  {
    const loaded = gridResponse(page, CONTRACTOR_GRID);
    await setFilterValues(page, fill(fa.gridView.filterColumn, { column: f.contactorType }), ['6']);
    const body = await (await loaded).json();
    const expectedCount = Number(sql('SELECT COUNT(*) FROM core.Contractor WHERE ContactorType = 6'));
    check('list: filtering by the type «آسانسور و پله‌برقی» returns only that type', body.totalRows === expectedCount
      && body.rows.every((row) => row.ContactorType === 6), `${body.totalRows} rows, DB ${expectedCount}`);
    const clear = page.getByRole('button', { name: fa.gridView.clearFilters, exact: true });
    const reloaded = gridResponse(page, CONTRACTOR_GRID);
    await clear.click();
    await reloaded;
    await sleep(300);

    const sortLoaded = page.waitForResponse((response) => CONTRACTOR_GRID.test(response.url()) && new URL(response.url()).searchParams.get('S')?.includes('ContactorType'), { timeout: 20000 });
    await sortButton(page, f.contactorType).click();
    const sorted = await (await sortLoaded).json();
    const types = sorted.rows.map((row) => row.ContactorType);
    check('list: clicking the type header sorts by the type column', types.length > 1 && types.every((value, index) => index === 0 || value >= types[index - 1]), types.join(','));

    // Excel and CSV hold every row with the type shown as its label.
    const main = page.locator('main');
    const csv = await download(page, main, fa.gridView.export.csv);
    const lines = csvLines(csv);
    check('list: the CSV holds every contractor (all rows + header) with the type label and the counts', lines.length === firstPage.totalRows + 1
      && lines[0].includes(`"${f.contactorType}"`) && lines[0].includes(`"${f.contractCount}"`) && lines[0].includes(`"${f.personCount}"`)
      && lines.some((line) => line.includes(fa.contractors.contactorTypes['6'])), `${lines.length} lines, ${firstPage.totalRows} contractors`);
    const excel = await download(page, main, fa.gridView.export.excel);
    check('list: the Excel holds every contractor (all rows + header)', excelRows(excel) === firstPage.totalRows + 1, `${excelRows(excel)} rows`);
  }

  // ---------- add ----------
  await page.getByRole('button', { name: fa.contractors.addButton, exact: true }).click();
  let dialog = mainDialog(page);
  await dialog.waitFor();
  const tabNames = (await dialog.getByRole('tab').allInnerTexts()).map((text) => text.trim());
  check('add: three tabs — details, contracts, people', tabNames.join('|') === [fa.contractors.formTabs.details, fa.contractors.formTabs.contracts, fa.contractors.formTabs.persons].join('|'), tabNames.join('|'));
  check('add: the heading is «افزودن پیمانکار»', await dialog.getByRole('heading', { name: fa.contractors.addTitle, exact: true }).isVisible());
  const typeOptions = await dialog.locator('#contractorType option').allTextContents();
  const expectedTypes = Array.from({ length: 15 }, (_, index) => fa.contractors.contactorTypes[String(index + 1)]);
  check('add: the type drop-down offers the 15 contractor types, in enum order', typeOptions.join('|') === expectedTypes.join('|'), `${typeOptions.length} options`);
  check('add: the type starts at «عمومی» (General = 1)', await dialog.locator('#contractorType').getAttribute('data-value') === '1');
  const box = await dialog.boundingBox();
  check('add: the dialog fits the screen', box.height <= 900 && box.y >= 0, `${Math.round(box.width)}×${Math.round(box.height)} at y=${Math.round(box.y)}`);
  const panel = panelOf(dialog, fa, 'details');
  const panelScroll = await panel.evaluate((element) => ({ scroll: element.scrollHeight, client: element.clientHeight }));
  check('add: the details form is not cut off (no scrolling inside the tab)', panelScroll.scroll <= panelScroll.client + 1, `${panelScroll.scroll} / ${panelScroll.client}`);
  await shot('contractor-form-add-fa');

  // The other tabs need a saved contractor.
  await tabOf(dialog, fa, 'contracts').click();
  check('add: the contracts tab asks to save the contractor first', await panelOf(dialog, fa, 'contracts').getByText(fa.contractors.saveFirst, { exact: true }).isVisible()
    && await dialog.getByRole('button', { name: fa.contractors.close, exact: true }).isVisible());
  await tabOf(dialog, fa, 'persons').click();
  check('add: the people tab asks to save the contractor first', await panelOf(dialog, fa, 'persons').getByText(fa.contractors.saveFirst, { exact: true }).isVisible());
  await tabOf(dialog, fa, 'details').click();

  // Required title: blocked in the browser, nothing sent.
  let added = false;
  const onRequest = (request) => { if (/\/Contractor\/Add/.test(request.url())) added = true; };
  page.on('request', onRequest);
  await dialog.getByRole('button', { name: fa.contractors.save, exact: true }).click();
  await sleep(700);
  page.off('request', onRequest);
  check('add: an empty title blocks the save (nothing is sent)', !added && (await validityMessage(dialog.locator('#contractorTitle'))) !== '');

  // A date order the server refuses (3603): the translated message, the form stays an add form.
  await dialog.locator('#contractorTitle').fill(TITLE);
  await chooseOption(dialog, '#contractorType', { value: '3' });
  await dialog.locator('#contractorPhone').fill('021-5550142');
  await dialog.locator('#contractorEconomicCode').fill('411-PW-001');
  await dialog.locator('#contractorSubject').fill('PW subject of activity');
  await dialog.locator('#contractorStartDate').fill(faDate('2026-09-01'));
  await dialog.locator('#contractorEndDate').fill(faDate('2026-03-01'));
  await dialog.getByRole('button', { name: fa.contractors.save, exact: true }).click();
  const dateError = await until(() => alertText(dialog, fa.contractors.errors['end-before-start']).isVisible());
  check('add: an end date before the start date shows «تاریخ شروع نباید بعد از تاریخ پایان باشد»', dateError
    && await dialog.getByRole('heading', { name: fa.contractors.addTitle, exact: true }).isVisible()
    && sql(`SELECT COUNT(*) FROM core.Contractor WHERE Title = '${TITLE}'`) === '0');

  // The valid save: the dialog stays open as the edit form.
  await dialog.locator('#contractorEndDate').fill(faDate('2027-03-01'));
  const saved = page.waitForResponse((response) => /\/Contractor\/Add/.test(response.url()), { timeout: 20000 });
  await dialog.getByRole('button', { name: fa.contractors.save, exact: true }).click();
  check('add: the contractor is saved', (await saved).status() === 200);
  const editHeading = await until(() => dialog.getByRole('heading', { name: `${fa.contractors.editTitle} - ${TITLE}`, exact: true }).isVisible());
  check('add: after the first save the dialog goes on as the edit form «ویرایش پیمانکار - …»', editHeading);
  check('add: the «saved» notice points to the other tabs', await dialog.getByText(fa.contractors.createdNotice, { exact: true }).isVisible());
  check('add: the type, phone, economic code and dates are stored', contractorRow(TITLE).split('|').slice(1).join('|') === '3|021-5550142|411-PW-001|2026-09-01|2027-03-01|1', contractorRow(TITLE));
  await shot('contractor-form-created-fa');

  // ---------- contracts tab ----------
  await tabOf(dialog, fa, 'contracts').click();
  const contractsPanel = panelOf(dialog, fa, 'contracts');
  check('contracts: a new contractor has no contract (empty text)', await contractsPanel.getByText(fa.contractorContracts.empty, { exact: true }).isVisible());
  const openContractForm = async () => {
    await contractsPanel.getByRole('button', { name: fa.contractorContracts.addButton, exact: true }).click();
    const form = contractDialog(page);
    await form.waitFor();
    return form;
  };
  const fillContract = async (form, title, number, start, end) => {
    await form.locator('#contractorContractTitle').fill(title);
    await form.locator('#contractorContractNumber').fill(number);
    await form.locator('#contractorContractStartDate').fill(start ? faDate(start) : '');
    await form.locator('#contractorContractEndDate').fill(end ? faDate(end) : '');
  };

  let form = await openContractForm();
  await fillContract(form, C1.title, C1.number, '2026-03-21', '2027-03-20');
  let responded = page.waitForResponse((response) => /\/ContractorContract\/Add/.test(response.url()), { timeout: 20000 });
  await form.getByRole('button', { name: fa.contractorContracts.save, exact: true }).click();
  check('contracts: add a contract', (await responded).status() === 200);
  await form.waitFor({ state: 'detached' });
  const contractHeaders = (await contractsPanel.locator('thead tr.grid-view-headings th').allInnerTexts()).map((text) => text.trim());
  const contractPeopleIndex = contractHeaders.findIndex((header) => header.startsWith(fa.contractorContracts.fields.personCount));
  const contractPeople = async (number) => latin((await rowIn(panelOf(dialog, fa, 'contracts'), number).locator('td').nth(contractPeopleIndex).innerText()).trim());
  check('contracts: the new contract is in the grid with 0 people', contractPeopleIndex >= 0 && await until(async () => await rowIn(contractsPanel, C1.number).count() === 1)
    && await contractPeople(C1.number) === '0', contractHeaders.join(' | '));
  check('contracts: the contract is stored with its dates', contractRow(C1.number).split('|').slice(1).join('|') === `${C1.title}|2026-03-21|2027-03-20`, contractRow(C1.number));

  // A number that exists: the translated message; fixing the number saves it.
  form = await openContractForm();
  await fillContract(form, C2.title, C1.number, '2026-03-21', '2027-03-20');
  await form.getByRole('button', { name: fa.contractorContracts.save, exact: true }).click();
  check('contracts: a duplicate contract number shows «این شمارهٔ قرارداد …»', await until(() => alertText(form, fa.contractorContracts.errors['number-duplicate']).isVisible()));
  await form.locator('#contractorContractNumber').fill(C2.number);
  responded = page.waitForResponse((response) => /\/ContractorContract\/Add/.test(response.url()), { timeout: 20000 });
  await form.getByRole('button', { name: fa.contractorContracts.save, exact: true }).click();
  check('contracts: the second contract is saved after fixing the number', (await responded).status() === 200);
  await form.waitFor({ state: 'detached' });
  check('contracts: both contracts are listed', await until(async () => await rowsOf(contractsPanel).count() === 2));

  // Wrong dates: the message; Escape closes only the contract form.
  form = await openContractForm();
  await fillContract(form, 'PW Contract Bad', 'PW-CTRF-009', '2027-01-01', '2026-01-01');
  await form.getByRole('button', { name: fa.contractorContracts.save, exact: true }).click();
  check('contracts: an end date before the start date shows the message', await until(() => alertText(form, fa.contractorContracts.errors['end-before-start']).isVisible())
    && sql(`SELECT COUNT(*) FROM core.ContractorContract WHERE ContractNumber = 'PW-CTRF-009'`) === '0');
  await page.keyboard.press('Escape');
  await form.waitFor({ state: 'detached' });
  check('contracts: Escape closes only the contract form, the contractor dialog stays', await dialog.isVisible());

  // Edit a contract.
  const rowOne = rowIn(contractsPanel, C1.number);
  await actionsOf(rowOne).nth(0).click();
  form = contractDialog(page);
  await form.waitFor();
  check('contracts: the edit form opens with the saved values and the name in its heading', await form.locator('#contractorContractTitle').inputValue() === C1.title
    && await form.locator('#contractorContractNumber').inputValue() === C1.number
    && await form.locator('#contractorContractStartDate').inputValue() === faDate('2026-03-21')
    && await form.getByRole('heading', { name: `${fa.contractorContracts.editTitle} - ${C1.title}`, exact: true }).isVisible());
  await form.locator('#contractorContractTitle').fill(C1_EDITED);
  responded = page.waitForResponse((response) => /\/ContractorContract\/Update/.test(response.url()), { timeout: 20000 });
  await form.getByRole('button', { name: fa.contractorContracts.save, exact: true }).click();
  check('contracts: edit saves the new title', (await responded).status() === 200 && contractRow(C1.number).split('|')[1] === C1_EDITED);
  await form.waitFor({ state: 'detached' });
  check('contracts: the grid shows the edited title', await until(() => rowIn(contractsPanel, C1_EDITED).count()));
  await shot('contractor-form-contracts-fa');

  // ---------- people tab ----------
  await tabOf(dialog, fa, 'persons').click();
  const peoplePanel = panelOf(dialog, fa, 'persons');
  check('people: the hint, the add button and the empty text are shown for a contractor without people',
    await peoplePanel.getByText(fa.contractors.persons.hint, { exact: true }).isVisible()
    && await peoplePanel.getByRole('button', { name: fa.contractors.persons.addButton, exact: true }).isVisible()
    && await until(() => peoplePanel.getByText(fa.contractors.persons.empty, { exact: true }).isVisible()));
  const peopleHeaders = (await peoplePanel.locator('thead tr.grid-view-headings th').allInnerTexts()).map((text) => text.trim());
  check('people: the grid has the contract and position columns', peopleHeaders.some((text) => text.startsWith(fa.contractors.persons.contract))
    && peopleHeaders.some((text) => text.startsWith(fa.contractors.persons.position)), peopleHeaders.join(' | '));

  await peoplePanel.getByRole('button', { name: fa.contractors.persons.addButton, exact: true }).click();
  let assign = assignDialog(page);
  await assign.waitFor();
  check('people: the add dialog is titled «افزودن فرد به قرارداد»', await assign.getByRole('heading', { name: fa.contractors.persons.addTitle, exact: true }).isVisible());
  const contractOptions = [await selectedLabel(assign, '#contractorPersonContract'), ...await optionTexts(assign, '#contractorPersonContract')];
  check('people: the contract choice lists the contractor\'s contracts as «title (number)»; with two contracts none is preselected',
    contractOptions.join('|') === [fa.contractors.persons.chooseContract, label(C1_EDITED, C1.number), label(C2.title, C2.number)].join('|')
    && await selectedValue(assign, '#contractorPersonContract') === '', contractOptions.join('|'));
  check('people: the hint says the type becomes «پرسنل پیمانکار»', await assign.getByText(fa.contractors.persons.assignHint, { exact: true }).isVisible());

  // Nothing chosen: blocked (the contract first, then the people).
  const updatesBefore = personUpdates.length;
  await assign.getByRole('button', { name: fa.contractors.persons.save, exact: true }).click();
  await sleep(600);
  check('people: saving without a contract is blocked in the browser', (await selectContractMessage(assign)) !== '' && personUpdates.length === updatesBefore);
  await chooseOption(assign, '#contractorPersonContract', { label: label(C1_EDITED, C1.number) });
  await assign.getByRole('button', { name: fa.contractors.persons.save, exact: true }).click();
  await sleep(600);
  check('people: saving without people is blocked with «choose a person»', personUpdates.length === updatesBefore
    && (await assign.locator('#contractorPersonPeople').locator('xpath=ancestor::div[contains(@class, "relative")][1]/input[@aria-hidden="true"]').evaluate((input) => input.validationMessage)) === fa.personPicker.required);

  // Choose two people on the person grid and save.
  await choosePeople(page, fa, assign.locator('#contractorPersonPeople'), fa.contractors.persons.people, [PEOPLE.alpha, PEOPLE.beta]);
  check('people: the two chosen people are summarised in the field', await assign.locator('#contractorPersonPeopleSummary').textContent() === fa.common.selectedCount.replace('{{count}}', '2'));
  await shot('contractor-form-assign-fa');
  await assign.getByRole('button', { name: fa.contractors.persons.save, exact: true }).click();
  await assign.waitFor({ state: 'detached', timeout: 30000 });
  check('people: a Person/Update is sent for each person with the contract, type «پرسنل پیمانکار» and no device sync',
    personUpdates.length === updatesBefore + 2 && personUpdates.slice(-2).every((body) => body.contractorContractId === contractId(C1.number)
      && body.personType === 2 && body.syncWithDevices === false && body.updateLocations === false && body.isImageChanged === false),
    JSON.stringify(personUpdates.slice(-2).map((body) => [body.contractorContractId, body.personType, body.syncWithDevices])));
  check('people: no device-results dialog opens (nothing was sent to the devices)', await deviceResultsOpen() === 0);
  check('people: both people are under the contract in the database, as contractor staff', personRow(PEOPLE.alpha) === `${contractId(C1.number)}|2` && personRow(PEOPLE.beta) === `${contractId(C1.number)}|2`,
    `${personRow(PEOPLE.alpha)} / ${personRow(PEOPLE.beta)}`);
  check('people: the grid lists both people with their contract', await until(async () => await rowsOf(peoplePanel).count() === 2)
    && (await rowIn(peoplePanel, PEOPLE.alpha.last).innerText()).includes(label(C1_EDITED, C1.number))
    && (await rowIn(peoplePanel, PEOPLE.beta.last).innerText()).includes(label(C1_EDITED, C1.number)));
  await tabOf(dialog, fa, 'contracts').click();
  check('people: the contracts tab shows 2 people on the contract', await until(async () => await contractPeople(C1.number) === '2'));
  await tabOf(dialog, fa, 'persons').click();

  // One person has no gender: it fails with its reason, the other is saved.
  await peoplePanel.getByRole('button', { name: fa.contractors.persons.addButton, exact: true }).click();
  assign = assignDialog(page);
  await assign.waitFor();
  await chooseOption(assign, '#contractorPersonContract', { label: label(C2.title, C2.number) });
  await choosePeople(page, fa, assign.locator('#contractorPersonPeople'), fa.contractors.persons.people, [PEOPLE.noGender, PEOPLE.gamma]);
  await assign.getByRole('button', { name: fa.contractors.persons.save, exact: true }).click();
  const failedShown = await until(() => assign.getByText(fa.contractors.persons.failed, { exact: true }).isVisible());
  check('people: a person that cannot be saved is listed with the reason, the dialog stays open', failedShown
    && await assign.getByText(`${nameOf(PEOPLE.noGender)}: ${fa.persons.errors['missing-fields']}`, { exact: true }).isVisible(),
    await assign.locator('ul').first().innerText().catch(() => ''));
  check('people: the person that could be saved is under the second contract, the failed one is untouched', personRow(PEOPLE.gamma) === `${contractId(C2.number)}|2`
    && personRow(PEOPLE.noGender) === '|1', `${personRow(PEOPLE.gamma)} / ${personRow(PEOPLE.noGender)}`);
  check('people: the failed person stays chosen to try again', await assign.locator('#contractorPersonPeopleSummary').textContent() === fa.common.selectedCount.replace('{{count}}', '1'));
  await shot('contractor-form-assign-failed-fa');
  await page.keyboard.press('Escape');
  await assign.waitFor({ state: 'detached' });
  check('people: the grid behind the dialog already shows the person that was saved', await until(async () => await rowIn(peoplePanel, PEOPLE.gamma.last).count() === 1) && await rowsOf(peoplePanel).count() === 3);

  // Change a person's contract.
  await actionsOf(rowIn(peoplePanel, PEOPLE.alpha.last)).nth(0).click();
  assign = assignDialog(page);
  await assign.waitFor();
  check('people: the change dialog is titled with the person and opens on the current contract, the person field is fixed',
    await assign.getByRole('heading', { name: `${fa.contractors.persons.changeTitle} - ${nameOf(PEOPLE.alpha)}`, exact: true }).isVisible()
    && await selectedValue(assign, '#contractorPersonContract') === contractId(C1.number)
    && await assign.locator('#contractorPersonPeople').isDisabled());
  await chooseOption(assign, '#contractorPersonContract', { label: label(C2.title, C2.number) });
  await assign.getByRole('button', { name: fa.contractors.persons.save, exact: true }).click();
  await assign.waitFor({ state: 'detached', timeout: 20000 });
  check('people: the person moved to the second contract', personRow(PEOPLE.alpha) === `${contractId(C2.number)}|2`
    && await until(async () => (await rowIn(peoplePanel, PEOPLE.alpha.last).innerText()).includes(label(C2.title, C2.number))));

  // Filter the grid by contract (a drop-down).
  {
    const contractFilter = fill(fa.gridView.filterColumn, { column: fa.contractors.persons.contract });
    const options = await filterOptionTexts(peoplePanel, contractFilter);
    check('people: the contract filter lists the contractor\'s contracts', options.includes(label(C1_EDITED, C1.number)) && options.includes(label(C2.title, C2.number)), options.join(' | '));
    const loaded = gridResponse(page, PERSON_GRID);
    await setFilterValues(peoplePanel, contractFilter, [contractId(C2.number)]);
    const body = await (await loaded).json();
    check('people: filtering by the second contract leaves its people only (Alpha, Gamma)', body.totalRows === 2
      && body.rows.every((row) => row.ContractorContractId?.toLowerCase() === contractId(C2.number)), `${body.totalRows} rows`);
    const reloaded = gridResponse(page, PERSON_GRID);
    await peoplePanel.getByRole('button', { name: fa.gridView.clearFilters, exact: true }).click();
    await reloaded;
    await sleep(300);
  }

  // Take a person out of the contract.
  await actionsOf(rowIn(peoplePanel, PEOPLE.beta.last)).nth(1).click();
  let confirm = confirmDialog(page);
  await confirm.waitFor();
  check('people: the confirmation names the person and the contract', await confirm.getByText(fill(fa.contractors.persons.removeConfirm,
    { name: nameOf(PEOPLE.beta), contract: label(C1_EDITED, C1.number) }), { exact: true }).isVisible());
  await confirm.getByRole('button', { name: fa.contractors.persons.remove, exact: true }).click();
  await confirm.waitFor({ state: 'detached' });
  check('people: taking a person out of the contract clears the contract in the database and the grid', personRow(PEOPLE.beta).startsWith('|')
    && await until(async () => await rowIn(peoplePanel, PEOPLE.beta.last).count() === 0) && await rowsOf(peoplePanel).count() === 2);

  // Exports of the two tab grids: the contract is shown as «title (number)», not as its id.
  {
    const csv = await download(page, peoplePanel, fa.gridView.export.csv);
    const lines = csvLines(csv);
    check('people: the CSV holds the people under the contracts with the contract as «title (number)»', lines.length === 3
      && lines.slice(1).every((line) => line.includes(label(C2.title, C2.number))) && !csv.text.toLowerCase().includes(contractId(C2.number)), lines.join(' | '));
    const excel = await download(page, peoplePanel, fa.gridView.export.excel);
    check('people: the Excel holds the same rows', excelRows(excel) === 3, `${excelRows(excel)} rows`);
    await tabOf(dialog, fa, 'contracts').click();
    const contractsCsv = csvLines(await download(page, panelOf(dialog, fa, 'contracts'), fa.gridView.export.csv));
    check('contracts: the CSV holds both contracts with the number and the people count', contractsCsv.length === 3
      && contractsCsv.some((line) => line.includes(C1.number)) && contractsCsv.some((line) => line.includes(C2.number)), contractsCsv.join(' | '));
  }

  // A contract with people cannot be deleted.
  await tabOf(dialog, fa, 'contracts').click();
  await actionsOf(rowIn(panelOf(dialog, fa, 'contracts'), C2.number)).nth(1).click();
  confirm = confirmDialog(page);
  await confirm.waitFor();
  await confirm.getByRole('button', { name: fa.common.delete, exact: true }).click();
  check('contracts: deleting a contract that has people shows «افرادی زیر این قرارداد هستند …» and keeps it',
    await until(() => alertText(confirm, fa.contractorContracts.errors['in-use']).isVisible()) && contractRow(C2.number) !== '', contractRow(C2.number));
  await shot('contractor-form-contract-in-use-fa');
  await confirm.getByRole('button', { name: fa.common.cancel, exact: true }).click();
  await confirm.waitFor({ state: 'detached' });

  // Close with «بستن»: the list behind shows the new counts.
  await dialog.getByRole('button', { name: fa.contractors.close, exact: true }).click();
  await dialog.waitFor({ state: 'detached' });
  {
    const row = await findContractor(page, TITLE);
    const cells = row.locator('td');
    const typeCell = (await cells.nth(typeIndex).innerText()).trim();
    check('list: the new contractor shows its type, 2 contracts and 2 people (Alpha, Gamma)', typeCell === fa.contractors.contactorTypes['3']
      && latin((await cells.nth(contractCountIndex).innerText()).trim()) === '2' && latin((await cells.nth(personCountIndex).innerText()).trim()) === '2',
      `${typeCell} / ${await cells.nth(contractCountIndex).innerText()} / ${await cells.nth(personCountIndex).innerText()}`);
  }

  // ---------- edit round trip of the type ----------
  dialog = await openContractorEdit(page, TITLE);
  check('edit: the form opens with the saved type, phone, economic code and dates', await dialog.locator('#contractorType').getAttribute('data-value') === '3'
    && await dialog.locator('#contractorPhone').inputValue() === '021-5550142' && await dialog.locator('#contractorEconomicCode').inputValue() === '411-PW-001'
    && await dialog.locator('#contractorStartDate').inputValue() === faDate('2026-09-01') && await dialog.locator('#contractorEndDate').inputValue() === faDate('2027-03-01')
    && await dialog.getByRole('heading', { name: `${fa.contractors.editTitle} - ${TITLE}`, exact: true }).isVisible());
  check('edit: the contracts tab shows both contracts and the people tab the two people', await until(async () => {
    await tabOf(dialog, fa, 'contracts').click();
    const contracts = await rowsOf(panelOf(dialog, fa, 'contracts')).count();
    await tabOf(dialog, fa, 'persons').click();
    const people = await rowsOf(panelOf(dialog, fa, 'persons')).count();
    return contracts === 2 && people === 2;
  }));
  await tabOf(dialog, fa, 'details').click();
  await chooseOption(dialog, '#contractorType', { value: '13' });
  await dialog.locator('#contractorPhone').fill('021-5550199');
  const updated = page.waitForResponse((response) => /\/Contractor\/Update/.test(response.url()), { timeout: 20000 });
  await dialog.getByRole('button', { name: fa.contractors.save, exact: true }).click();
  check('edit: saving sends Contractor/Update', (await updated).status() === 200);
  await dialog.waitFor({ state: 'detached' });
  check('edit: the new type and phone are in the database', contractorRow(TITLE).split('|').slice(1, 3).join('|') === '13|021-5550199', contractorRow(TITLE));
  {
    const row = rowIn(page, TITLE).first();
    await until(async () => (await row.locator('td').nth(typeIndex).innerText()).trim() === fa.contractors.contactorTypes['13']);
    check('edit: the list shows the new type label', (await row.locator('td').nth(typeIndex).innerText()).trim() === fa.contractors.contactorTypes['13']);
  }

  // ---------- detail page ----------
  {
    const id = contractorId();
    const contractsLoaded = gridResponse(page, CONTRACT_GRID);
    await page.goto(`${BASE_URL}/contractors/${id}`, { waitUntil: 'commit' });
    await contractsLoaded;
    await page.getByRole('heading', { name: TITLE, exact: true }).waitFor();
    check('detail: the type is shown as a label', await page.getByText(f.contactorType, { exact: true }).first().isVisible()
      && await page.getByText(fa.contractors.contactorTypes['13'], { exact: true }).first().isVisible());
    const contractsSection = page.locator('table').first();
    check('detail: the contracts section lists both contracts', await until(async () => await rowsOf(contractsSection).count() === 2));
    check('detail: the people section lists the people under the contracts (Alpha, Gamma)', await until(async () => await rowIn(page, PEOPLE.alpha.last).count() === 1)
      && await rowIn(page, PEOPLE.gamma.last).count() === 1);
    await shot('contractor-detail-fa');

    // Changes made in the edit dialog refresh both sections.
    await page.getByRole('button', { name: fa.contractors.editTitle, exact: true }).click();
    dialog = mainDialog(page);
    await dialog.waitFor();
    await tabOf(dialog, fa, 'persons').click();
    const dialogPanel = panelOf(dialog, fa, 'persons');
    await until(async () => await rowIn(dialogPanel, PEOPLE.gamma.last).count() === 1);
    await actionsOf(rowIn(dialogPanel, PEOPLE.gamma.last)).nth(1).click();
    confirm = confirmDialog(page);
    await confirm.waitFor();
    await confirm.getByRole('button', { name: fa.contractors.persons.remove, exact: true }).click();
    await confirm.waitFor({ state: 'detached' });
    await dialog.getByRole('button', { name: fa.contractors.close, exact: true }).click();
    await dialog.waitFor({ state: 'detached' });
    check('detail: after the dialog took Gamma out, the people section no longer lists him', await until(async () => await rowIn(page, PEOPLE.gamma.last).count() === 0)
      && await rowIn(page, PEOPLE.alpha.last).count() === 1 && personRow(PEOPLE.gamma).startsWith('|'));
  }

  // ---------- a seeded contractor (read only: nothing is saved) ----------
  {
    const seeded = sql(`SELECT TOP 1 CONCAT(LOWER(CONVERT(varchar(36), c.Id)), '|', COUNT(DISTINCT cc.Id), '|', COUNT(p.Id)) FROM core.Contractor c
      JOIN core.ContractorContract cc ON cc.ContractorId = c.Id JOIN core.Person p ON p.ContractorContractId = cc.Id
      WHERE c.Title NOT LIKE 'PW%' GROUP BY c.Id ORDER BY COUNT(p.Id) DESC`).split('|');
    const [seededId, seededContracts, seededPeople] = [seeded[0], Number(seeded[1]), Number(seeded[2])];
    const peopleLoaded = gridResponse(page, PERSON_GRID);
    await page.goto(`${BASE_URL}/contractors/${seededId}`, { waitUntil: 'commit' });
    const peopleBody = await (await peopleLoaded).json();
    check('seeded contractor: the people section total is the number of people under its contracts in the database', peopleBody.totalRows === seededPeople, `${peopleBody.totalRows} / DB ${seededPeople}`);
    check('seeded contractor: the contracts section lists all its contracts', await until(async () => await rowsOf(page.locator('table').first()).count() === seededContracts), `DB ${seededContracts}`);
    await page.getByRole('button', { name: fa.contractors.editTitle, exact: true }).click();
    dialog = mainDialog(page);
    await dialog.waitFor();
    await tabOf(dialog, fa, 'contracts').click();
    check('seeded contractor: the edit dialog\'s contracts tab lists the same contracts', await until(async () => await rowsOf(panelOf(dialog, fa, 'contracts')).count() === seededContracts));
    await tabOf(dialog, fa, 'persons').click();
    check('seeded contractor: the edit dialog\'s people tab has people (not saved, only looked at)', await until(async () => await rowsOf(panelOf(dialog, fa, 'persons')).count() > 0));
    await shot('contractor-form-seeded-fa');
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'detached' });
  }
  check('no page errors (admin, fa)', pageErrors.length === 0, pageErrors.join(' | '));
  check('no failed backend calls other than the ones the negative cases provoked', apiLog.filter((entry) => entry.status >= 400 && !/\/(Contractor|ContractorContract)\/(Add|Update|Delete)/.test(entry.url)).length === 0,
    apiLog.filter((entry) => entry.status >= 400).map((entry) => `${entry.status} ${entry.url}`).join(' | '));
  await close();
});

// ============================ layouts ============================
async function layout(language, colorScheme, locale) {
  const t = L[language];
  const tag = `${language}/${colorScheme}`;
  const { page, shot, close } = await openSession({ locale, colorScheme });
  page.on('pageerror', (error) => pageErrors.push(error.message));
  try {
    await gotoContractors(page);
    const headers = (await page.locator('thead tr.grid-view-headings th').allInnerTexts()).map((text) => text.trim());
    check(`${tag}: list headers are translated`, [t.contractors.fields.title, t.contractors.fields.contactorType, t.contractors.fields.contractCount, t.contractors.fields.personCount]
      .every((header) => headers.some((text) => text.startsWith(header))), headers.join(' | '));
    await page.getByRole('button', { name: t.contractors.addButton, exact: true }).click();
    let dialog = mainDialog(page, t);
    await dialog.waitFor();
    const tabs = (await dialog.getByRole('tab').allInnerTexts()).map((text) => text.trim());
    check(`${tag}: the three tabs are translated`, tabs.join('|') === [t.contractors.formTabs.details, t.contractors.formTabs.contracts, t.contractors.formTabs.persons].join('|'), tabs.join('|'));
    const options = await dialog.locator('#contractorType option').allTextContents();
    check(`${tag}: the 15 types are translated`, options.length === 15 && options.every((text, index) => text === t.contractors.contactorTypes[String(index + 1)]), options.slice(0, 3).join(' | '));
    const box = await dialog.boundingBox();
    const panel = panelOf(dialog, t, 'details');
    const scroll = await panel.evaluate((element) => ({ scroll: element.scrollHeight, client: element.clientHeight }));
    check(`${tag}: the dialog fits the screen and the details form is not cut off`, box.height <= 900 && box.y >= 0 && scroll.scroll <= scroll.client + 1,
      `${Math.round(box.width)}×${Math.round(box.height)}; ${scroll.scroll}/${scroll.client}`);
    await shot(`contractor-form-add-${language}-${colorScheme}`);
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'detached' });

    // The PW contractor: its tabs.
    const row = await findContractor(page, TITLE, t);
    await actionsOf(row).nth(0).click();
    dialog = mainDialog(page, t);
    await dialog.waitFor();
    await tabOf(dialog, t, 'contracts').click();
    check(`${tag}: the contracts tab lists the two contracts`, await until(async () => await rowsOf(panelOf(dialog, t, 'contracts')).count() === 2));
    await shot(`contractor-form-contracts-${language}-${colorScheme}`);
    await tabOf(dialog, t, 'persons').click();
    check(`${tag}: the people tab lists the person under the contracts`, await until(async () => await rowsOf(panelOf(dialog, t, 'persons')).count() >= 1));
    const overflow = await dialog.evaluate((element) => element.scrollWidth - element.clientWidth);
    check(`${tag}: the people tab has no horizontal overflow in the dialog`, overflow <= 1, `${overflow}px`);
    await shot(`contractor-form-persons-${language}-${colorScheme}`);
    await page.getByRole('button', { name: t.contractors.persons.addButton, exact: true }).click();
    const assign = assignDialog(page);
    await assign.waitFor();
    await shot(`contractor-form-assign-${language}-${colorScheme}`);
    const assignBox = await assign.boundingBox();
    check(`${tag}: the add-people dialog fits the screen`, assignBox.y >= 0 && assignBox.y + assignBox.height <= 900, `${Math.round(assignBox.height)} high at y=${Math.round(assignBox.y)}`);
    await page.keyboard.press('Escape');
    await assign.waitFor({ state: 'detached' });
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'detached' });

  } finally {
    await close();
  }
}
await section('en/dark', () => layout('en', 'dark', 'en-US'));
await section('ar/light', () => layout('ar', 'light', 'ar-SA'));

// Dark mode in the main language and a narrow screen.
await section('fa/dark and narrow screen', async () => {
  const { page, shot, close } = await openSession({ colorScheme: 'dark' });
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await gotoContractors(page);
  await page.getByRole('button', { name: fa.contractors.addButton, exact: true }).click();
  const dialog = mainDialog(page);
  await dialog.waitFor();
  await shot('contractor-form-add-fa-dark');
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'detached' });
  await page.setViewportSize({ width: 360, height: 740 });
  await sleep(300);
  await page.getByRole('button', { name: fa.contractors.addButton, exact: true }).click();
  await dialog.waitFor();
  await sleep(500);
  const narrow = await dialog.boundingBox();
  check('narrow screen (360 px): the dialog fits the screen', narrow.width <= 360 && narrow.x >= -1 && narrow.y >= 0 && narrow.y + narrow.height <= 741,
    `${Math.round(narrow.width)}×${Math.round(narrow.height)} at ${Math.round(narrow.x)},${Math.round(narrow.y)}`);
  const buttons = await dialog.getByRole('button', { name: fa.contractors.save, exact: true }).boundingBox();
  check('narrow screen (360 px): the save button is reachable inside the dialog', buttons !== null && buttons.y + buttons.height <= narrow.y + narrow.height + 1);
  await shot('contractor-form-add-narrow');
  await page.keyboard.press('Escape');
  await close();
});

// ============================ permissions ============================
async function permissionSetup() {
  const groups = await call('/api/core/UserGroup/GetAll', token);
  const locations = await call('/api/core/Location/GetAll', token);
  const personId = sql(`SELECT TOP 1 LOWER(CONVERT(varchar(36), Id)) FROM core.Person WHERE IsActive = 1 AND FirstName <> 'PW' ORDER BY PersonNumberOnDevice`);
  const id = contractorId();
  for (const [username, [title, menus]] of Object.entries(GROUPS)) {
    const existing = groups.find((group) => group.title === title);
    const groupId = existing?.id ?? crypto.randomUUID();
    await call(existing ? '/api/core/UserGroup/Save' : '/api/core/UserGroup/Add', token, {
      id: groupId, title, accessType: 3, maxConcurrentSessions: 5, cidrPrefix: null, cidrPrefixLength: null,
      userGroupBuildings: [], userGroupPersons: [], userGroupAccesses: [],
      userGroupContractors: [{ userGroupId: groupId, contractorId: id }],
      userGroupLocations: locations.map(({ id: locationId }) => ({ userGroupId: groupId, locationId })),
      userGroupMenus: menus.map(([menuCode, accessType]) => ({ userGroupId: groupId, menuCode, accessType })),
    });
    // A group that was only just added is not always known to the user service yet: try again a few times. 1015 = the user exists.
    for (let attempt = 1; attempt <= 6; attempt += 1) {
      try {
        await call('/api/core/Account/Save/0', token, {
          id: '00000000-0000-0000-0000-000000000000', userGroupId: groupId, username, password: TEST_PASSWORD, isSystemAdmin: false, isActive: true, expireDate: null, personId,
        });
        break;
      } catch (error) {
        if (String(error.message).includes('"errorCodes":[1015]')) break;
        if (attempt === 6) console.log('note: user', username, 'not created:', String(error.message).slice(0, 200));
        else await sleep(2000);
      }
    }
  }
  sql(`UPDATE core.Users SET PasswordChangeDate = GETDATE() WHERE UserName LIKE 'pw[_]ctrf[_]%'`);
}

async function asUser(username, run) {
  await section(username, async () => {
    const { page, shot, close, apiLog } = await openSession({ user: username, password: TEST_PASSWORD });
    page.on('pageerror', (error) => pageErrors.push(error.message));
    try {
      await run({ page, shot, apiLog });
    } finally {
      await close();
    }
  });
}
const addButton = (scope) => scope.getByRole('button', { name: fa.contractors.addButton, exact: true });

if (!TEST_PASSWORD) {
  console.log('SKIP  permission users (GUARDIAN_UI_TEST_PASSWORD not set)');
} else {
  await permissionSetup();
  const id = contractorId();

  await asUser('pw_ctrf_view', async ({ page, shot, apiLog }) => {
    const body = await gotoContractors(page);
    check('view-only (contractors view): the list shows only the contractor of the user group', body.totalRows === 1 && body.rows[0].Title === TITLE, `${body.totalRows} rows`);
    check('view-only: no add button and no row actions on the list', await addButton(page).count() === 0 && await actionsOf(rowsOf(page).first()).count() === 0);
    await rowsOf(page).first().click();
    await page.waitForURL(`**/contractors/${id}`);
    await page.getByRole('heading', { name: TITLE, exact: true }).waitFor();
    check('view-only: the detail page has no edit button', await page.getByRole('button', { name: fa.contractors.editTitle, exact: true }).count() === 0);
    check('view-only: the contracts section lists the contracts without add or row buttons', await until(async () => await rowsOf(page).count() === 2)
      && await page.getByRole('button', { name: fa.contractorContracts.addButton, exact: true }).count() === 0 && await actionsOf(rowsOf(page).first()).count() === 0);
    check('view-only without the persons menu: no people section and no person grid request', await page.getByRole('heading', { name: fa.contractors.formTabs.persons, exact: true }).count() === 0
      && !apiLog.some((entry) => PERSON_GRID.test(entry.url)));
    await shot('contractor-detail-view-only');
  });

  await asUser('pw_ctrf_edit', async ({ page, shot, apiLog }) => {
    await gotoContractors(page);
    check('edit (no persons menu): the list has the add button and the row actions', await addButton(page).count() === 1 && await actionsOf(rowsOf(page).first()).count() === 2);
    const dialog = await openContractorEdit(page, TITLE);
    const tabs = (await dialog.getByRole('tab').allInnerTexts()).map((text) => text.trim());
    check('edit (no persons menu): the dialog has the details and contracts tabs only', tabs.join('|') === [fa.contractors.formTabs.details, fa.contractors.formTabs.contracts].join('|'), tabs.join('|'));
    await tabOf(dialog, fa, 'contracts').click();
    const panel = panelOf(dialog, fa, 'contracts');
    check('edit: the contracts tab has the add button and the row actions', await until(async () => await rowsOf(panel).count() === 2)
      && await panel.getByRole('button', { name: fa.contractorContracts.addButton, exact: true }).count() === 1 && await actionsOf(rowsOf(panel).first()).count() === 2);
    // A real write by a non-admin: add a contract and delete it again.
    await panel.getByRole('button', { name: fa.contractorContracts.addButton, exact: true }).click();
    const form = contractDialog(page);
    await form.waitFor();
    await form.locator('#contractorContractTitle').fill('PW Contract Three');
    await form.locator('#contractorContractNumber').fill('PW-CTRF-003');
    const responded = page.waitForResponse((response) => /\/ContractorContract\/Add/.test(response.url()), { timeout: 20000 });
    await form.getByRole('button', { name: fa.contractorContracts.save, exact: true }).click();
    check('edit: a user group with the contractor can add a contract', (await responded).status() === 200 && contractRow('PW-CTRF-003') !== '');
    await form.waitFor({ state: 'detached' });
    await until(async () => await rowIn(panel, 'PW-CTRF-003').count() === 1);
    await actionsOf(rowIn(panel, 'PW-CTRF-003')).nth(1).click();
    const confirm = confirmDialog(page);
    await confirm.waitFor();
    await confirm.getByRole('button', { name: fa.common.delete, exact: true }).click();
    await confirm.waitFor({ state: 'detached' });
    check('edit: …and delete it again', await until(async () => contractRow('PW-CTRF-003') === ''));
    check('edit (no persons menu): no person grid request was made', !apiLog.some((entry) => PERSON_GRID.test(entry.url)));
    await shot('contractor-form-edit-no-persons-menu');
  });

  await asUser('pw_ctrf_view_pv', async ({ page, shot }) => {
    await gotoContractors(page);
    await rowsOf(page).first().click();
    await page.waitForURL(`**/contractors/${id}`);
    await page.getByRole('heading', { name: TITLE, exact: true }).waitFor();
    check('view-only + persons view: the people section is there with the person under the contracts', await until(async () => await rowIn(page, PEOPLE.alpha.last).count() === 1));
    check('view-only + persons view: no add-person button and no row actions', await page.getByRole('button', { name: fa.contractors.persons.addButton, exact: true }).count() === 0
      && await actionsOf(rowIn(page, PEOPLE.alpha.last)).count() === 0);
    await shot('contractor-detail-view-persons-view');
  });

  await asUser('pw_ctrf_edit_pv', async ({ page, shot }) => {
    await gotoContractors(page);
    const dialog = await openContractorEdit(page, TITLE);
    const tabs = (await dialog.getByRole('tab').allInnerTexts()).map((text) => text.trim());
    check('edit + persons view: three tabs', tabs.length === 3, tabs.join('|'));
    await tabOf(dialog, fa, 'contracts').click();
    check('edit + persons view: the contracts tab can be edited', await panelOf(dialog, fa, 'contracts').getByRole('button', { name: fa.contractorContracts.addButton, exact: true }).count() === 1);
    await tabOf(dialog, fa, 'persons').click();
    const panel = panelOf(dialog, fa, 'persons');
    check('edit + persons view: the people tab lists the person but offers no add button and no row actions', await until(async () => await rowIn(panel, PEOPLE.alpha.last).count() === 1)
      && await panel.getByRole('button', { name: fa.contractors.persons.addButton, exact: true }).count() === 0 && await actionsOf(rowIn(panel, PEOPLE.alpha.last)).count() === 0);
    await shot('contractor-form-persons-view-only');
  });

  await asUser('pw_ctrf_edit_pe', async ({ page, shot }) => {
    await gotoContractors(page);
    const dialog = await openContractorEdit(page, TITLE);
    await tabOf(dialog, fa, 'persons').click();
    const panel = panelOf(dialog, fa, 'persons');
    check('edit + persons edit: the people tab has the add button and the row actions', await until(async () => await rowIn(panel, PEOPLE.alpha.last).count() === 1)
      && await panel.getByRole('button', { name: fa.contractors.persons.addButton, exact: true }).count() === 1 && await actionsOf(rowIn(panel, PEOPLE.alpha.last)).count() === 2);
    // A real write by a non-admin: put Beta under the first contract, then take him out.
    await panel.getByRole('button', { name: fa.contractors.persons.addButton, exact: true }).click();
    const assign = assignDialog(page);
    await assign.waitFor();
    await chooseOption(assign, '#contractorPersonContract', { label: label(C1_EDITED, C1.number) });
    await choosePeople(page, fa, assign.locator('#contractorPersonPeople'), fa.contractors.persons.people, [PEOPLE.beta]);
    await assign.getByRole('button', { name: fa.contractors.persons.save, exact: true }).click();
    await assign.waitFor({ state: 'detached', timeout: 20000 });
    check('edit + persons edit: a person can be put under a contract', personRow(PEOPLE.beta) === `${contractId(C1.number)}|2` && await until(async () => await rowIn(panel, PEOPLE.beta.last).count() === 1));
    await actionsOf(rowIn(panel, PEOPLE.beta.last)).nth(1).click();
    const confirm = confirmDialog(page);
    await confirm.waitFor();
    await confirm.getByRole('button', { name: fa.contractors.persons.remove, exact: true }).click();
    await confirm.waitFor({ state: 'detached' });
    check('edit + persons edit: …and taken out again', await until(async () => personRow(PEOPLE.beta).startsWith('|')));
    await shot('contractor-form-persons-edit');
  });

  await asUser('pw_check_none', async ({ page, apiLog }) => {
    await page.goto(`${BASE_URL}/contractors`, { waitUntil: 'commit' });
    await page.getByRole('heading', { name: fa.noAccess.title, exact: true }).waitFor();
    check('no contractors menu: the page shows the «no access» card and loads no contractor', !apiLog.some((entry) => CONTRACTOR_GRID.test(entry.url)));
  });
}

// ============================ deleting ============================
await section('deleting', async () => {
  const { page, shot, close } = await openSession();
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await gotoContractors(page);
  let row = await findContractor(page, TITLE);
  await actionsOf(row).nth(1).click();
  let confirm = confirmDialog(page);
  await confirm.waitFor();
  check('delete: the confirmation names the contractor', await confirm.getByText(fill(fa.contractors.deleteConfirm, { title: TITLE }), { exact: true }).isVisible());
  await confirm.getByRole('button', { name: fa.common.delete, exact: true }).click();
  check('delete: a contractor with contracts is refused with «این پیمانکار قرارداد دارد …» and stays', await until(() => alertText(confirm, fa.contractors.errors['has-contracts']).isVisible())
    && contractorRow(TITLE) !== '');
  await shot('contractor-delete-refused-fa');
  await confirm.getByRole('button', { name: fa.common.cancel, exact: true }).click();
  await confirm.waitFor({ state: 'detached' });

  // Take the people out of the contracts, delete the contracts in the dialog, then the contractor.
  sql(`UPDATE core.Person SET ContractorContractId = NULL WHERE ContractorContractId IN (SELECT Id FROM core.ContractorContract WHERE ContractNumber LIKE 'PW-CTRF-%')`);
  const dialog = await openContractorEdit(page, TITLE);
  await tabOf(dialog, fa, 'contracts').click();
  const panel = panelOf(dialog, fa, 'contracts');
  await until(async () => await rowsOf(panel).count() === 2);
  for (const number of [C1.number, C2.number]) {
    await actionsOf(rowIn(panel, number)).nth(1).click();
    confirm = confirmDialog(page);
    await confirm.waitFor();
    await confirm.getByRole('button', { name: fa.common.delete, exact: true }).click();
    await confirm.waitFor({ state: 'detached', timeout: 15000 });
  }
  check('delete: contracts without people are deleted in the contracts tab', await until(() => contractRow(C1.number) === '' && contractRow(C2.number) === '') && await until(() => panel.getByText(fa.contractorContracts.empty, { exact: true }).isVisible()));
  await tabOf(dialog, fa, 'persons').click();
  check('delete: with no contract left the people tab says contracts come first', await panelOf(dialog, fa, 'persons').getByText(fa.contractors.persons.noContracts, { exact: true }).isVisible());
  await dialog.getByRole('button', { name: fa.contractors.close, exact: true }).click();
  await dialog.waitFor({ state: 'detached' });
  row = await findContractor(page, TITLE);
  if (TEST_PASSWORD) {
    // The permission part put the contractor into the contractors of user groups: the database refuses the delete.
    await actionsOf(row).nth(1).click();
    confirm = confirmDialog(page);
    await confirm.waitFor();
    await confirm.getByRole('button', { name: fa.common.delete, exact: true }).click();
    check('delete: a contractor that a user group links is refused with «در جای دیگری استفاده شده …» and stays',
      await until(() => alertText(confirm, fa.contractors.errors['in-use']).isVisible()) && contractorRow(TITLE) !== '');
    await shot('contractor-delete-in-use-fa');
    await confirm.getByRole('button', { name: fa.common.cancel, exact: true }).click();
    await confirm.waitFor({ state: 'detached' });
    sql(`DELETE core.UserGroupContractor WHERE ContractorId IN (SELECT Id FROM core.Contractor WHERE Title LIKE 'PW Contractor Form%')`);
  }
  await actionsOf(row).nth(1).click();
  confirm = confirmDialog(page);
  await confirm.waitFor();
  await confirm.getByRole('button', { name: fa.common.delete, exact: true }).click();
  await confirm.waitFor({ state: 'detached', timeout: 15000 });
  check('delete: a contractor without contracts is deleted', await until(() => contractorRow(TITLE) === ''));
  check('no page errors (delete)', pageErrors.length === 0, pageErrors.join(' | '));
  await close();
});

cleanup();
check('cleanup: test contractor, contracts and people removed', sql(`SELECT COUNT(*) FROM core.Contractor WHERE Title LIKE 'PW Contractor Form%'`) === '0'
  && sql(`SELECT COUNT(*) FROM core.ContractorContract WHERE ContractNumber LIKE 'PW-CTRF-%'`) === '0'
  && sql(`SELECT COUNT(*) FROM core.Person WHERE FirstName = 'PW' AND LastName LIKE 'Ctrf%'`) === '0');
const failed = results.filter((result) => !result.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
