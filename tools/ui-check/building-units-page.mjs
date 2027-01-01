// Live check of the units page (/building-units): the server grid (columns, default order, paging, filters, sort, Excel / CSV),
// the view / add / edit / delete dialogs with the placement tab (building and floor of a new unit; read-only for an existing one),
// permissions and languages, and that the unit dialog of the tree / floor page is unchanged (no placement tab there).
// The side-menu item itself is checked by menu-property-group.mjs.
// Test data: unit 9801 on floor 3 of block A, the access level "PW Unit Page Level" (no doors), and for the "in use" check a space
// PW-UNITPG-1 that the unit owns. All are deleted again at the end (also when a check fails).
// Needs: dev server, a backend with the BuildingUnit/GridView full-info fix, GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD (admin) and
// GUARDIAN_UI_TEST_PASSWORD (pw_check_view_4, pw_check_edit_4, pw_check_none: groups "PW View 4" / "PW Edit 4" / "PW None", menu code 4);
// optional GUARDIAN_UI_DB, the database of the backend (default Guardian).
// node tools/ui-check/building-units-page.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { BASE_URL, openSession } from './session.mjs';
import { chooseOption, isRequired, isValid, optionTexts, selectedLabel, selectedValue, waitForOptions } from './searchable-select.mjs';
import { setFilterValues } from './multiselect-filter-helpers.mjs';

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
const API = process.env.GUARDIAN_API_URL ?? 'https://localhost:44318';
const locales = Object.fromEntries(['fa', 'en', 'ar'].map((language) => [language,
  JSON.parse(readFileSync(new URL(`../../src/i18n/locales/${language}.json`, import.meta.url), 'utf8'))]));
const TEST_PASSWORD = process.env.GUARDIAN_UI_TEST_PASSWORD;
const UNIT_TITLE = '9801';
const SPACE_NUMBER = 'PW-UNITPG-1';
const LEVEL_TITLE = 'PW Unit Page Level';
const results = [];

function check(name, ok, detail = '') {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`);
}
/** Rows of a query as arrays of columns (ids and numbers only: sqlcmd prints this DB's Persian text as '?'). */
function rows(query) {
  const output = execFileSync('sqlcmd', ['-S', '.', '-U', 'sa', '-P', 'master', '-d', process.env.GUARDIAN_UI_DB ?? 'Guardian', '-C', '-h', '-1', '-W', '-s', '|', '-f', '65001',
    '-Q', `SET NOCOUNT ON; ${query}`], { encoding: 'utf8' }).trim();
  return output ? output.split(/\r?\n/).filter(Boolean).map((line) => line.split('|')) : [];
}
const scalar = (query) => rows(query)[0]?.[0] ?? '';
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
const fill = (template, values) => template.replace(/\{\{(\w+)\}\}/g, (_, key) => values[key]);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const squash = (text) => text.replace(/\s+/g, ' ').trim();
const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const near = (value, expected) => Math.abs(value - expected) <= 2;
const latinDigits = (text) => text.replace(/[۰-۹]/gu, (digit) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit))).replace(/[٠-٩]/gu, (digit) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)));
/** A header with the sort-order badge GridView adds to the columns of a multi-column sort ("Building ¹"). */
const withoutSortBadge = (text) => squash(text).replace(/\s*[0-9۰-۹٠-٩]+$/u, '');

// ---------- setup ----------
const { token } = await api('/api/core/Auth/Token', null, { userId: process.env.GUARDIAN_UI_USER, secret: process.env.GUARDIAN_UI_PASSWORD });
async function cleanupSpaces() {
  for (const [id] of rows(`SELECT LOWER(CAST(Id AS char(36))) FROM core.BuildingSpace WHERE SpaceNumber = '${SPACE_NUMBER}'`)) {
    await api(`/api/core/BuildingSpace/Delete/${id}`, token, {});
  }
}
async function cleanup() {
  await cleanupSpaces();
  for (const [id] of rows(`SELECT LOWER(CAST(Id AS char(36))) FROM core.BuildingUnit WHERE Title = '${UNIT_TITLE}'`)) {
    await api(`/api/core/BuildingUnit/Delete/${id}`, token, {});
  }
  rows(`DELETE core.GuardianControllerAccessLevel WHERE Title = '${LEVEL_TITLE}'`);
}
await cleanup();

// Titles come from the API: sqlcmd prints this DB's Persian titles as '?'.
const buildings = await api('/api/core/Building/Search', token, {});
// The order of utils/buildingOrder: titles by the fa collator (numbers as numbers), then the building number.
const { compare: compareFa } = new Intl.Collator('fa', { numeric: true, sensitivity: 'base' });
const sortedBuildings = [...buildings].sort((a, b) => compareFa(a.title, b.title) || a.buildingNumber - b.buildingNumber);
const [[blockAId]] = rows('SELECT LOWER(CAST(Id AS char(36))) FROM core.Building WHERE BuildingNumber = 1');
const blockA = await api(`/api/core/Building/GetById/${blockAId}`, token);
const blockAFloorsByNumber = [...blockA.floorsFullInfo].sort((a, b) => a.floorActualNumber - b.floorActualNumber);
const [[floor3Id]] = rows(`SELECT LOWER(CAST(Id AS char(36))) FROM core.BuildingFloor WHERE BuildingId = '${blockAId}' AND FloorActualNumber = 3`);
const floor3Title = blockA.floorsFullInfo.find((floor) => floor.id.toLowerCase() === floor3Id).title;
const totalUnits = Number(scalar('SELECT COUNT(*) FROM core.BuildingUnit'));
const allElevators = await api('/api/core/Elevator/SearchFullInfo', token, { includeElevatorFloors: true });
const elevator = allElevators.find((candidate) => candidate.elevatorFloors.length >= 3);
const elevatorFloors = [...elevator.elevatorFloors].sort((a, b) => a.actualFloorNumber - b.actualFloorNumber)
  .map((floor) => ({ id: floor.id.toLowerCase(), title: floor.title }));
// A bare access level (no doors), so saving the unit needs no board.
rows(`INSERT core.GuardianControllerAccessLevel (Id, AccessLevelNumber, Title, IsActive)
  SELECT NEWID(), ISNULL(MAX(AccessLevelNumber), 0) + 1, '${LEVEL_TITLE}', 1 FROM core.GuardianControllerAccessLevel`);
const accessLevelId = scalar(`SELECT LOWER(CAST(Id AS char(36))) FROM core.GuardianControllerAccessLevel WHERE Title = '${LEVEL_TITLE}'`);
console.log(`units ${totalUnits}, block A ${blockA.title} (${blockA.floorsFullInfo.length} floors), floor 3 ${floor3Title}, elevator ${elevator.title}, access level ${accessLevelId}`);

const idsOf = (...indexes) => indexes.map((index) => elevatorFloors[index].id).sort();
// sqlcmd prints the area as "60.0" or "60": the area column goes through Number so both read the same.
const unitRow = () => rows(`SELECT LOWER(CAST(BuildingFloorId AS char(36))), UnitType, CAST(BuildingArea AS float), ResidancePersons, IsEmpty,
  ISNULL(TelephoneNumbers, ''), ISNULL(PostalCode, ''), ISNULL(Description, '') FROM core.BuildingUnit WHERE Title = '${UNIT_TITLE}'`)
  .map((row) => row.map((cell, index) => (index === 2 ? String(Number(cell)) : cell)));
const unitId = () => scalar(`SELECT LOWER(CAST(Id AS char(36))) FROM core.BuildingUnit WHERE Title = '${UNIT_TITLE}'`);
const unitFloors = () => rows(`SELECT LOWER(CAST(m.ElevatorFloorId AS char(36))) FROM core.BuildingUnitElevatorFloor m
  JOIN core.BuildingUnit u ON u.Id = m.BuildingUnitId WHERE u.Title = '${UNIT_TITLE}'`).map(([id]) => id).sort();
const unitLevel = () => scalar(`SELECT LOWER(CAST(AccessLevelId AS char(36))) FROM core.BuildingUnit WHERE Title = '${UNIT_TITLE}'`);
const defaultOrder = 'ORDER BY b.Title, f.FloorActualNumber, bu.Title';
const unitJoins = `FROM core.BuildingUnit bu JOIN core.BuildingFloor f ON f.Id = bu.BuildingFloorId JOIN core.Building b ON b.Id = f.BuildingId`;

// ---------- page helpers ----------
const gridLoaded = (page) => page.waitForResponse((r) => r.url().includes('/BuildingUnit/GridView') && r.request().method() === 'GET');
async function openUnits(page) {
  const loaded = gridLoaded(page);
  await page.goto(`${BASE_URL}/building-units`, { waitUntil: 'commit' });
  const response = await loaded;
  await page.locator('tbody tr').first().waitFor();
  return response.json();
}
const bodyRows = (page) => page.locator('tbody tr.grid-view-row');
const cellsOf = async (row) => (await row.locator('td').allInnerTexts()).map(squash);
/** Types into a text filter and searches (a text filter is searched on Enter). */
const typeFilter = async (box, value) => {
  await box.fill(value);
  await box.press('Enter');
};
const listLabel = (t, header) => fill(t.gridView.filterColumn, { column: header });
const filterBox = (page, t, header) => page.getByLabel(listLabel(t, header), { exact: true });
const rangeBox = (page, t, key, header) => page.getByLabel(fill(t.gridView[key], { column: header }), { exact: true });
const sortButton = (page, header) => page.locator('thead tr.grid-view-headings th button.grid-view-sort', { hasText: header });
const unitRowOf = (page) => page.locator('tbody tr.grid-view-row', { hasText: UNIT_TITLE });
async function applyFilter(page, action) {
  const loaded = gridLoaded(page);
  await action();
  const body = await (await loaded).json();
  await page.waitForTimeout(300);
  return body;
}
async function clearFilters(page, t) {
  const clear = page.getByRole('button', { name: t.gridView.clearFilters, exact: true });
  if (await clear.isEnabled()) await applyFilter(page, () => clear.click());
}
const dialogOf = (page, title) => page.getByRole('dialog').filter({ has: page.getByRole('heading', { name: title }) });
const tabNames = (dialog) => dialog.getByRole('tab').allInnerTexts();
const selectedTab = (dialog) => dialog.getByRole('tab', { selected: true }).innerText();
const openTab = (dialog, t, tab) => dialog.getByRole('tab', { name: t.buildingUnits.formSections[tab], exact: true }).click();
const legends = (dialog) => dialog.locator('[role=tabpanel]:not([hidden]) fieldset > legend').allInnerTexts();
const noHorizontalOverflow = (dialog) => dialog.evaluate((element) => element.scrollWidth <= element.clientWidth + 1);
const elevatorGroup = (dialog) => dialog.locator('#unitElevatorFloors [role=group]').filter({ has: dialog.page().locator('bdi', { hasText: elevator.title }) });
// A floor's label is its title followed by its number in brackets.
const floorBox = (dialog, index) => elevatorGroup(dialog)
  .locator('label', { hasText: new RegExp(`^\\s*${escapeRegExp(elevatorFloors[index].title)}\\s*\\(`, 'u') }).first().locator('input');
async function checkedFloors(dialog) {
  const checked = [];
  for (const [index, floor] of elevatorFloors.entries()) {
    if (await floorBox(dialog, index).count() && await floorBox(dialog, index).isChecked()) checked.push(floor.id);
  }
  return checked.sort();
}
async function download(page, scope, label) {
  const event = page.waitForEvent('download', { timeout: 60000 });
  await scope.getByRole('button', { name: label, exact: true }).click();
  const file = await event;
  return { name: file.suggestedFilename(), text: readFileSync(await file.path(), 'utf8') };
}
const csvLines = (text) => text.replace(/^﻿/u, '').split('\r\n').filter(Boolean);

// ---------- admin, fa / light ----------
async function adminFa() {
  const t = locales.fa;
  const u = t.buildingUnits;
  const uf = u.formSections;
  const { page, shot, close, apiLog } = await openSession({ locale: 'fa-IR', colorScheme: 'light' });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const sent = { add: [], update: [] };
  page.on('request', (request) => {
    if (request.url().includes('/BuildingUnit/Add')) sent.add.push(request);
    if (request.url().includes('/BuildingUnit/Update')) sent.update.push(request);
  });
  try {
    // --- the page and its grid
    const first = await openUnits(page);
    check('page: title and add button', await page.locator('main h1').innerText() === u.title
      && await page.getByRole('button', { name: u.addButton, exact: true }).isVisible());
    const rawHeaders = (await page.locator('thead tr.grid-view-headings th').allInnerTexts()).map(squash).filter(Boolean);
    const headers = rawHeaders.map(withoutSortBadge);
    check('grid: columns building, floor, unit number, type, area, residents, vacant, access level, guest access level',
      same(headers, [u.fields.building, u.fields.buildingFloor, u.fields.title, u.fields.unitType, u.fields.buildingArea, u.fields.residancePersons, u.fields.isEmpty, u.fields.accessLevel, u.fields.visitorAccessLevel]), rawHeaders.join(' | '));
    check('grid: the default sort shows its order on the three columns it uses (building 1, floor 2, unit number 3)', rawHeaders.slice(0, 3).map((text, index) => latinDigits(text).endsWith(String(index + 1))).every(Boolean), rawHeaders.slice(0, 3).join(' | '));
    check('grid: first page of 15 and the total of all units', first.rows.length === 15 && first.totalRows === totalUnits, `${first.rows.length} / ${first.totalRows} (db ${totalUnits})`);
    check('grid: every row carries its building and floor (backend full-info columns)', first.rows.every((row) => row.BuildingTitle && row.FloorTitle && row.BuildingId !== '00000000-0000-0000-0000-000000000000'),
      JSON.stringify([first.rows[0].BuildingTitle, first.rows[0].FloorTitle]));
    const expectedOrder = rows(`SELECT TOP 15 LOWER(CAST(bu.Id AS char(36))) ${unitJoins} ${defaultOrder}`).map(([id]) => id);
    check('grid: default order is building, floor number, unit number', same(first.rows.map((row) => row.Id.toLowerCase()), expectedOrder));
    const firstRow = first.rows[0];
    const cells = await cellsOf(bodyRows(page).first());
    check('grid: first row cells', cells[0] === firstRow.BuildingTitle && cells[1] === firstRow.FloorTitle && cells[2] === firstRow.Title
      && cells[3] === u.unitTypes[firstRow.UnitType] && cells[4] === String(firstRow.BuildingArea) && cells[5] === String(firstRow.ResidancePersons)
      && cells[6] === (firstRow.IsEmpty ? t.persons.detail.yes : t.persons.detail.no), cells.join(' | '));
    check('grid: no profile / layout error alert', await page.locator('main [role=alert]').count() === 0);
    check('grid: layout profile read from the backend', apiLog.some((call) => call.url.includes('UserProfile/GetAll') && call.status === 200));
    check('grid: Excel and CSV buttons', await page.getByRole('button', { name: t.gridView.export.excel, exact: true }).isVisible()
      && await page.getByRole('button', { name: t.gridView.export.csv, exact: true }).isVisible());
    await shot('building-units-grid-fa');

    // --- paging
    const nextPage = page.locator('.grid-view-pagination button').last();
    const second = await applyFilter(page, () => nextPage.click());
    const expectedSecond = rows(`SELECT LOWER(CAST(bu.Id AS char(36))) ${unitJoins} ${defaultOrder} OFFSET 15 ROWS FETCH NEXT 15 ROWS ONLY`).map(([id]) => id);
    check('paging: page 2 holds the next 15 units in the same order', same(second.rows.map((row) => row.Id.toLowerCase()), expectedSecond) && second.currentPage === 2);
    await applyFilter(page, () => page.locator('.grid-view-pagination button').first().click());

    // --- sort: a header cycles ascending → descending → off (GridView); the unit number starts ascending in the default sort
    const sortRequest = async (header) => {
      const loaded = gridLoaded(page);
      await sortButton(page, header).click();
      const response = await loaded;
      await page.waitForTimeout(300);
      return { body: await response.json(), sort: new URL(response.url()).searchParams.get('S') };
    };
    let sorted = await sortRequest(u.fields.title);
    check('sort: unit number descending (its first click in the default sort)', sorted.body.rows[0].Title === scalar('SELECT MAX(Title) FROM core.BuildingUnit') && sorted.sort.startsWith('Title¤2'), `${sorted.body.rows[0].Title} / ${sorted.sort}`);
    sorted = await sortRequest(u.fields.title);
    check('sort: the next click switches the sort off (the backend\'s own order)', sorted.sort === '' && sorted.body.rows.length === 15, `S="${sorted.sort}"`);
    sorted = await sortRequest(u.fields.title);
    check('sort: unit number ascending', sorted.body.rows[0].Title === scalar('SELECT MIN(Title) FROM core.BuildingUnit') && sorted.sort.startsWith('Title¤1'), `${sorted.body.rows[0].Title} / ${sorted.sort}`);
    sorted = await sortRequest(u.fields.buildingFloor);
    const lowestFloor = Number(scalar('SELECT MIN(FloorActualNumber) FROM core.BuildingFloor WHERE Id IN (SELECT BuildingFloorId FROM core.BuildingUnit)'));
    check('sort: floor column sorts by floor number (not by its title)', sorted.sort.startsWith('FloorActualNumber¤1') && sorted.body.rows.every((row) => row.FloorActualNumber === lowestFloor), `${sorted.sort} / first floor number ${sorted.body.rows[0].FloorActualNumber}`);
    sorted = await sortRequest(u.fields.buildingFloor);
    const highestFloor = Number(scalar('SELECT MAX(FloorActualNumber) FROM core.BuildingFloor WHERE Id IN (SELECT BuildingFloorId FROM core.BuildingUnit)'));
    check('sort: floor descending starts on the highest floor number', sorted.body.rows[0].FloorActualNumber === highestFloor, String(sorted.body.rows[0].FloorActualNumber));
    sorted = await sortRequest(u.fields.buildingArea);
    check('sort: area is sortable', sorted.sort.startsWith('BuildingArea¤1') && sorted.body.rows.length === 15, sorted.sort);

    // --- filters
    let filtered = await applyFilter(page, () => typeFilter(filterBox(page, t, u.fields.title), '101'));
    const like101 = Number(scalar(`SELECT COUNT(*) FROM core.BuildingUnit WHERE Title LIKE '%101%'`));
    check('filter: unit number contains 101', filtered.totalRows === like101 && filtered.rows.every((row) => row.Title.includes('101')), `${filtered.totalRows} / db ${like101}`);
    filtered = await applyFilter(page, () => setFilterValues(page, listLabel(t, u.fields.building), [blockAId]));
    const blockAAnd101 = Number(scalar(`SELECT COUNT(*) FROM core.BuildingUnit bu JOIN core.BuildingFloor f ON f.Id = bu.BuildingFloorId WHERE f.BuildingId = '${blockAId}' AND bu.Title LIKE '%101%'`));
    check('filter: a building together with the unit number', filtered.totalRows === blockAAnd101 && filtered.rows.every((row) => row.BuildingTitle === blockA.title), `${filtered.totalRows} / db ${blockAAnd101}`);
    await clearFilters(page, t);
    const thirdFloors = rows('SELECT LOWER(CAST(Id AS char(36))) FROM core.BuildingFloor WHERE FloorActualNumber = 3').flat();
    filtered = await applyFilter(page, () => setFilterValues(page, listLabel(t, u.fields.buildingFloor), thirdFloors));
    const onFloor3 = Number(scalar(`SELECT COUNT(*) FROM core.BuildingUnit bu JOIN core.BuildingFloor f ON f.Id = bu.BuildingFloorId WHERE f.FloorActualNumber = 3`));
    check('filter: the third floors of all buildings together', filtered.totalRows === onFloor3 && filtered.totalRows > 0 && filtered.rows.every((row) => row.FloorActualNumber === 3), `${filtered.totalRows} / db ${onFloor3}`);
    const filteredCells = await cellsOf(bodyRows(page).first());
    check('filter: the floor column still shows the floor title', filteredCells[1] === floor3Title, filteredCells[1]);
    await clearFilters(page, t);
    filtered = await applyFilter(page, () => setFilterValues(page, listLabel(t, u.fields.unitType), ['2']));
    const commercial = Number(scalar('SELECT COUNT(*) FROM core.BuildingUnit WHERE UnitType = 2'));
    check('filter: unit type "commercial"', filtered.totalRows === commercial, `${filtered.totalRows} / db ${commercial}`);
    if (commercial === 0) check('filter: no match shows the empty text', await page.getByText(u.empty, { exact: true }).isVisible());
    await clearFilters(page, t);
    filtered = await applyFilter(page, () => filterBox(page, t, u.fields.isEmpty).selectOption('0'));
    const occupied = Number(scalar('SELECT COUNT(*) FROM core.BuildingUnit WHERE IsEmpty = 0'));
    check('filter: vacant = no', filtered.totalRows === occupied, `${filtered.totalRows} / db ${occupied}`);
    await clearFilters(page, t);
    filtered = await applyFilter(page, () => filterBox(page, t, u.fields.isEmpty).selectOption('1'));
    const vacant = Number(scalar('SELECT COUNT(*) FROM core.BuildingUnit WHERE IsEmpty = 1'));
    check('filter: vacant = yes', filtered.totalRows === vacant, `${filtered.totalRows} / db ${vacant}`);
    await clearFilters(page, t);
    await rangeBox(page, t, 'rangeStart', u.fields.buildingArea).fill('79.5');
    filtered = await applyFilter(page, () => rangeBox(page, t, 'rangeEnd', u.fields.buildingArea).fill('80.5'));
    const inRange = Number(scalar('SELECT COUNT(*) FROM core.BuildingUnit WHERE BuildingArea BETWEEN 79.5 AND 80.5'));
    check('filter: area range', filtered.totalRows === inRange, `${filtered.totalRows} / db ${inRange}`);
    await clearFilters(page, t);

    // --- exports: every row of the current filter, all pages
    await applyFilter(page, () => typeFilter(filterBox(page, t, u.fields.title), '101'));
    const csv = await download(page, page.locator('main'), t.gridView.export.csv);
    const lines = csvLines(csv.text);
    check('CSV: every filtered row over all pages (+ header)', lines.length === like101 + 1, `${lines.length} lines, db ${like101}`);
    check('CSV: header in the UI language and rendered unit type', lines[0].includes(`"${u.fields.building}"`) && lines[0].includes(`"${u.fields.unitType}"`) && lines[1].includes(u.unitTypes[1]), lines[0]);
    check('CSV: UTF-8 BOM and a name after the grid', csv.text.startsWith('﻿') && csv.name.endsWith('.csv'), csv.name);
    const excel = await download(page, page.locator('main'), t.gridView.export.excel);
    check('Excel: every filtered row (+ header)', (excel.text.match(/<Row>/gu) ?? []).length === like101 + 1);
    await clearFilters(page, t);

    // --- view a unit of the grid
    await applyFilter(page, () => typeFilter(filterBox(page, t, u.fields.title), '101'));
    const seededRow = bodyRows(page).first();
    const seeded = await cellsOf(seededRow);
    const detailLoaded = page.waitForResponse((r) => r.url().includes('/BuildingUnit/GetById/'));
    await seededRow.getByRole('button', { name: u.viewTitle, exact: true }).click();
    await detailLoaded;
    let view = dialogOf(page, u.viewTitle);
    await view.locator('dl').first().waitFor();
    await page.waitForTimeout(700);
    const labels = (await view.locator('dt').allInnerTexts()).map(squash);
    check('view: building and floor come first, then the unit fields', same(labels.slice(0, 5), [u.fields.building, u.fields.buildingFloor, u.fields.title, u.fields.unitType, u.fields.buildingArea]), labels.join(' | '));
    const viewText = squash(await view.innerText());
    check('view: shows this unit\'s building, floor and number', [seeded[0], seeded[1], seeded[2]].every((text) => viewText.includes(text)), viewText.slice(0, 120));
    check('view: dialog is 680 wide', near((await view.locator('.dialog-content, > div').first().boundingBox())?.width ?? (await view.boundingBox()).width, 680));
    await shot('building-units-view-fa');
    await page.keyboard.press('Escape');
    await view.waitFor({ state: 'hidden' });
    await clearFilters(page, t);

    // --- add: the dialog and its placement tab
    await page.getByRole('button', { name: u.addButton, exact: true }).click();
    let dialog = dialogOf(page, u.addTitle);
    await waitForOptions(dialog, '#unitBuilding', sortedBuildings.length);
    check('add: five tabs, placement second', same(await tabNames(dialog), [uf.details, uf.placement, uf.access, uf.elevatorFloors, uf.visitors]), (await tabNames(dialog)).join(' | '));
    check('add: opens on the details tab, which has no building or floor', await selectedTab(dialog) === uf.details
      && await dialog.locator('[role=tabpanel]:not([hidden]) #unitBuilding, [role=tabpanel]:not([hidden]) #unitFloor').count() === 0);
    const box = await dialog.boundingBox();
    check('add: dialog is 800 wide', near(box.width, 800), String(box.width));

    // Required fields, saved from another tab: that tab opens and nothing is sent.
    await openTab(dialog, t, 'access');
    await dialog.getByRole('button', { name: u.save, exact: true }).click();
    await page.waitForTimeout(500);
    check('validation: empty unit number, saved from the access tab, opens the details tab', sent.add.length === 0 && await selectedTab(dialog) === uf.details
      && await dialog.locator('#unitTitle').evaluate((input) => !input.validity.valid));
    await dialog.locator('#unitTitle').fill(UNIT_TITLE);
    await dialog.locator('#unitBuildingArea').fill('55.5');
    await openTab(dialog, t, 'access');
    await dialog.getByRole('button', { name: u.save, exact: true }).click();
    await page.waitForTimeout(500);
    check('validation: no building, saved from the access tab, opens the placement tab', sent.add.length === 0 && await selectedTab(dialog) === uf.placement
      && !(await isValid(dialog, '#unitBuilding')));
    const placementLegends = await legends(dialog);
    check('placement tab: its own section, building and floor both required', same(placementLegends, [uf.placement])
      && await isRequired(dialog, '#unitBuilding') && await isRequired(dialog, '#unitFloor'));
    const placementBuildings = await optionTexts(dialog, '#unitBuilding');
    check('placement tab: buildings alphabetically, floors empty until a building is chosen', same(placementBuildings, sortedBuildings.map((building) => building.title))
      && await dialog.locator('#unitFloor').getAttribute('data-option-count') === '0', `${placementBuildings.join(' | ')} / floors ${await dialog.locator('#unitFloor').getAttribute('data-option-count')}`);
    const floorsLoaded = page.waitForResponse((r) => r.url().toLowerCase().includes(`/building/getbyid/${blockAId}`));
    await chooseOption(dialog, '#unitBuilding', { value: blockAId });
    await floorsLoaded;
    await waitForOptions(dialog, '#unitFloor', blockAFloorsByNumber.length);
    const floorTexts = await optionTexts(dialog, '#unitFloor');
    check('placement tab: the building\'s floors listed by floor number', same(floorTexts, blockAFloorsByNumber.map((floor) => floor.title)), floorTexts.join(' | '));
    await openTab(dialog, t, 'elevatorFloors');
    await dialog.getByRole('button', { name: u.save, exact: true }).click();
    await page.waitForTimeout(500);
    check('validation: building but no floor opens the placement tab, nothing sent', sent.add.length === 0 && await selectedTab(dialog) === uf.placement
      && !(await isValid(dialog, '#unitFloor')));
    await chooseOption(dialog, '#unitBuilding', { value: blockAId }); // the same building again keeps the list
    await chooseOption(dialog, '#unitFloor', { label: floor3Title });
    await shot('building-units-add-placement-fa');

    // Details, an access level and two elevator floors.
    await openTab(dialog, t, 'details');
    await chooseOption(dialog, '#unitType', { value: '2' });
    await dialog.locator('#unitResidancePersons').fill('3');
    await dialog.locator('#unitTelephoneNumbers').fill('021-5550101');
    await dialog.locator('#unitPostalCode').fill('1234567890');
    await dialog.locator('#unitDescription').fill('PW unit page');
    await openTab(dialog, t, 'access');
    check('access tab: the access level with its hint, none for a new unit', same(await legends(dialog), [uf.access])
      && await dialog.getByText(u.accessLevelHint, { exact: true }).isVisible()
      && await selectedValue(dialog, '#unitAccessLevel') === '' && await selectedLabel(dialog, '#unitAccessLevel') === t.accessLevels.picker.none,
      `${(await legends(dialog)).join(' | ')} / ${await selectedLabel(dialog, '#unitAccessLevel')}`);
    await chooseOption(dialog, '#unitAccessLevel', { value: accessLevelId });
    await openTab(dialog, t, 'elevatorFloors');
    await floorBox(dialog, 0).waitFor();
    await floorBox(dialog, 0).check();
    await floorBox(dialog, 1).check();
    check('add: no horizontal overflow on the elevator tab', await noHorizontalOverflow(dialog));

    // Cancel and Escape send nothing; the form is empty again afterwards.
    await dialog.getByRole('button', { name: t.common.cancel, exact: true }).click();
    await dialog.waitFor({ state: 'hidden' });
    check('cancel: closes without a request', sent.add.length === 0 && unitRow().length === 0);
    await page.getByRole('button', { name: u.addButton, exact: true }).click();
    dialog = dialogOf(page, u.addTitle);
    await page.waitForTimeout(500);
    check('reopened add dialog is empty (nothing left from the cancelled one)', await dialog.locator('#unitTitle').inputValue() === ''
      && await selectedValue(dialog, '#unitBuilding') === '' && await selectedValue(dialog, '#unitFloor') === '' && await selectedTab(dialog) === uf.details);
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
    check('Escape: closes without a request', sent.add.length === 0);

    // The real add.
    await page.getByRole('button', { name: u.addButton, exact: true }).click();
    dialog = dialogOf(page, u.addTitle);
    await waitForOptions(dialog, '#unitBuilding', sortedBuildings.length);
    await dialog.locator('#unitTitle').fill(UNIT_TITLE);
    await chooseOption(dialog, '#unitType', { value: '2' });
    await dialog.locator('#unitBuildingArea').fill('55.5');
    await dialog.locator('#unitResidancePersons').fill('3');
    await dialog.locator('#unitTelephoneNumbers').fill('021-5550101');
    await dialog.locator('#unitPostalCode').fill('1234567890');
    await dialog.locator('#unitDescription').fill('PW unit page');
    await openTab(dialog, t, 'placement');
    const floorsLoaded2 = page.waitForResponse((r) => r.url().toLowerCase().includes(`/building/getbyid/${blockAId}`));
    await chooseOption(dialog, '#unitBuilding', { value: blockAId });
    await floorsLoaded2;
    await waitForOptions(dialog, '#unitFloor', blockAFloorsByNumber.length);
    await chooseOption(dialog, '#unitFloor', { label: floor3Title });
    await openTab(dialog, t, 'access');
    await chooseOption(dialog, '#unitAccessLevel', { value: accessLevelId });
    await openTab(dialog, t, 'elevatorFloors');
    await floorBox(dialog, 0).waitFor();
    await floorBox(dialog, 0).check();
    await floorBox(dialog, 1).check();
    const addRequest = page.waitForRequest((r) => r.url().includes('/BuildingUnit/Add'));
    const reloaded = gridLoaded(page);
    await dialog.getByRole('button', { name: u.save, exact: true }).click();
    const addBody = (await addRequest).postDataJSON();
    await dialog.waitFor({ state: 'hidden' });
    await reloaded;
    check('add: payload carries the chosen floor, the details, the access level and the elevator floors', addBody.buildingFloorId?.toLowerCase() === floor3Id && addBody.title === Number(UNIT_TITLE)
      && addBody.unitType === 2 && addBody.buildingArea === 55.5 && addBody.residancePersons === 3
      && addBody.accessLevelId?.toLowerCase() === accessLevelId
      && same(addBody.buildingUnitElevatorFloors.map((row) => row.elevatorFloorId.toLowerCase()).sort(), idsOf(0, 1)), JSON.stringify(addBody));
    check('add: DB row on floor 3 of block A with the typed details', same(unitRow()[0], [floor3Id, '2', '55.5', '3', '0', '021-5550101', '1234567890', 'PW unit page']), JSON.stringify(unitRow()));
    check('add: DB has the access level and the two elevator floors', unitLevel() === accessLevelId && same(unitFloors(), idsOf(0, 1)));
    await page.waitForTimeout(500);
    check('add: the grid reloaded, its footer counts the new unit', Number(scalar('SELECT COUNT(*) FROM core.BuildingUnit')) === totalUnits + 1
      && latinDigits(await page.locator('.grid-view-row-range').innerText()).includes(String(totalUnits + 1)), latinDigits(await page.locator('.grid-view-row-range').innerText()));
    await applyFilter(page, () => typeFilter(filterBox(page, t, u.fields.title), UNIT_TITLE));
    const newRow = unitRowOf(page);
    await newRow.waitFor();
    const newCells = await cellsOf(newRow);
    check('add: the new unit in the grid with its building, floor, type, area, residents and vacancy', newCells[0] === blockA.title && newCells[1] === floor3Title && newCells[2] === UNIT_TITLE
      && newCells[3] === u.unitTypes[2] && newCells[4] === '55.5' && newCells[5] === '3' && newCells[6] === t.persons.detail.no, newCells.join(' | '));
    await shot('building-units-after-add-fa');

    // --- view of the new unit: the elevator floors come from GetById
    const newDetail = page.waitForResponse((r) => r.url().includes('/BuildingUnit/GetById/'));
    await newRow.getByRole('button', { name: u.viewTitle, exact: true }).click();
    await newDetail;
    view = dialogOf(page, u.viewTitle);
    await view.getByText(elevatorFloors[1].title, { exact: true }).waitFor({ timeout: 10000 }).catch(() => {});
    const newView = squash(await view.innerText());
    check('view: the new unit\'s details, access level and elevator floors', [blockA.title, floor3Title, UNIT_TITLE, u.unitTypes[2], '55.5', '021-5550101', '1234567890', 'PW unit page', LEVEL_TITLE,
      elevatorFloors[0].title, elevatorFloors[1].title].every((text) => newView.includes(text)), newView);
    await page.keyboard.press('Escape');
    await view.waitFor({ state: 'hidden' });

    // --- edit: placement shown read-only, the access level and the elevator floors come back from GetById
    const editLoaded = page.waitForResponse((r) => r.url().includes('/BuildingUnit/GetById/'));
    await newRow.getByRole('button', { name: u.editTitle, exact: true }).click();
    await editLoaded;
    dialog = dialogOf(page, `${u.editTitle} - ${UNIT_TITLE}`);
    await dialog.waitFor();
    check('edit: heading carries the unit number', await dialog.getByRole('heading').first().innerText() === `${u.editTitle} - ${UNIT_TITLE}`);
    check('edit: five tabs too', same(await tabNames(dialog), [uf.details, uf.placement, uf.access, uf.elevatorFloors, uf.visitors]));
    await page.waitForTimeout(600);
    check('edit: saved details filled in', await dialog.locator('#unitTitle').inputValue() === UNIT_TITLE && await dialog.locator('#unitType').getAttribute('data-value') === '2'
      && await dialog.locator('#unitBuildingArea').inputValue() === '55.5' && await dialog.locator('#unitResidancePersons').inputValue() === '3'
      && await dialog.locator('#unitTelephoneNumbers').inputValue() === '021-5550101');
    await openTab(dialog, t, 'placement');
    check('edit: placement is the unit\'s building and floor, read-only, with the reason', await dialog.locator('#unitBuilding').inputValue() === blockA.title
      && await dialog.locator('#unitFloor').inputValue() === floor3Title && await dialog.locator('#unitBuilding').isDisabled() && await dialog.locator('#unitFloor').isDisabled()
      && await dialog.getByText(u.placementLocked, { exact: true }).isVisible());
    await shot('building-units-edit-placement-fa');
    await openTab(dialog, t, 'access');
    check('edit: the saved access level comes chosen', (await selectedValue(dialog, '#unitAccessLevel')).toLowerCase() === accessLevelId
      && await selectedLabel(dialog, '#unitAccessLevel') === LEVEL_TITLE, await selectedLabel(dialog, '#unitAccessLevel'));
    await openTab(dialog, t, 'elevatorFloors');
    await floorBox(dialog, 0).waitFor();
    check('edit: the saved elevator floors come checked', same(await checkedFloors(dialog), idsOf(0, 1)), (await checkedFloors(dialog)).join(','));
    await floorBox(dialog, 0).uncheck();
    await floorBox(dialog, 2).check();
    await openTab(dialog, t, 'details');
    await dialog.locator('#unitResidancePersons').fill('4');
    await dialog.locator('#unitBuildingArea').fill('60');
    await dialog.locator('#unitDescription').fill('PW unit page edited');
    await dialog.getByLabel(u.fields.isEmpty, { exact: true }).check();
    const updateRequest = page.waitForRequest((r) => r.url().includes('/BuildingUnit/Update'));
    await dialog.getByRole('button', { name: u.save, exact: true }).click();
    const updateBody = (await updateRequest).postDataJSON();
    await dialog.waitFor({ state: 'hidden' });
    check('edit: payload keeps the floor and sends the changed elevator floors', updateBody.buildingFloorId?.toLowerCase() === floor3Id
      && same(updateBody.buildingUnitElevatorFloors.map((row) => row.elevatorFloorId.toLowerCase()).sort(), idsOf(1, 2)), JSON.stringify(updateBody));
    check('edit: DB row changed, still on floor 3', same(unitRow()[0], [floor3Id, '2', '60', '4', '1', '021-5550101', '1234567890', 'PW unit page edited']), JSON.stringify(unitRow()));
    check('edit: DB — elevator floors 2 and 3, access level kept', same(unitFloors(), idsOf(1, 2)) && unitLevel() === accessLevelId);
    await page.waitForTimeout(600);
    const editedCells = await cellsOf(unitRowOf(page));
    check('edit: the grid shows the new area, residents and vacancy', editedCells[4] === '60' && editedCells[5] === '4' && editedCells[6] === t.persons.detail.yes, editedCells.join(' | '));

    // Edit only a detail field: the elevator floors and the access level stay as they are.
    const detailsOnly = page.waitForResponse((r) => r.url().includes('/BuildingUnit/GetById/'));
    await unitRowOf(page).getByRole('button', { name: u.editTitle, exact: true }).click();
    await detailsOnly;
    dialog = dialogOf(page, `${u.editTitle} - ${UNIT_TITLE}`);
    await dialog.locator('#unitDescription').fill('PW details only');
    await dialog.getByRole('button', { name: u.save, exact: true }).click();
    await dialog.waitFor({ state: 'hidden' });
    check('edit details only: elevator floors and access level unchanged', same(unitFloors(), idsOf(1, 2)) && unitLevel() === accessLevelId);
    await page.waitForTimeout(500);

    // While the unit loads, its fields are read-only and Save waits.
    await page.route('**/BuildingUnit/GetById/**', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 1500));
      await route.continue();
    });
    await unitRowOf(page).getByRole('button', { name: u.editTitle, exact: true }).click();
    dialog = dialogOf(page, `${u.editTitle} - ${UNIT_TITLE}`);
    await dialog.locator('#unitTitle').waitFor();
    check('loading: fields disabled until the unit is loaded', await dialog.locator('#unitTitle').isDisabled());
    await dialog.locator('#unitBuildingArea').fill('61'); // waits until enabled
    check('loading: enabled after the load, the typed value is kept', await dialog.locator('#unitBuildingArea').inputValue() === '61');
    await page.unroute('**/BuildingUnit/GetById/**');
    await dialog.getByRole('button', { name: t.common.cancel, exact: true }).click();
    await dialog.waitFor({ state: 'hidden' });
    check('loading: cancelled, DB area unchanged', unitRow()[0][2] === '60');

    // The unit cannot be loaded: message, and Save sends nothing (it would clear the elevator floors). The view dialog says so too.
    await page.route('**/BuildingUnit/GetById/**', (route) => route.abort());
    const updatesBefore = sent.update.length;
    await unitRowOf(page).getByRole('button', { name: u.editTitle, exact: true }).click();
    dialog = dialogOf(page, `${u.editTitle} - ${UNIT_TITLE}`);
    await dialog.getByText(u.errors['network-error'], { exact: true }).waitFor({ timeout: 10000 }).catch(() => {});
    check('load failure: message shown', await dialog.getByText(u.errors['network-error'], { exact: true }).isVisible());
    await dialog.getByRole('button', { name: u.save, exact: true }).click({ force: true }).catch(() => {});
    await page.waitForTimeout(700);
    check('load failure: Save sends no update, elevator floors and access level intact', sent.update.length === updatesBefore && unitFloors().length === 2
      && unitLevel() === accessLevelId);
    await dialog.getByRole('button', { name: t.common.cancel, exact: true }).click();
    await dialog.waitFor({ state: 'hidden' });
    await unitRowOf(page).getByRole('button', { name: u.viewTitle, exact: true }).click();
    view = dialogOf(page, u.viewTitle);
    await view.getByText(u.errors['network-error'], { exact: true }).waitFor({ timeout: 10000 }).catch(() => {});
    check('view load failure: message shown, the grid\'s details still listed', await view.getByText(u.errors['network-error'], { exact: true }).isVisible() && (await view.innerText()).includes(UNIT_TITLE));
    await page.unroute('**/BuildingUnit/GetById/**');
    await page.keyboard.press('Escape');
    await view.waitFor({ state: 'hidden' });

    // --- delete: cancel keeps it; a unit that owns a space cannot be deleted (translated message); then it goes
    const ownerSpace = {
      id: crypto.randomUUID(), buildingId: blockAId, buildingFloorId: floor3Id, ownerBuildingUnitId: unitId(), spaceType: 1, spaceNature: 1, spaceNumber: SPACE_NUMBER,
      title: 'PW Unit Page Space', area: null, capacity: null, isChargeable: false, isReservable: false, isMembershipEnabled: false, accessLevelId: null,
      buildingSpaceElevatorFloors: [], isActive: true, description: null, settingsInJson: null,
    };
    await api('/api/core/BuildingSpace/Add', token, ownerSpace);
    const confirm = page.getByRole('dialog').filter({ has: page.getByRole('heading', { name: t.common.confirmTitle, exact: true }) });
    await unitRowOf(page).getByRole('button', { name: t.common.delete, exact: true }).click();
    await confirm.waitFor();
    check('delete: confirm message names the unit', (await confirm.innerText()).includes(fill(u.deleteConfirm, { title: UNIT_TITLE })), squash(await confirm.innerText()));
    await confirm.getByRole('button', { name: t.common.cancel, exact: true }).click();
    await confirm.waitFor({ state: 'hidden' });
    check('delete: cancel keeps the unit', unitRow().length === 1);
    await unitRowOf(page).getByRole('button', { name: t.common.delete, exact: true }).click();
    await confirm.waitFor();
    await confirm.getByRole('button', { name: t.common.delete, exact: true }).click();
    await confirm.getByText(u.errors['in-use'], { exact: true }).waitFor({ timeout: 10000 }).catch(() => {});
    check('delete: a unit that owns a space is refused with the translated message, dialog stays open', await confirm.getByText(u.errors['in-use'], { exact: true }).isVisible()
      && unitRow().length === 1);
    await shot('building-units-delete-in-use-fa');
    await confirm.getByRole('button', { name: t.common.cancel, exact: true }).click();
    await confirm.waitFor({ state: 'hidden' });
    // The backend gives a saved space its own id, so it is found by its number (the sent id is not kept).
    await cleanupSpaces();
    await unitRowOf(page).getByRole('button', { name: t.common.delete, exact: true }).click();
    await confirm.waitFor();
    check('delete: the earlier error is gone when the dialog opens again', !(await confirm.innerText()).includes(u.errors['in-use']));
    const afterDelete = gridLoaded(page);
    await confirm.getByRole('button', { name: t.common.delete, exact: true }).click();
    await confirm.waitFor({ state: 'hidden' });
    await afterDelete;
    check('delete: the unit is gone from the database and the grid', unitRow().length === 0);
    await page.waitForTimeout(400);
    check('delete: no row left for it', await unitRowOf(page).count() === 0);
    await clearFilters(page, t);

    // --- the unit dialog of the floor page is unchanged: no placement tab
    const floorLoaded = page.waitForResponse((r) => r.url().toLowerCase().includes(`/buildingfloor/getbyid/${floor3Id}`));
    await page.goto(`${BASE_URL}/floors/${floor3Id}`, { waitUntil: 'commit' });
    await floorLoaded;
    await page.getByRole('button', { name: u.addButton, exact: true }).click();
    const floorDialog = dialogOf(page, u.addTitle);
    await floorDialog.locator('#unitTitle').waitFor();
    check('floor page: the add-unit dialog has no placement tab (the floor is known)', same(await tabNames(floorDialog), [uf.details, uf.access, uf.elevatorFloors, uf.visitors]) && await floorDialog.locator('#unitBuilding').count() === 0);
    await page.keyboard.press('Escape');

    const failedCalls = apiLog.filter((call) => call.status >= 400 && !call.url.includes('/BuildingUnit/Delete/'));
    check('no failing backend calls (except the refused delete)', failedCalls.length === 0, failedCalls.map((call) => `${call.status} ${call.url}`).join(' | '));
    check('no page errors', errors.length === 0, errors.join(' | '));
  } finally {
    await close();
  }
}

// ---------- en / dark and ar / light: texts and layout ----------
async function otherLanguage(language, colorScheme, locale) {
  const t = locales[language];
  const u = t.buildingUnits;
  const uf = u.formSections;
  const tag = `${language}/${colorScheme}`;
  const { page, shot, close } = await openSession({ locale, colorScheme });
  try {
    await page.addInitScript((lng) => localStorage.setItem('guardian.language', lng), language);
    await openUnits(page);
    await page.waitForTimeout(500);
    const headers = (await page.locator('thead tr.grid-view-headings th').allInnerTexts()).map(withoutSortBadge).filter(Boolean);
    check(`${tag}: title, add button and column headers`, await page.locator('main h1').innerText() === u.title
      && await page.getByRole('button', { name: u.addButton, exact: true }).isVisible()
      && same(headers, [u.fields.building, u.fields.buildingFloor, u.fields.title, u.fields.unitType, u.fields.buildingArea, u.fields.residancePersons, u.fields.isEmpty, u.fields.accessLevel, u.fields.visitorAccessLevel]), headers.join(' | '));
    const cells = await cellsOf(bodyRows(page).first());
    check(`${tag}: unit type and vacancy are translated`, cells[3] === u.unitTypes[1] && (cells[6] === t.persons.detail.yes || cells[6] === t.persons.detail.no), cells.join(' | '));
    check(`${tag}: no horizontal overflow of the page`, await page.evaluate(() => {
      const main = document.querySelector('main');
      return main.scrollWidth - main.clientWidth <= 1;
    }));
    await shot(`building-units-grid-${language}-${colorScheme}`);

    await page.getByRole('button', { name: u.addButton, exact: true }).click();
    let dialog = dialogOf(page, u.addTitle);
    await waitForOptions(dialog, '#unitBuilding', sortedBuildings.length);
    check(`${tag}: add dialog tabs`, same(await tabNames(dialog), [uf.details, uf.placement, uf.access, uf.elevatorFloors, uf.visitors]), (await tabNames(dialog)).join(' | '));
    await openTab(dialog, t, 'placement');
    check(`${tag}: placement section and field labels`, same(await legends(dialog), [uf.placement])
      && await dialog.getByText(u.fields.building, { exact: false }).first().isVisible() && await dialog.getByText(u.fields.buildingFloor, { exact: false }).first().isVisible());
    check(`${tag}: no horizontal overflow of the dialog`, await noHorizontalOverflow(dialog));
    await shot(`building-units-add-placement-${language}-${colorScheme}`);
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });

    // Edit a seeded unit without saving: the placement is read-only and explained.
    const detailLoaded = page.waitForResponse((r) => r.url().includes('/BuildingUnit/GetById/'));
    await bodyRows(page).first().getByRole('button', { name: u.editTitle, exact: true }).click();
    await detailLoaded;
    dialog = page.getByRole('dialog').filter({ has: page.getByRole('heading', { name: new RegExp(`^${escapeRegExp(u.editTitle)} - `, 'u') }) });
    await dialog.waitFor();
    await page.waitForTimeout(600);
    await openTab(dialog, t, 'placement');
    check(`${tag}: edit — placement read-only with its explanation`, await dialog.locator('#unitBuilding').isDisabled() && await dialog.locator('#unitFloor').isDisabled()
      && await dialog.getByText(u.placementLocked, { exact: true }).isVisible() && (await dialog.locator('#unitBuilding').inputValue()) === cells[0] && (await dialog.locator('#unitFloor').inputValue()) === cells[1],
      `${await dialog.locator('#unitBuilding').inputValue()} / ${await dialog.locator('#unitFloor').inputValue()}`);
    await shot(`building-units-edit-placement-${language}-${colorScheme}`);
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });

    if (language === 'ar') {
      // Narrow screens: the grid scrolls inside its card (nothing of it sticks out of the page) and the dialog fits. The side menu
      // keeps half of a narrow screen, so the add button of the header row (title + button, the same markup on every list page,
      // e.g. the spaces page) can reach past the page edge — that row is left out of the measurement and its overflow reported.
      for (const width of [480, 360]) {
        await page.setViewportSize({ width, height: 900 });
        await page.waitForTimeout(300);
        const overflow = await page.evaluate(() => {
          const main = document.querySelector('main');
          const mainRect = main.getBoundingClientRect();
          const rtl = getComputedStyle(document.documentElement).direction === 'rtl';
          const header = main.querySelector('h1')?.parentElement;
          const outside = [];
          for (const element of main.querySelectorAll('*')) {
            if (header?.contains(element)) continue;
            const rect = element.getBoundingClientRect();
            if (rect.width === 0 || rect.height === 0) continue;
            if ((rtl ? mainRect.left - rect.left : rect.right - mainRect.right) <= 1) continue;
            let scrolls = false;
            for (let parent = element.parentElement; parent && parent !== main; parent = parent.parentElement) {
              if (['auto', 'scroll', 'hidden'].includes(getComputedStyle(parent).overflowX)) { scrolls = true; break; }
            }
            if (!scrolls) outside.push(`${element.tagName.toLowerCase()}.${String(element.className).slice(0, 40)}`);
          }
          return { outside, page: main.scrollWidth - main.clientWidth };
        });
        check(`${tag}: narrow screen (${width} px): the grid and the toolbar stay inside the page (the header row's add button may reach past it, as on the spaces page)`,
          overflow.outside.length === 0, `outside: ${overflow.outside.join(', ') || 'none'}; page overflow ${overflow.page}px`);
      }
      await page.getByRole('button', { name: u.addButton, exact: true }).click();
      dialog = dialogOf(page, u.addTitle);
      await page.waitForTimeout(700);
      const narrow = await dialog.boundingBox();
      check(`${tag}: narrow screen (360 px): the add dialog fits the screen`, narrow.width <= 360 && narrow.x >= -1, `${narrow.width} wide at x=${narrow.x}`);
      await shot('building-units-add-dialog-narrow');
      await page.keyboard.press('Escape');
    }
  } finally {
    await close();
  }
}

// ---------- permissions ----------
async function permissions() {
  const t = locales.fa;
  const u = t.buildingUnits;
  if (!TEST_PASSWORD) { console.log('SKIP  permission users (GUARDIAN_UI_TEST_PASSWORD not set)'); return; }
  for (const [user, canEdit] of [['pw_check_view_4', false], ['pw_check_edit_4', true]]) {
    const { page, shot, close } = await openSession({ locale: 'fa-IR', user, password: TEST_PASSWORD });
    try {
      await openUnits(page);
      const names = await bodyRows(page).first().getByRole('button').evaluateAll((buttons) => buttons.map((button) => button.getAttribute('aria-label')));
      check(`${user}: the grid loads with the row buttons ${canEdit ? 'view / edit / delete' : 'view only'}`, same(names, canEdit ? [u.viewTitle, u.editTitle, t.common.delete] : [u.viewTitle]), names.join(' | '));
      const addButtons = await page.getByRole('button', { name: u.addButton, exact: true }).count();
      check(`${user}: add button ${canEdit ? 'shown' : 'hidden'}`, addButtons === (canEdit ? 1 : 0));
      if (canEdit) {
        await page.getByRole('button', { name: u.addButton, exact: true }).click();
        const dialog = dialogOf(page, u.addTitle);
        await waitForOptions(dialog, '#unitBuilding', sortedBuildings.length, 10000).catch(() => {});
        check(`${user}: the add dialog lists the buildings`, await dialog.locator('#unitBuilding').getAttribute('data-option-count') === String(sortedBuildings.length));
        await page.keyboard.press('Escape');
      } else {
        const view = bodyRows(page).first().getByRole('button', { name: u.viewTitle, exact: true });
        await view.click();
        check(`${user}: the view dialog opens`, await dialogOf(page, u.viewTitle).isVisible());
        await shot('building-units-view-only');
      }
    } finally {
      await close();
    }
  }
  const { page, shot, close } = await openSession({ locale: 'fa-IR', user: 'pw_check_none', password: TEST_PASSWORD });
  try {
    await page.goto(`${BASE_URL}/building-units`, { waitUntil: 'commit' });
    await page.getByRole('heading', { name: t.noAccess.title, exact: true }).waitFor({ timeout: 15000 }).catch(() => {});
    check('pw_check_none: "no access" card instead of the grid', await page.getByRole('heading', { name: t.noAccess.title, exact: true }).isVisible()
      && await page.locator('table').count() === 0);
    await shot('building-units-no-access');
  } finally {
    await close();
  }
}

try {
  await adminFa();
  await otherLanguage('en', 'dark', 'en-US');
  await otherLanguage('ar', 'light', 'ar-SA');
  await permissions();
} finally {
  await cleanup();
  check('test data deleted again', unitRow().length === 0 && Number(scalar(`SELECT COUNT(*) FROM core.BuildingSpace WHERE SpaceNumber = '${SPACE_NUMBER}'`)) === 0
    && Number(scalar('SELECT COUNT(*) FROM core.BuildingUnit')) === totalUnits);
}
const failed = results.filter((result) => !result.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
