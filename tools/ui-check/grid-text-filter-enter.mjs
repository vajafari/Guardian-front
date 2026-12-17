// Live check: a text filter of a grid, and the search boxes of the person grids, search when Enter is pressed — not on every
// typed character (fewer queries to the database); every other filter (list, date, number) still applies after a short pause.
// - persons grid: typing a name / number in a column filter sends nothing and leaves the export disabled; Enter sends one
//   request («شامل») whose rows and total match the database; a new operator searches at once with the typed text; a list
//   filter applies without Enter and leaves a typed text waiting; invalid text is not searched; the funnel clears everything;
// - persons page search box: one name lookup per Enter, the list keeps what was searched when the edit page is left and
//   re-entered; - person picker (car form): toolbar search and column filter on Enter, the dialog stays open, a local grid
//   («selected only») filters in the browser on Enter without any request; - location people dialog: toolbar search;
// - another grid (cars): its title filter.
// Needs GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD. node tools/ui-check/grid-text-filter-enter.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { BASE_URL, openSession } from './session.mjs';
import { pickerDialog } from './person-picker-helpers.mjs';
import { filterSummary, setFilterValues } from './multiselect-filter-helpers.mjs';

const fa = JSON.parse(readFileSync(new URL('../../src/i18n/locales/fa.json', import.meta.url), 'utf8'));
const fill = (text, params) => text.replace(/\{\{(\w+)\}\}/gu, (_, key) => params[key]);
const results = [];
function check(name, ok, detail = '') {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`);
}
const sql = (query) => execFileSync('sqlcmd', ['-S', '.', '-U', 'sa', '-P', 'master', '-d', 'Guardian', '-C', '-h', '-1', '-W', '-f', '65001',
  '-Q', `SET NOCOUNT ON; ${query}`], { encoding: 'utf8' }).replace(/^﻿/u, '').trim();

const GRID = /Person\/GridViewPersonFullInfoWithDevice/u;
const NAME_LOOKUP = /Person\/SearchSummaryByFullName/u;
const condition = (url) => new URL(url).searchParams.get('C') ?? '';
/** Counts the requests of the page that match `pattern` from now on. */
function watch(page, pattern) {
  const urls = [];
  page.on('request', (request) => {
    if (pattern.test(request.url()) && request.method() !== 'OPTIONS') urls.push(request.url());
  });
  return { urls, reset: () => { urls.length = 0; } };
}
const filterBox = (scope, header) => scope.getByLabel(fill(fa.gridView.filterColumn, { column: header }), { exact: true });
const columnTexts = (scope, header) => scope.locator('tr.grid-view-row').evaluateAll((rows, name) => {
  const heads = [...(rows[0]?.closest('table')?.querySelectorAll('thead tr.grid-view-headings th') ?? [])];
  const index = heads.findIndex((th) => th.textContent.trim() === name);
  return rows.map((row) => row.children[index]?.textContent.trim() ?? '');
}, header);
const gridResponse = (page, pattern = GRID) => page.waitForResponse((response) => pattern.test(response.url()) && response.request().method() !== 'OPTIONS');
const LONG_PAUSE = 1500; // longer than the grid's 400 ms pause of the other filters

const { page, shot, close } = await openSession();
const pageErrors = [];
page.on('pageerror', (error) => pageErrors.push(error.message));

async function openPersons() {
  const loaded = gridResponse(page);
  await page.goto(`${BASE_URL}/persons`, { waitUntil: 'commit' });
  await loaded;
  await page.locator('tr.grid-view-row').first().waitFor();
  await page.waitForTimeout(300);
}

try {
  // ---------- persons grid: column filters ----------
  await openPersons();
  const grid = watch(page, GRID);
  const lastName = filterBox(page, fa.persons.fields.lastName);
  const firstName = filterBox(page, fa.persons.fields.firstName);
  const personNumber = filterBox(page, fa.persons.columns.personNumber);
  const personTypeLabel = fill(fa.gridView.filterColumn, { column: fa.persons.fields.personType });
  const csv = page.locator('main').getByRole('button', { name: fa.gridView.export.csv, exact: true });
  check('start: the export is enabled', await csv.isEnabled());

  await lastName.pressSequentially('احمد', { delay: 150 });
  await page.waitForTimeout(LONG_PAUSE);
  check('typing in a text filter sends no request', grid.urls.length === 0, `${grid.urls.length} requests`);
  check('typing: the export waits for the search', await csv.isDisabled());
  let loaded = gridResponse(page);
  await lastName.press('Enter');
  let response = await loaded;
  await page.waitForTimeout(800);
  check('Enter: exactly one request, with «شامل» on the last name', grid.urls.length === 1 && condition(response.url()).includes('LastName=احمد¤5'),
    `${grid.urls.length} requests, ${condition(response.url())}`);
  const expected = sql("SELECT COUNT(*) FROM core.Person WHERE IsActive = 1 AND LastName LIKE N'%احمد%'");
  const body = await response.json();
  const lastNames = await columnTexts(page, fa.persons.fields.lastName);
  check('Enter: the rows and the total are the database\'s', String(body.totalRows) === expected && lastNames.length > 0 && lastNames.every((text) => text.includes('احمد')),
    `${body.totalRows} / db ${expected}, ${lastNames.slice(0, 3).join(', ')}`);
  check('Enter: the export is enabled again', await csv.isEnabled());

  grid.reset();
  await lastName.pressSequentially('ی', { delay: 150 });
  await page.waitForTimeout(LONG_PAUSE);
  check('a second typed character sends nothing either', grid.urls.length === 0);
  loaded = gridResponse(page);
  await lastName.press('Enter');
  response = await loaded;
  await page.waitForTimeout(500);
  check('a refined search is one more request', grid.urls.length === 1 && condition(response.url()).includes('LastName=احمدی¤5'), condition(response.url()));

  // A new operator searches at once, with the text typed so far.
  grid.reset();
  await lastName.fill('محمدی');
  await page.waitForTimeout(LONG_PAUSE);
  check('typing before choosing an operator sends nothing', grid.urls.length === 0);
  loaded = gridResponse(page);
  await page.getByLabel(fill(fa.gridView.filterOperator, { column: fa.persons.fields.lastName }), { exact: true }).selectOption('equal');
  response = await loaded;
  await page.waitForTimeout(500);
  check('a new operator searches at once with the typed text', grid.urls.length === 1 && condition(response.url()).includes('LastName=محمدی¤1'), condition(response.url()));
  const equalNames = await columnTexts(page, fa.persons.fields.lastName);
  check('operator «برابر»: only that exact last name', equalNames.length > 0 && equalNames.every((text) => text === 'محمدی'), equalNames.slice(0, 3).join(', '));

  // A list filter applies by itself and leaves a text still waiting for Enter.
  grid.reset();
  await firstName.fill('زز');
  loaded = gridResponse(page);
  await setFilterValues(page, personTypeLabel, ['2']);
  response = await loaded;
  await page.waitForTimeout(800);
  check('a list filter applies without Enter, the typed first name keeps waiting',
    grid.urls.length === 1 && condition(response.url()).includes('PersonType=2¤3') && !condition(response.url()).includes('FirstName'), condition(response.url()));
  grid.reset();
  loaded = gridResponse(page);
  await firstName.press('Enter');
  response = await loaded;
  await page.waitForTimeout(500);
  check('Enter then searches with everything typed', grid.urls.length === 1 && condition(response.url()).includes('FirstName=زز¤5')
    && condition(response.url()).includes('PersonType=2¤3') && condition(response.url()).includes('LastName=محمدی¤1'), condition(response.url()));

  // The funnel clears every filter in one request.
  grid.reset();
  const clear = page.locator('tr.grid-view-filters > td.grid-view-row-actions').getByRole('button', { name: fa.gridView.clearFilters });
  loaded = gridResponse(page);
  await clear.click();
  response = await loaded;
  await page.waitForTimeout(800);
  check('clear filters: one request without the filters, the fields are empty', grid.urls.length === 1 && !/LastName|FirstName|PersonType/u.test(condition(response.url()))
    && await lastName.inputValue() === '' && await firstName.inputValue() === '' && await filterSummary(page, personTypeLabel) === fa.gridView.allValues, condition(response.url()));

  // The person number is a text search as well («شامل»), not a range.
  grid.reset();
  await personNumber.pressSequentially('71', { delay: 150 });
  await page.waitForTimeout(LONG_PAUSE);
  check('person number: typing sends nothing', grid.urls.length === 0);
  loaded = gridResponse(page);
  await personNumber.press('Enter');
  response = await loaded;
  await page.waitForTimeout(500);
  const numberExpected = sql("SELECT COUNT(*) FROM core.Person WHERE IsActive = 1 AND CAST(PersonNumberOnDevice AS varchar(20)) LIKE '%71%'");
  check('person number: Enter searches «شامل» and the total is the database\'s',
    condition(response.url()).includes('PersonNumberOnDevice=71¤5') && String((await response.json()).totalRows) === numberExpected, `${condition(response.url())} / db ${numberExpected}`);

  // Text the grid cannot search is reported and not sent.
  grid.reset();
  await clear.click();
  await page.waitForTimeout(LONG_PAUSE);
  grid.reset();
  await lastName.fill('a=b');
  await lastName.press('Enter');
  await page.waitForTimeout(LONG_PAUSE);
  check('invalid text: not searched, the message is shown', grid.urls.length === 0 && await page.getByText(fa.gridView.invalidFilter).first().isVisible());
  loaded = gridResponse(page);
  await lastName.fill('رضایی');
  await lastName.press('Enter');
  response = await loaded;
  check('valid text after it: searched', condition(response.url()).includes('LastName=رضایی¤5'), condition(response.url()));
  await shot('grid-text-filter-persons-fa');

  // ---------- persons page: the search box ----------
  await openPersons();
  const lookups = watch(page, NAME_LOOKUP);
  const gridAgain = watch(page, GRID);
  const searchBox = page.getByLabel(fa.persons.searchPlaceholder, { exact: true });
  await searchBox.pressSequentially('احمدی', { delay: 150 });
  await page.waitForTimeout(LONG_PAUSE);
  check('search box: typing sends no lookup and no grid request', lookups.urls.length === 0 && gridAgain.urls.length === 0, `${lookups.urls.length} / ${gridAgain.urls.length}`);
  loaded = gridResponse(page);
  await searchBox.press('Enter');
  await loaded;
  await page.waitForTimeout(800);
  const searchRows = await page.locator('tr.grid-view-row').count();
  check('search box: Enter makes one lookup and the grid shows the matches', lookups.urls.length === 1 && searchRows > 0 && gridAgain.urls.length >= 1, `${lookups.urls.length} lookups, ${searchRows} rows`);

  // Leaving for the edit page and coming back keeps what was searched, not what was typed after it.
  await searchBox.pressSequentially('زززز', { delay: 80 });
  await page.locator('tr.grid-view-row .grid-view-row-actions button').first().click();
  await page.waitForURL(/\/persons\/[^/]+\/edit/u);
  loaded = gridResponse(page);
  await page.getByRole('button', { name: fa.persons.detail.back }).click();
  await loaded;
  await page.locator('tr.grid-view-row').first().waitFor();
  check('back from the edit page: the searched text is kept (not the unsearched one)', await searchBox.inputValue() === 'احمدی', await searchBox.inputValue());

  // Clearing the box and pressing Enter shows everyone again.
  lookups.reset();
  loaded = gridResponse(page);
  await searchBox.fill('');
  await page.waitForTimeout(800);
  check('clearing the text alone sends nothing', lookups.urls.length === 0);
  await searchBox.press('Enter');
  response = await loaded;
  check('Enter on an empty box lists everyone again', !condition(response.url()).includes('Id='), condition(response.url()));

  // ---------- person picker (car form) ----------
  await page.goto(`${BASE_URL}/cars`, { waitUntil: 'commit' });
  await gridResponse(page, /Car\/GridView/u);
  await page.getByRole('button', { name: fa.cars.addButton }).click();
  const carDialog = page.getByRole('dialog').filter({ has: page.locator('#carTitle') });
  await carDialog.locator('#carPerson').click();
  const picker = pickerDialog(page, fa.cars.fields.person);
  await picker.locator('tr.grid-view-row').first().waitFor();
  await page.waitForTimeout(500);
  const pickerGrid = watch(page, GRID);
  const pickerSearch = picker.getByLabel(fa.persons.searchPlaceholder, { exact: true });
  await pickerSearch.pressSequentially('رضایی', { delay: 150 });
  await page.waitForTimeout(LONG_PAUSE);
  check('picker: typing in the search box sends nothing', pickerGrid.urls.length === 0);
  loaded = gridResponse(page);
  await pickerSearch.press('Enter');
  response = await loaded;
  await page.waitForTimeout(500);
  check('picker: Enter searches once, first and last name', pickerGrid.urls.length === 1 && condition(response.url()).includes('FirstName=رضایی¤5') && condition(response.url()).includes('LastName=رضایی¤5'), condition(response.url()));
  check('picker: the dialog stays open after Enter', await picker.isVisible());
  await pickerSearch.fill('');
  loaded = gridResponse(page);
  await pickerSearch.press('Enter');
  await loaded;
  await page.waitForTimeout(500);

  pickerGrid.reset();
  const pickerLastName = filterBox(picker, fa.persons.fields.lastName);
  await pickerLastName.pressSequentially('کریمی', { delay: 150 });
  await page.waitForTimeout(LONG_PAUSE);
  check('picker: typing in a column filter sends nothing', pickerGrid.urls.length === 0);
  loaded = gridResponse(page);
  await pickerLastName.press('Enter');
  response = await loaded;
  check('picker: Enter in a column filter searches once', pickerGrid.urls.length === 1 && condition(response.url()).includes('LastName=کریمی¤5'), condition(response.url()));
  check('picker: still open', await picker.isVisible());
  await picker.getByRole('button', { name: fa.common.cancel, exact: true }).click();

  // A local grid («selected only»): the filter works in the browser, on Enter.
  await carDialog.locator('#carPerson').click();
  await picker.locator('tr.grid-view-row').first().waitFor();
  await picker.locator('tr.grid-view-row').first().click();
  await picker.getByRole('button', { name: fa.common.confirmTitle, exact: true }).click();
  await carDialog.locator('#carPerson').click();
  await picker.getByLabel(fa.picker.selectedOnly).check();
  await page.waitForTimeout(1200);
  const localBefore = await picker.locator('tr.grid-view-row').count();
  const anyPersonRequest = watch(page, /\/api\/core\/Person\//u);
  const localFilter = filterBox(picker, fa.persons.fields.lastName);
  await localFilter.pressSequentially('zz-no-such-person', { delay: 60 });
  await page.waitForTimeout(LONG_PAUSE);
  check('local grid: typing leaves the rows as they are', await picker.locator('tr.grid-view-row').count() === localBefore && localBefore === 1, `${localBefore} rows`);
  await localFilter.press('Enter');
  await page.waitForTimeout(500);
  check('local grid: Enter filters in the browser, with no request', await picker.locator('tr.grid-view-row').count() === 0 && anyPersonRequest.urls.length === 0,
    `${anyPersonRequest.urls.length} requests`);
  await picker.getByRole('button', { name: fa.common.cancel, exact: true }).click();
  await carDialog.getByRole('button', { name: fa.common.cancel, exact: true }).click();

  // ---------- another grid: cars ----------
  const carGrid = watch(page, /Car\/GridView/u);
  const carTitle = page.locator('tr.grid-view-filters input').first();
  await carTitle.pressSequentially('پژو', { delay: 150 });
  await page.waitForTimeout(LONG_PAUSE);
  check('cars grid: typing in the title filter sends nothing', carGrid.urls.length === 0);
  loaded = gridResponse(page, /Car\/GridView/u);
  await carTitle.press('Enter');
  response = await loaded;
  await page.waitForTimeout(500);
  check('cars grid: Enter searches once', carGrid.urls.length === 1 && condition(response.url()).includes('¤5'), condition(response.url()));

  // ---------- location people dialog ----------
  const locationId = sql('SELECT TOP 1 LOWER(CONVERT(varchar(36), Id)) FROM core.Location ORDER BY LocationNumber');
  await page.goto(`${BASE_URL}/locations/${locationId}/edit`, { waitUntil: 'commit' });
  await page.getByRole('button', { name: fa.locations.people.editButton }).click();
  const peopleDialog = page.getByRole('dialog');
  await peopleDialog.locator('tr.grid-view-row').first().waitFor();
  await page.waitForTimeout(500);
  const locationGrid = watch(page, GRID);
  const locationSearch = peopleDialog.getByLabel(fa.persons.searchPlaceholder, { exact: true });
  await locationSearch.pressSequentially('رضایی', { delay: 150 });
  await page.waitForTimeout(LONG_PAUSE);
  check('location people: typing in the search box sends nothing', locationGrid.urls.length === 0);
  loaded = gridResponse(page);
  await locationSearch.press('Enter');
  response = await loaded;
  await page.waitForTimeout(500);
  check('location people: Enter searches once', locationGrid.urls.length === 1 && condition(response.url()).includes('LastName=رضایی¤5'), condition(response.url()));
  await shot('grid-text-filter-location-people-fa');
} finally {
  await close();
}

check('no page errors', pageErrors.length === 0, pageErrors.join(' | '));
const failed = results.filter((item) => !item.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
if (failed.length) process.exitCode = 1;
