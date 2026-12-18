// Live check of the multi-select column filter of the grids (GridViewMultiSelectFilter): a column that shows an enum is
// filtered by one OR SEVERAL values (a field naming what is chosen + a floating list of checkboxes), the yes/no columns stay a
// single native drop-down.
// - persons grid (PersonType, Gender): the field starts as «همه», the list lists every type, one tick filters (one request,
//   `contain` + a comma list), two ticks add up (n1 + n2), the field names the choice and counts it, clear (the field's X and the
//   list's «پاک کردن»), other column filters combine with it, the list is as wide as readable (never narrower than 240 px even
//   in a narrow column), Escape / a click outside close it and Escape gives the focus back;
// - building spaces (13 types: a search box in the list), building units, contractors (15 types: search, three types chosen,
//   the CSV export holds every row of the filter);
// - local grid: the «مناطق» tab of a person (other access, source column) filters in the browser with no request;
// - the yes/no filter of the units grid is still the native select (and as wide as a list filter), en dark / ar / 390 px.
// Read-only: nothing is saved. Needs GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD. node tools/ui-check/grid-multiselect-filter.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { BASE_URL, openSession } from './session.mjs';
import { closeFilter, filterCount, filterOptionTexts, filterPanel, filterSummary, filterTrigger, openFilter, setFilterValues } from './multiselect-filter-helpers.mjs';

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
const API = process.env.GUARDIAN_API_URL ?? 'https://localhost:44318';
const locales = Object.fromEntries(['fa', 'en', 'ar'].map((language) => [language,
  JSON.parse(readFileSync(new URL(`../../src/i18n/locales/${language}.json`, import.meta.url), 'utf8'))]));
const fa = locales.fa;
let failures = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failures += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`);
};
const sql = (query) => execFileSync('sqlcmd', ['-S', '.', '-U', 'sa', '-P', 'master', '-d', 'Guardian', '-C', '-I', '-h', '-1', '-W', '-f', '65001',
  '-Q', `SET NOCOUNT ON; ${query}`], { encoding: 'utf8' }).replace(/^﻿/u, '').trim();
const fill = (text, params) => text.replace(/\{\{(\w+)\}\}/gu, (_, key) => params[key]);
const filterName = (texts, header) => fill(texts.gridView.filterColumn, { column: header });
const condition = (url) => new URL(url).searchParams.get('C') ?? '';
const box = (locator) => locator.evaluate((element) => {
  const rect = element.getBoundingClientRect();
  return { top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right, height: rect.height, width: rect.width };
});

const { page, shot, close } = await openSession();
const pageErrors = [];
page.on('pageerror', (error) => pageErrors.push(error.message));
const requests = [];
page.on('request', (request) => { if (request.url().includes('/api/') && request.method() !== 'OPTIONS') requests.push(request.url()); });
const countOf = (pattern) => requests.filter((url) => pattern.test(url)).length;

const isGrid = (pattern) => (response) => pattern.test(response.url()) && response.request().method() === 'GET' && !/Csv|Excel/u.test(response.url());
async function openGrid(path, pattern) {
  const loaded = page.waitForResponse(isGrid(pattern));
  await page.goto(`${BASE_URL}${path}`, { waitUntil: 'commit' });
  const response = await loaded;
  await page.locator('tr.grid-view-row').first().waitFor();
  await page.waitForTimeout(400);
  return response.json();
}
/** Runs `action` and returns the grid response that follows (the filter applies after a short pause). */
async function applied(pattern, action) {
  const loaded = page.waitForResponse(isGrid(pattern), { timeout: 8000 });
  await action();
  const response = await loaded;
  await page.waitForTimeout(250);
  return { url: response.url(), body: await response.json() };
}
// The cells of one column of the grid that has that header (a page may hold several grids).
const columnTexts = (header) => page.evaluate((name) => {
  const table = [...document.querySelectorAll('table')].find((candidate) => [...candidate.querySelectorAll('thead tr.grid-view-headings th')].some((th) => th.textContent.trim() === name));
  if (!table) return [];
  const index = [...table.querySelectorAll('thead tr.grid-view-headings th')].findIndex((th) => th.textContent.trim() === name);
  return [...table.querySelectorAll('tr.grid-view-row')].map((row) => row.children[index]?.textContent.trim() ?? '');
}, header);

// ---------- persons grid ----------
{
  const PERSONS = /Person\/GridViewPersonFullInfoWithDevice/u;
  const typeHeader = fa.persons.fields.personType;
  const typeLabel = filterName(fa, typeHeader);
  const genderLabel = filterName(fa, fa.persons.fields.gender);
  const typeNames = [1, 2, 3, 4].map((value) => fa.persons.personTypes[value]);
  const firstLoad = await openGrid('/persons', PERSONS);

  check('persons: the person type field starts as «همه», nothing chosen', await filterSummary(page, typeLabel) === fa.gridView.allValues && await filterCount(page, typeLabel) === 0);
  const trigger = filterTrigger(page, typeLabel);
  const closedBox = await box(trigger.locator('xpath=..'));
  check('persons: the field is at least 9rem wide', closedBox.width >= 143.5, `${Math.round(closedBox.width)} px`);
  const options = await filterOptionTexts(page, typeLabel);
  check('persons: the list names every person type (no «همه» row, they are checkboxes)', JSON.stringify(options) === JSON.stringify(typeNames), options.join(' | '));
  const panel = await openFilter(page, typeLabel);
  const panelBox = await box(panel);
  check('persons: the list is at least 240 px wide', panelBox.width >= 239, `${Math.round(panelBox.width)} px (field ${Math.round(closedBox.width)} px)`);
  check('persons: the list opens under its field, inside the screen',
    panelBox.top >= closedBox.bottom - 1 && panelBox.left >= 0 && panelBox.right <= 1440, `${Math.round(panelBox.left)}–${Math.round(panelBox.right)}`);
  const labelsFit = await panel.locator('label:has(input)').evaluateAll((labels) => labels.every((label) => label.scrollWidth <= label.clientWidth + 1));
  check('persons: every choice reads in full (nothing cut)', labelsFit);
  check('persons: a short list has no search box', await panel.getByRole('textbox').count() === 0);
  await shot('multiselect-persons-open-fa');

  // Escape closes the list and gives the focus back to the field; a click outside closes it too
  await page.keyboard.press('Escape');
  await panel.waitFor({ state: 'hidden' });
  check('persons: Escape closes the list and the focus returns to the field', await trigger.evaluate((element) => element === document.activeElement));
  await openFilter(page, typeLabel);
  await page.locator('h1, h2, h3').first().click({ position: { x: 4, y: 4 }, force: true });
  await panel.waitFor({ state: 'hidden' });
  check('persons: a click outside closes the list', true);
  await trigger.focus();
  await page.keyboard.press('Enter');
  await panel.waitFor();
  check('persons: Enter on the field opens the list', await panel.isVisible());
  await page.keyboard.press('Escape');
  await panel.waitFor({ state: 'hidden' });

  // one value, another value, both
  requests.length = 0;
  const only = async (values) => {
    const result = await applied(PERSONS, () => setFilterValues(page, typeLabel, values));
    return { ...result, total: result.body.totalRows, types: await columnTexts(typeHeader) };
  };
  const total = firstLoad.totalRows;
  const one = await only(['1']);
  check('persons: one type → one request with «contain» and that value', condition(one.url).includes('PersonType=1¤3') && one.types.every((text) => text === typeNames[0]), `${one.total} rows; ${condition(one.url)}`);
  const two = await only(['2']);
  const both = await only(['1', '2']);
  check('persons: two types → one request, the values as a comma list', condition(both.url).includes('PersonType=1,2¤3'), condition(both.url));
  check('persons: two types → the rows of both (n1 + n2) and only those types', both.total === one.total + two.total && both.types.length > 0
    && both.types.every((text) => text === typeNames[0] || text === typeNames[1]),
  `${one.total} + ${two.total} = ${both.total}`);
  check('persons: the field names the choice and counts it', await filterSummary(page, typeLabel) === `${typeNames[0]}، ${typeNames[1]} 2`
    || (await filterSummary(page, typeLabel)).includes(typeNames[0]) && (await filterSummary(page, typeLabel)).includes(typeNames[1]) && await filterCount(page, typeLabel) === 2,
  await filterSummary(page, typeLabel));
  await shot('multiselect-persons-chosen-fa');

  // ticks arrive in any order, the values go in the list's own order; three ticks inside the pause make one request
  requests.length = 0;
  const three = await applied(PERSONS, async () => {
    const list = await openFilter(page, typeLabel);
    await list.locator('input[value="3"]').check();
    await list.locator('input[value="2"]').uncheck();
    await list.locator('input[value="2"]').check();
    await closeFilter(page, typeLabel);
  });
  await page.waitForTimeout(600);
  check('persons: ticks made within the pause make one request, values in the list\'s order', condition(three.url).includes('PersonType=1,2,3¤3') && countOf(PERSONS) === 1,
    `${condition(three.url)}; ${countOf(PERSONS)} request(s)`);

  // another column's filter combines with it
  const withGender = await applied(PERSONS, () => setFilterValues(page, genderLabel, ['2']));
  const bothGenderTwo = await columnTexts(fa.persons.fields.gender);
  check('persons: person type and gender filters combine', condition(withGender.url).includes('PersonType=1,2,3¤3') && condition(withGender.url).includes('Gender=2¤3')
    && withGender.body.totalRows <= three.body.totalRows && bothGenderTwo.every((text) => text === bothGenderTwo[0]), condition(withGender.url));
  check('persons: the gender filter with two choices is a multi-select too', (await filterOptionTexts(page, genderLabel)).length === 2);

  // clear: the X inside the field, then the list's own «پاک کردن»
  const cleared = await applied(PERSONS, () => page.locator('.grid-view-filter-field', { has: filterTrigger(page, typeLabel) }).locator('.grid-view-filter-clear').click());
  check('persons: the X of the field clears that filter at once', !condition(cleared.url).includes('PersonType') && condition(cleared.url).includes('Gender=2¤3')
    && await filterSummary(page, typeLabel) === fa.gridView.allValues);
  await applied(PERSONS, () => setFilterValues(page, typeLabel, ['1', '3']));
  const listClear = await applied(PERSONS, async () => {
    const list = await openFilter(page, typeLabel);
    await list.getByRole('button', { name: fa.datePicker.clear, exact: true }).click();
  });
  check('persons: «پاک کردن» in the list clears the choice', !condition(listClear.url).includes('PersonType') && await filterCount(page, typeLabel) === 0);
  await closeFilter(page, typeLabel);
  const allCleared = await applied(PERSONS, () => page.getByRole('button', { name: fa.gridView.clearFilters, exact: true }).click());
  check('persons: «پاک کردن فیلترها» clears the gender and everything', !/Gender|PersonType/u.test(condition(allCleared.url)) && allCleared.body.totalRows === total, `${allCleared.body.totalRows} / ${total}`);

  // the persons export carries the multi filter
  await applied(PERSONS, () => setFilterValues(page, typeLabel, ['1', '2']));
  const csvRequest = page.waitForRequest((request) => /Person\/.*Csv/u.test(request.url()), { timeout: 15000 });
  await page.locator('main').getByRole('button', { name: fa.gridView.export.csv, exact: true }).click();
  const csvUrl = (await csvRequest).url();
  check('persons: the CSV export asks for the same filter (type 1,2)', condition(csvUrl).includes('PersonType=1,2¤3'), condition(csvUrl));
}

// ---------- building spaces: 13 types → a search box ----------
{
  const SPACES = /BuildingSpace\/GridView/u;
  const typeLabel = filterName(fa, fa.buildingSpaces.fields.spaceType);
  const natureLabel = filterName(fa, fa.buildingSpaces.fields.spaceNature);
  await openGrid('/building-spaces', SPACES);
  const panel = await openFilter(page, typeLabel);
  const search = panel.getByRole('textbox');
  check('spaces: a list of 13 types has a search box with focus', await search.count() === 1 && await search.evaluate((element) => element === document.activeElement));
  await search.fill('پارک');
  await page.waitForTimeout(200);
  const found = await panel.locator('label:has(input)').allInnerTexts();
  check('spaces: the search narrows the list (letter variants tolerated)', found.length >= 1 && found.length < 13 && found.some((text) => text.includes(fa.buildingSpaces.spaceTypes[1])), found.join(' | '));
  await search.fill('zzzz');
  await page.waitForTimeout(200);
  check('spaces: nothing found → the «موردی پیدا نشد.» note', await panel.getByText(fa.searchableSelect.noMatch, { exact: true }).isVisible());
  await search.fill('');
  await closeFilter(page, typeLabel);
  const parkingAndStorage = await applied(SPACES, () => setFilterValues(page, typeLabel, ['1', '2']));
  const expectedPS = Number(sql('SELECT COUNT(*) FROM core.BuildingSpace WHERE SpaceType IN (1, 2)'));
  check('spaces: parking + storage → all of both, from the database', parkingAndStorage.body.totalRows === expectedPS && condition(parkingAndStorage.url).includes('SpaceType=1,2¤3'), `${parkingAndStorage.body.totalRows} / ${expectedPS}`);
  const shared = await applied(SPACES, () => setFilterValues(page, typeLabel, ['7', '8', '9', '99']));
  const afterNature = await applied(SPACES, () => setFilterValues(page, natureLabel, ['2']));
  const expectedShared = Number(sql('SELECT COUNT(*) FROM core.BuildingSpace WHERE SpaceType IN (7, 8, 9, 99) AND SpaceNature = 2'));
  check('spaces: four types together, then the nature column too → the database count', shared.body.totalRows === expectedShared && afterNature.body.totalRows === expectedShared && expectedShared >= 5, `${shared.body.totalRows} / ${afterNature.body.totalRows} / ${expectedShared}`);
  const natureOptions = await filterOptionTexts(page, natureLabel);
  check('spaces: the nature column lists its two natures as a multi-select', natureOptions.length === 2, natureOptions.join(' | '));
  await shot('multiselect-spaces-fa');
}

// ---------- building units ----------
{
  const UNITS = /BuildingUnit\/GridView/u;
  const typeLabel = filterName(fa, fa.buildingUnits.fields.unitType);
  const vacantLabel = filterName(fa, fa.buildingUnits.fields.isEmpty);
  await openGrid('/building-units', UNITS);
  const unitTypes = await filterOptionTexts(page, typeLabel);
  check('units: the unit type is a multi-select with every type', unitTypes.length === 5, unitTypes.join(' | '));
  const chosen = await applied(UNITS, () => setFilterValues(page, typeLabel, ['1', '2']));
  const expected = Number(sql('SELECT COUNT(*) FROM core.BuildingUnit WHERE UnitType IN (1, 2)'));
  check('units: types 1 and 2 → the database count', chosen.body.totalRows === expected && condition(chosen.url).includes('UnitType=1,2¤3'), `${chosen.body.totalRows} / ${expected}`);
  await setFilterValues(page, typeLabel, []);
  // a yes/no column stays a single native select
  const vacant = page.getByLabel(vacantLabel, { exact: true });
  check('units: the yes/no column is still a native select', await vacant.evaluate((element) => element.tagName === 'SELECT'));
  const vacantBox = await box(vacant.locator('xpath=..'));
  check('units: the native select is at least 9rem wide', vacantBox.width >= 143.5, `${Math.round(vacantBox.width)} px`);
  const vacantRows = await applied(UNITS, () => vacant.selectOption('0'));
  check('units: the yes/no filter still sends one value', condition(vacantRows.url).includes('IsEmpty=0¤1'), condition(vacantRows.url));
}

// ---------- contractors: 15 types, three chosen, CSV ----------
{
  const CONTRACTORS = /Contractor\/GridViewData/u;
  const typeLabel = filterName(fa, fa.contractors.fields.contactorType);
  await openGrid('/contractors', CONTRACTORS);
  const options = await filterOptionTexts(page, typeLabel);
  check('contractors: the contractor type lists its 15 types', options.length === 15, String(options.length));
  const three = await applied(CONTRACTORS, () => setFilterValues(page, typeLabel, ['2', '4', '5']));
  const expected = Number(sql('SELECT COUNT(*) FROM core.Contractor WHERE ContactorType IN (2, 4, 5)'));
  check('contractors: three types → the database count', three.body.totalRows === expected && expected >= 3 && condition(three.url).includes('ContactorType=2,4,5¤3'), `${three.body.totalRows} / ${expected}`);
  const event = page.waitForEvent('download', { timeout: 30000 });
  await page.locator('main').getByRole('button', { name: fa.gridView.export.csv, exact: true }).click();
  const file = await event;
  const lines = readFileSync(await file.path(), 'utf8').replace(/^﻿/u, '').split('\r\n').filter(Boolean);
  check('contractors: the CSV holds every row of the filter (and its header)', lines.length === expected + 1, `${lines.length - 1} rows / ${expected}`);
}

// ---------- local grid: a person's «مناطق» tab, other access ----------
{
  const { token } = await (await fetch(`${API}/api/core/Auth/Token`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId: process.env.GUARDIAN_UI_USER, secret: process.env.GUARDIAN_UI_PASSWORD }) })).json();
  const gridUrl = new URL(`${API}/api/core/Person/GridViewPersonFullInfo`);
  for (const [key, value] of Object.entries({ C: '', S: '', P: 1, I: 60 })) gridUrl.searchParams.set(key, String(value));
  const persons = (await (await fetch(gridUrl, { headers: { Authorization: `Bearer ${token}` } })).json()).rows;
  const reportOf = async (personIds) => (await fetch(`${API}/api/core/Person/LocationAccessReport`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ personIds }),
  })).json();
  const report = await reportOf(persons.map((row) => row.Id));
  const bySource = new Map();
  for (const row of report.filter((entry) => entry.sourceType !== 1)) {
    const counts = bySource.get(row.personId) ?? {};
    counts[row.sourceType] = (counts[row.sourceType] ?? 0) + 1;
    bySource.set(row.personId, counts);
  }
  const [personId] = [...bySource].find(([, entry]) => Object.keys(entry).length >= 2) ?? [];
  // the person's own report, as the tab asks for it (the rows other than the direct ones)
  const counts = {};
  if (personId) for (const row of (await reportOf([personId])).filter((entry) => entry.sourceType !== 1)) counts[row.sourceType] = (counts[row.sourceType] ?? 0) + 1;
  check('local grid: found a person with two kinds of other access', Boolean(personId), JSON.stringify(counts ?? {}));
  if (personId) {
    const sources = Object.keys(counts);
    const sourceHeader = fa.persons.locations.columns.source;
    const sourceLabel = filterName(fa, sourceHeader);
    await page.goto(`${BASE_URL}/persons/${personId}/edit`, { waitUntil: 'commit' });
    await page.getByRole('tab', { name: fa.persons.tabs.locations, exact: true }).click();
    await page.getByLabel(sourceLabel, { exact: true }).waitFor();
    await page.waitForTimeout(1200);
    const allRows = (await columnTexts(sourceHeader)).length;
    const expectedAll = Object.values(counts).reduce((sum, value) => sum + value, 0);
    check('local grid: the tab lists the person\'s other access rows', allRows === expectedAll, `${allRows} / ${expectedAll}`);
    requests.length = 0;
    await setFilterValues(page, sourceLabel, [sources[0]]);
    await page.waitForTimeout(900);
    const firstRows = (await columnTexts(sourceHeader)).length;
    await setFilterValues(page, sourceLabel, sources);
    await page.waitForTimeout(900);
    const bothRows = await columnTexts(sourceHeader);
    check('local grid: one source → its rows; two sources → both, filtered in the browser',
      firstRows === counts[sources[0]] && bothRows.length === expectedAll && new Set(bothRows).size === 2 && requests.filter((url) => /LocationAccessReport|GridView/u.test(url)).length === 0,
      `${firstRows} / ${counts[sources[0]]}; ${bothRows.length} / ${expectedAll}; requests ${requests.length}`);
    await shot('multiselect-local-grid-fa');
  }
}

// ---------- en dark, ar, 390 px ----------
for (const [language, scheme, locale, width] of [['en', 'dark', 'en-US', 1440], ['ar', 'light', 'ar-SA', 1440], ['fa', 'light', 'fa-IR', 390]]) {
  const texts = locales[language];
  const session = await openSession({ colorScheme: scheme, locale });
  const tag = `${language}/${scheme}/${width}`;
  try {
    const { page: lp } = session;
    await lp.addInitScript((lng) => localStorage.setItem('guardian.language', lng), language);
    await lp.setViewportSize({ width, height: 800 });
    const loaded = lp.waitForResponse((response) => /BuildingSpace\/GridView/u.test(response.url()) && response.request().method() === 'GET');
    await lp.goto(`${BASE_URL}/building-spaces`, { waitUntil: 'commit' });
    await loaded;
    await lp.locator('tr.grid-view-row').first().waitFor();
    await lp.waitForTimeout(500);
    const label = filterName(texts, texts.buildingSpaces.fields.spaceType);
    // on a phone the sticky actions column covers most of the narrow grid (that is how the grid is laid out, not this
    // filter): open the list with a script click instead of a pointer click
    await filterTrigger(lp, label).evaluate((element) => { element.scrollIntoView({ block: 'center', inline: 'center' }); element.click(); });
    const list = filterPanel(lp, label);
    await list.waitFor();
    const rect = await box(list);
    const view = await lp.evaluate(() => ({ width: window.innerWidth, height: window.innerHeight }));
    check(`${tag}: the list fits inside the screen`, rect.left >= -0.5 && rect.right <= view.width + 0.5 && rect.top >= -0.5 && rect.bottom <= view.height + 0.5, `${Math.round(rect.left)}–${Math.round(rect.right)} of ${view.width}`);
    check(`${tag}: the list is at least 240 px wide (or the whole narrow screen)`, rect.width >= Math.min(239, view.width - 17), `${Math.round(rect.width)} px`);
    await list.locator('input[type=checkbox]').nth(0).check();
    await list.locator('input[type=checkbox]').nth(1).check();
    await lp.waitForTimeout(700);
    check(`${tag}: two ticks → the field counts 2`, await filterCount(lp, label) === 2);
    await session.shot(`multiselect-spaces-${language}-${scheme}-${width}`);
    await closeFilter(lp, label);
  } finally {
    await session.close();
  }
}

check('no page errors in the whole run', pageErrors.length === 0, pageErrors.join(' | '));
console.log(failures === 0 ? '\nAll checks passed.' : `\n${failures} check(s) failed.`);
await close();
process.exit(failures === 0 ? 0 : 1);
