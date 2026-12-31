// Live check of the list filter of the grids (GridViewMultiSelectFilter): a column that shows an enum, or the title of another record, is
// filtered by one or several values of a floating list of checkboxes. The field in the filter row says only how many values are chosen, so
// the column keeps its width. The ticks filter the grid with Enter or «اعمال», one query for the whole choice; the yes/no columns stay a
// single native drop-down. Which columns have such a list, and what the lists of records offer: `grid-record-filters.mjs`.
// The parts run at the same time, each in a browser of its own:
// - the list (persons grid): what it offers, its width and place, Escape / a click outside / Enter on the field;
// - ticks and queries (persons grid): ticking sends nothing, Enter and «اعمال» send one request, a choice that is not applied is dropped, the same
//   choice again sends nothing, the X of the field, «پاک کردن» of the list, the width of the columns;
// - several columns together, «پاک کردن فیلترها» and the CSV export (persons grid);
// - a long list (13 types of a space): the search box, ticks of values that the search hides, the chosen values first, the arrow keys;
// - units and contractors (15 types, the CSV export), and the yes/no filter, which is still a native select;
// - a local grid (the doors of the door access report), filtered in the browser with no request;
// - en dark, ar, 390 px.
// Read-only: nothing is saved. Needs GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD, optional GUARDIAN_UI_DB (default Guardian).
// node tools/ui-check/grid-multiselect-filter.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { BASE_URL, browserPart } from './session.mjs';
import { createResults, fill, fitsSideways, locales, signIn } from './access-world.mjs';
import {
  applyFilter, clearFilter, closeFilter, filterCount, filterField, filterOptions, filterOptionTexts, filterPanel, filterSummary, filterTrigger, openFilter,
  setFilterValues,
} from './multiselect-filter-helpers.mjs';

const results = createResults();
const { check, finish } = results;
const { fa } = locales;
const json = JSON.stringify;
const sql = (query) => execFileSync('sqlcmd', ['-S', '.', '-U', 'sa', '-P', 'master', '-d', process.env.GUARDIAN_UI_DB ?? 'Guardian', '-C', '-I', '-h', '-1', '-W', '-f', '65001',
  '-Q', `SET NOCOUNT ON; ${query}`], { encoding: 'utf8' }).replace(/^﻿/u, '').trim();
const filterName = (texts, header) => fill(texts.gridView.filterColumn, { column: header });
const chosen = (texts, count) => fill(texts.gridView.chosenCount, { count });
const condition = (url) => new URL(url).searchParams.get('C') ?? '';
/** Longer than the pause after which the other filters apply by themselves. */
const LONGER_THAN_THE_PAUSE_MS = 600;
const box = (locator) => locator.evaluate((element) => {
  const { top, bottom, left, right, width } = element.getBoundingClientRect();
  return { top, bottom, left, right, width };
});
const isFocused = (locator) => locator.evaluate((element) => element === document.activeElement);
const ticksOf = (panel) => panel.locator('input[type=checkbox]:checked').evaluateAll((inputs) => inputs.map((input) => input.value));

/** The grid of one part (`pattern` is its address) and the requests that its page sends. */
function gridOf(page, pattern) {
  const requests = [];
  page.on('request', (request) => { if (request.url().includes('/api/') && request.method() !== 'OPTIONS') requests.push(request.url()); });
  const isGrid = (response) => pattern.test(response.url()) && response.request().method() === 'GET' && !/Csv|Excel/u.test(response.url());
  return {
    async open(path) {
      const loaded = page.waitForResponse(isGrid);
      await page.goto(`${BASE_URL}${path}`, { waitUntil: 'commit' });
      const response = await loaded;
      await page.locator('tr.grid-view-row').first().waitFor();
      await page.waitForTimeout(400);
      return response.json();
    },
    /** Runs `action` and answers the grid request that follows: its condition, the number of its rows and how many requests there were. */
    async applied(action) {
      const loaded = page.waitForResponse(isGrid);
      requests.length = 0;
      await action();
      const response = await loaded;
      await page.waitForTimeout(LONGER_THAN_THE_PAUSE_MS);
      return { condition: condition(response.url()), total: (await response.json()).totalRows, requests: requests.filter((url) => pattern.test(url)).length };
    },
    /** Runs `action` and answers how many requests the grid sends, also after the pause of the other filters. */
    async requestsOf(action) {
      requests.length = 0;
      await action();
      await page.waitForTimeout(LONGER_THAN_THE_PAUSE_MS);
      return requests.filter((url) => pattern.test(url)).length;
    },
    /** The cells of the column that has this header (a page can have several grids). */
    columnTexts: (header) => page.evaluate((name) => {
      const headings = (table) => [...table.querySelectorAll('thead tr.grid-view-headings th')].map((th) => th.textContent.trim());
      const table = [...document.querySelectorAll('table')].find((candidate) => headings(candidate).includes(name));
      if (!table) return [];
      const index = headings(table).indexOf(name);
      return [...table.querySelectorAll('tr.grid-view-row')].map((row) => row.children[index]?.textContent.trim() ?? '');
    }, header),
    columnWidths: () => page.locator('thead tr.grid-view-headings th').evaluateAll((cells) => cells.map((cell) => Math.round(cell.getBoundingClientRect().width))),
  };
}

const PERSONS = /Person\/GridViewPersonFullInfoWithDevice/u;
const typeHeader = fa.persons.fields.personType;
const typeLabel = filterName(fa, typeHeader);
const genderLabel = filterName(fa, fa.persons.fields.gender);
const typeNames = [1, 2, 3, 4].map((value) => fa.persons.personTypes[value]);

async function listPart({ page, shot }) {
  await gridOf(page, PERSONS).open('/persons');
  check('the field starts as «همه», nothing chosen', await filterSummary(page, typeLabel) === fa.gridView.allValues && await filterCount(page, typeLabel) === 0);
  const trigger = filterTrigger(page, typeLabel);
  const field = await box(filterField(page, typeLabel));
  check('the field is at least 9rem wide', field.width >= 143.5, `${Math.round(field.width)} px`);
  const options = await filterOptionTexts(page, typeLabel);
  check('the list names every person type (no «همه» row, they are checkboxes)', json(options) === json(typeNames), options.join(' | '));
  const panel = await openFilter(page, typeLabel);
  const list = await box(panel);
  check('the list is at least 240 px wide', list.width >= 239, `${Math.round(list.width)} px (field ${Math.round(field.width)} px)`);
  check('the list opens under its field, inside the screen', list.top >= field.bottom - 1 && list.left >= 0 && list.right <= 1440, `${Math.round(list.left)}–${Math.round(list.right)}`);
  check('every choice reads in full (nothing cut)', await panel.locator('label:has(input)').evaluateAll((labels) => labels.every((label) => label.scrollWidth <= label.clientWidth + 1)));
  check('a short list has no search box', await panel.getByRole('textbox').count() === 0);
  check('nothing is ticked: «پاک کردن» is not there, «اعمال» has no number', !await panel.getByText(fa.datePicker.clear, { exact: true }).isVisible()
    && (await panel.getByRole('button', { name: fa.gridView.applyFilter }).innerText()).trim() === fa.gridView.applyFilter);
  await shot('list-filter-open-fa');

  await page.keyboard.press('Escape');
  await panel.waitFor({ state: 'hidden' });
  check('Escape closes the list and the focus returns to the field', await isFocused(trigger));
  await openFilter(page, typeLabel);
  await page.locator('h1, h2, h3').first().click({ position: { x: 4, y: 4 }, force: true });
  await panel.waitFor({ state: 'hidden' });
  check('a click outside closes the list', true);
  await trigger.focus();
  await page.keyboard.press('Enter');
  await panel.waitFor();
  check('Enter on the field opens the list', await panel.isVisible());
  await trigger.click();
  await panel.waitFor({ state: 'hidden' });
  check('a click on the field of an open list closes it', await filterCount(page, typeLabel) === 0);
  await trigger.click();
  await panel.waitFor();
  check('and a click on it opens the list again', await panel.isVisible());
}

async function queriesPart({ page, shot }) {
  const grid = gridOf(page, PERSONS);
  const { totalRows } = await grid.open('/persons');
  const trigger = filterTrigger(page, typeLabel);
  const panel = filterPanel(page, typeLabel);
  const tick = async (values) => { for (const value of values) await panel.locator(`input[value="${value}"]`).check(); };
  const [widths, field] = [await grid.columnWidths(), await box(filterField(page, typeLabel))];

  const whileTicking = await grid.requestsOf(async () => { await openFilter(page, typeLabel); await tick(['3', '1']); });
  const button = panel.getByRole('button', { name: fa.gridView.applyFilter });
  check('two ticks send no request, and the field still says «همه»', whileTicking === 0 && await filterSummary(page, typeLabel) === fa.gridView.allValues, `${whileTicking} request(s)`);
  check('the button counts the ticks', /\b2\b/u.test(await button.innerText()), await button.innerText());
  await shot('list-filter-ticked-fa');
  const afterEscape = await grid.requestsOf(() => closeFilter(page, typeLabel));
  await openFilter(page, typeLabel);
  check('Escape drops the ticks', afterEscape === 0 && (await ticksOf(panel)).length === 0 && await filterCount(page, typeLabel) === 0);
  await tick(['2']);
  const afterClickOutside = await grid.requestsOf(async () => {
    await page.locator('h1, h2, h3').first().click({ position: { x: 4, y: 4 }, force: true });
    await panel.waitFor({ state: 'hidden' });
  });
  await openFilter(page, typeLabel);
  check('a click outside drops the ticks too', afterClickOutside === 0 && (await ticksOf(panel)).length === 0);

  // Enter while the focus is on a checkbox
  await tick(['3', '1']);
  const both = await grid.applied(() => page.keyboard.press('Enter'));
  const bothTexts = await grid.columnTexts(typeHeader);
  check('Enter applies both ticks with one request, as a comma list in the order of the list', both.requests === 1 && both.condition.includes('PersonType=1,3¤3'), `${both.requests} request(s), ${both.condition}`);
  check('Enter closes the list and the focus returns to the field', !await panel.isVisible() && await isFocused(trigger));
  check('the field says how many are chosen and not which', await filterSummary(page, typeLabel) === chosen(fa, 2) && await filterCount(page, typeLabel) === 2, await filterSummary(page, typeLabel));
  check('the name of the field says it too', await trigger.getAttribute('aria-label') === `${typeLabel}: ${chosen(fa, 2)}`);
  await shot('list-filter-applied-fa');

  const again = await grid.requestsOf(async () => { await openFilter(page, typeLabel); await applyFilter(page, typeLabel); });
  check('the same choice again sends no request', again === 0 && await filterCount(page, typeLabel) === 2, `${again} request(s)`);

  const one = await grid.applied(() => setFilterValues(page, typeLabel, ['1']));
  const oneTexts = await grid.columnTexts(typeHeader);
  const other = await grid.applied(async () => {
    await openFilter(page, typeLabel);
    await panel.locator('input[value="1"]').uncheck();
    await tick(['3']);
    await button.click();
  });
  check('the button applies with one request and closes the list', other.requests === 1 && other.condition.includes('PersonType=3¤3') && !await panel.isVisible(), `${other.requests} request(s), ${other.condition}`);
  check('two types bring the rows of both and no others', both.total === one.total + other.total && one.total > 0 && other.total > 0
    && bothTexts.every((text) => [typeNames[0], typeNames[2]].includes(text)) && oneTexts.every((text) => text === typeNames[0]), `${one.total} + ${other.total} = ${both.total}`);

  // «پاک کردن» of the list only takes the ticks off; the X of the field shows every row at once
  const listClear = await grid.requestsOf(async () => {
    await openFilter(page, typeLabel);
    await panel.getByRole('button', { name: fa.datePicker.clear, exact: true }).click();
  });
  check('«پاک کردن» of the list takes the ticks off and sends nothing yet', listClear === 0 && (await ticksOf(panel)).length === 0 && await filterCount(page, typeLabel) === 1);
  const emptied = await grid.applied(() => page.keyboard.press('Enter'));
  check('and Enter shows every row again', emptied.requests === 1 && !emptied.condition.includes('PersonType') && emptied.total === totalRows && await filterSummary(page, typeLabel) === fa.gridView.allValues);
  await grid.applied(() => setFilterValues(page, typeLabel, ['1', '2']));
  const cleared = await grid.applied(() => clearFilter(page, typeLabel));
  check('the X of the field clears the filter at once', cleared.requests === 1 && !cleared.condition.includes('PersonType') && cleared.total === totalRows && await filterCount(page, typeLabel) === 0);

  // Every type together brings the same rows, so only the field could make a column wider.
  const all = await grid.applied(() => setFilterValues(page, typeLabel, ['1', '2', '3', '4']));
  const [widthsAfter, fieldAfter] = [await grid.columnWidths(), await box(filterField(page, typeLabel))];
  check('four chosen values make no column and no field wider', all.total === totalRows && json(widths) === json(widthsAfter) && Math.abs(field.width - fieldAfter.width) < 1, `${widths} → ${widthsAfter}`);
}

async function togetherPart({ page }) {
  const grid = gridOf(page, PERSONS);
  const { totalRows } = await grid.open('/persons');
  const types = await grid.applied(() => setFilterValues(page, typeLabel, ['1', '2', '3']));
  const withGender = await grid.applied(() => setFilterValues(page, genderLabel, ['2']));
  const genders = await grid.columnTexts(fa.persons.fields.gender);
  check('person type and gender filter together', withGender.condition.includes('PersonType=1,2,3¤3') && withGender.condition.includes('Gender=2¤3')
    && withGender.total <= types.total && genders.every((text) => text === genders[0]), withGender.condition);
  check('the gender, with two choices, has a list too', (await filterOptionTexts(page, genderLabel)).length === 2);
  const typeOff = await grid.applied(() => clearFilter(page, typeLabel));
  check('the X of one field leaves the other filter', !typeOff.condition.includes('PersonType') && typeOff.condition.includes('Gender=2¤3'), typeOff.condition);
  const allOff = await grid.applied(() => page.getByRole('button', { name: fa.gridView.clearFilters, exact: true }).click());
  check('«پاک کردن فیلترها» clears them all', !/Gender|PersonType/u.test(allOff.condition) && allOff.total === totalRows, `${allOff.total} / ${totalRows}`);

  await grid.applied(() => setFilterValues(page, typeLabel, ['1', '2']));
  const csvRequest = page.waitForRequest((request) => /Person\/.*Csv/u.test(request.url()), { timeout: 15000 });
  await page.locator('main').getByRole('button', { name: fa.gridView.export.csv, exact: true }).click();
  const csv = condition((await csvRequest).url());
  check('the CSV export of the server asks for the same filter', csv.includes('PersonType=1,2¤3'), csv);
}

async function longListPart({ page, shot }) {
  const grid = gridOf(page, /BuildingSpace\/GridView/u);
  const spaceType = filterName(fa, fa.buildingSpaces.fields.spaceType);
  const nature = filterName(fa, fa.buildingSpaces.fields.spaceNature);
  await grid.open('/building-spaces');
  const order = (await filterOptions(page, spaceType)).map(({ value }) => value);
  const panel = await openFilter(page, spaceType);
  const search = panel.getByRole('textbox');
  const labels = () => panel.locator('label:has(input[type=checkbox])').allInnerTexts();
  check('a list of 13 types has a search box with the focus', order.length === 13 && await search.count() === 1 && await isFocused(search));
  await search.fill('پارک');
  const found = await labels();
  check('the search narrows the list', found.length >= 1 && found.length < 13 && found.some((text) => text.includes(fa.buildingSpaces.spaceTypes[1])), found.join(' | '));
  await panel.locator('input[value="1"]').check();
  await search.fill('zzzz');
  check('a search that finds nothing says so', await panel.getByText(fa.searchableSelect.noMatch, { exact: true }).isVisible());
  await search.fill(fa.buildingSpaces.spaceTypes[2]);
  await panel.locator('input[value="2"]').check();
  const parkingAndStorage = await grid.applied(() => search.press('Enter'));
  const inDatabase = Number(sql('SELECT COUNT(*) FROM core.BuildingSpace WHERE SpaceType IN (1, 2)'));
  check('Enter in the search box applies every tick, also one that the search hides', parkingAndStorage.requests === 1 && parkingAndStorage.condition.includes('SpaceType=1,2¤3')
    && parkingAndStorage.total === inDatabase, `${parkingAndStorage.total} / ${inDatabase}, ${parkingAndStorage.condition}`);

  await grid.applied(() => setFilterValues(page, spaceType, ['7', '9', '99']));
  const reopened = (await filterOptions(page, spaceType)).map(({ value }) => value);
  const others = order.filter((value) => !['7', '9', '99'].includes(value));
  check('a long list opens with the chosen values first', json(reopened.slice(3)) === json(others) && json(reopened.slice(0, 3)) === json(order.filter((value) => !others.includes(value))), reopened.join(' '));

  await openFilter(page, spaceType);
  await page.keyboard.press('ArrowDown');
  check('the arrow goes from the search box to the first choice', await isFocused(panel.locator('input[type=checkbox]').first()));
  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowUp');
  check('the arrows go between the choices', await isFocused(panel.locator('input[type=checkbox]').nth(1)));
  await shot('list-filter-keyboard-fa');
  const byKeyboard = await grid.applied(() => page.keyboard.press('Enter'));
  check('Space ticks and Enter applies, without the mouse', byKeyboard.requests === 1 && byKeyboard.condition.includes(`SpaceType=${reopened.slice(1, 3).join(',')}¤3`), byKeyboard.condition);

  const shared = await grid.applied(() => setFilterValues(page, spaceType, ['7', '8', '9', '99']));
  const withNature = await grid.applied(() => setFilterValues(page, nature, ['2']));
  const sharedInDatabase = Number(sql('SELECT COUNT(*) FROM core.BuildingSpace WHERE SpaceType IN (7, 8, 9, 99) AND SpaceNature = 2'));
  check('four types, then the nature too: the count of the database', shared.total >= withNature.total && withNature.total === sharedInDatabase && sharedInDatabase >= 5, `${shared.total} / ${withNature.total} / ${sharedInDatabase}`);
  check('the nature has a list with its two natures', (await filterOptionTexts(page, nature)).length === 2);
}

async function otherGridsPart({ page }) {
  const units = gridOf(page, /BuildingUnit\/GridView/u);
  const unitType = filterName(fa, fa.buildingUnits.fields.unitType);
  await units.open('/building-units');
  check('units: the list has every type', (await filterOptionTexts(page, unitType)).length === 5);
  const chosenUnits = await units.applied(() => setFilterValues(page, unitType, ['1', '2']));
  const unitsInDatabase = Number(sql('SELECT COUNT(*) FROM core.BuildingUnit WHERE UnitType IN (1, 2)'));
  check('units: types 1 and 2 → the count of the database', chosenUnits.total === unitsInDatabase && chosenUnits.condition.includes('UnitType=1,2¤3'), `${chosenUnits.total} / ${unitsInDatabase}`);
  await units.applied(() => setFilterValues(page, unitType, []));
  const vacant = page.getByLabel(filterName(fa, fa.buildingUnits.fields.isEmpty), { exact: true });
  check('units: the yes/no column is still a native select, as wide as a list filter', await vacant.evaluate((element) => element.tagName === 'SELECT') && (await box(vacant.locator('xpath=..'))).width >= 143.5);
  const vacantUnits = await units.applied(() => vacant.selectOption('0'));
  check('units: it applies by itself and sends one value', vacantUnits.requests === 1 && vacantUnits.condition.includes('IsEmpty=0¤1'), vacantUnits.condition);

  const contractors = gridOf(page, /Contractor\/GridViewData/u);
  const contractorType = filterName(fa, fa.contractors.fields.contactorType);
  await contractors.open('/contractors');
  check('contractors: the list has 15 types', (await filterOptionTexts(page, contractorType)).length === 15);
  const three = await contractors.applied(() => setFilterValues(page, contractorType, ['2', '4', '5']));
  const inDatabase = Number(sql('SELECT COUNT(*) FROM core.Contractor WHERE ContactorType IN (2, 4, 5)'));
  check('contractors: three types → the count of the database', three.requests === 1 && three.total === inDatabase && inDatabase >= 3 && three.condition.includes('ContactorType=2,4,5¤3'), `${three.total} / ${inDatabase}`);
  const event = page.waitForEvent('download', { timeout: 30000 });
  await page.locator('main').getByRole('button', { name: fa.gridView.export.csv, exact: true }).click();
  const lines = readFileSync(await (await event).path(), 'utf8').split('\r\n').filter(Boolean);
  check('contractors: the CSV holds every row of the filter and its header', lines.length === inDatabase + 1, `${lines.length - 1} rows / ${inDatabase}`);
}

async function localGridPart({ page, shot }) {
  const report = await (await signIn())('/api/core/Person/DoorAccessReport', {});
  const counts = {};
  for (const { doorId } of report) counts[doorId] = (counts[doorId] ?? 0) + 1;
  const [first, second] = Object.keys(counts);
  check('local grid: the report has two doors', Boolean(second), json(counts));
  if (!second) return;
  const titleOf = (id) => report.find(({ doorId }) => doorId === id).doorTitle;
  const doorHeader = fa.doorAccessReport.columns.door;
  const door = filterName(fa, doorHeader);
  const grid = gridOf(page, /DoorAccessReport|GridView/u);
  /** The number of rows the grid says it has («ردیف ۱ تا ۱۵ از ۵۷»); it shows one page of them. */
  const total = async () => {
    const footer = page.locator('.grid-view-row-range');
    if (!await footer.count()) return 0;
    const text = (await footer.innerText()).replace(/[۰-۹]/gu, (digit) => String(digit.charCodeAt(0) - 0x06f0)).replace(/[٬,]/gu, '');
    return Number(text.match(/\d+/gu).at(-1));
  };
  await page.goto(`${BASE_URL}/door-access-report`, { waitUntil: 'commit' });
  await page.getByRole('button', { name: fa.doorAccessReport.runButton, exact: true }).click();
  await page.locator('tr.grid-view-row').first().waitFor();
  await page.waitForTimeout(600);
  check('local grid: the grid holds every row of the report', await total() === report.length, `${await total()} / ${report.length}`);
  let requests = await grid.requestsOf(async () => {
    const panel = await openFilter(page, door);
    await panel.locator(`input[value="${first}"]`).check();
  });
  check('local grid: a tick alone does not filter', await total() === report.length);
  requests += await grid.requestsOf(() => applyFilter(page, door));
  const [firstTotal, firstTexts] = [await total(), await grid.columnTexts(doorHeader)];
  requests += await grid.requestsOf(() => setFilterValues(page, door, [first, second]));
  check('local grid: one door → its rows; two doors → both, filtered in the browser', firstTotal === counts[first] && firstTexts.every((text) => text === titleOf(first))
    && await total() === counts[first] + counts[second] && requests === 0, `${firstTotal} / ${counts[first]}; ${await total()} / ${counts[first] + counts[second]}; ${requests} request(s)`);
  await shot('list-filter-local-grid-fa');
}

const languagePart = (language, locale, colorScheme, width) => browserPart(results, `${language} ${colorScheme} ${width}`, async ({ page, shot }) => {
  const texts = locales[language];
  const grid = gridOf(page, /BuildingSpace\/GridView/u);
  await grid.open('/building-spaces');
  // On a phone the side menu takes half of the screen, and the column of the buttons covers the rest of the grid.
  if (width < 640) await page.locator('button[aria-controls="dashboard-side-menu"][aria-expanded="true"]').click();
  const label = filterName(texts, texts.buildingSpaces.fields.spaceType);
  const panel = await openFilter(page, label);
  await panel.locator('input[type=checkbox]').nth(0).check();
  await panel.locator('input[type=checkbox]').nth(1).check();
  const list = await box(panel);
  const view = await page.evaluate(() => ({ width: window.innerWidth, height: window.innerHeight }));
  check(`${language} ${width}: the list fits inside the screen`, list.left >= -0.5 && list.right <= view.width + 0.5 && list.top >= -0.5 && list.bottom <= view.height + 0.5
    && await fitsSideways(panel), `${Math.round(list.left)}–${Math.round(list.right)} of ${view.width}`);
  check(`${language} ${width}: the list is at least 240 px wide (or the whole narrow screen)`, list.width >= Math.min(239, view.width - 17), `${Math.round(list.width)} px`);
  await shot(`list-filter-ticked-${language}-${colorScheme}-${width}`);
  const { requests } = await grid.applied(() => panel.getByRole('button', { name: texts.gridView.applyFilter }).click());
  check(`${language} ${width}: two ticks and the button → one request, the field counts 2`, requests === 1 && await filterSummary(page, label) === chosen(texts, 2), await filterSummary(page, label));
  await shot(`list-filter-applied-${language}-${colorScheme}-${width}`);
}, { language, locale, colorScheme, width });

await Promise.all([
  browserPart(results, 'the list', listPart), browserPart(results, 'ticks and queries', queriesPart), browserPart(results, 'filters together', togetherPart),
  browserPart(results, 'a long list', longListPart), browserPart(results, 'units and contractors', otherGridsPart),
]);
await Promise.all([
  browserPart(results, 'a local grid', localGridPart),
  languagePart('en', 'en-US', 'dark', 1440), languagePart('ar', 'ar-SA', 'light', 1440), languagePart('fa', 'fa-IR', 'light', 390),
]);
finish();
