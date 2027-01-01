// Live check of a unit's elevator floors (and its access level) on add / view / edit.
// Test data (left in the dev DB): floor "PW EF Floor" in the building that has an elevator, unit 9101 on it (units of that
// floor from earlier runs are deleted first) and the unit's access level "PW EF Level" (no doors).
// Needs: dev server, backend, GUARDIAN_UI_USER/PASSWORD (admin), GUARDIAN_UI_TEST_PASSWORD (pw_check_edit_4 / pw_check_view_4:
// buildings menu without the elevator menu).
// node tools/ui-check/unit-elevator-floors.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { BASE_URL, openSession } from './session.mjs';
import { chooseOption, selectedLabel, selectedValue } from './searchable-select.mjs';

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
const API = process.env.GUARDIAN_API_URL ?? 'https://localhost:44318';
const locales = Object.fromEntries(['fa', 'en', 'ar'].map((language) => [language,
  JSON.parse(readFileSync(new URL(`../../src/i18n/locales/${language}.json`, import.meta.url), 'utf8'))]));
const FLOOR_TITLE = 'PW EF Floor';
const UNIT_TITLE = '9101';
const LEVEL_TITLE = 'PW EF Level';
const results = [];

function check(name, ok, detail = '') {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`);
}

function sql(query) {
  return execFileSync('sqlcmd', ['-S', '.', '-U', 'sa', '-P', 'master', '-d', 'Guardian', '-C', '-h', '-1', '-W', '-f', '65001',
    '-Q', `SET NOCOUNT ON; ${query}`], { encoding: 'utf8' }).trim();
}
const rows = (query) => sql(query).split(/\r?\n/).filter(Boolean).map((line) => line.split('|'));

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

// ---------- setup ----------
const { token } = await api('/api/core/Auth/Token', null, { userId: process.env.GUARDIAN_UI_USER, secret: process.env.GUARDIAN_UI_PASSWORD });
// Titles come from the API: sqlcmd prints the Persian elevator titles of this DB as '?'.
const elevatorId = sql('SELECT TOP 1 LOWER(CAST(Id AS char(36))) FROM core.Elevator ORDER BY InsertedAt');
const allElevators = await api('/api/core/Elevator/SearchFullInfo', token, { includeElevatorFloors: true });
const elevatorCount = allElevators.length;
const firstElevator = allElevators.find((elevator) => elevator.id.toLowerCase() === elevatorId);
const { title: elevatorTitle, buildingId: buildingA, buildingTitle: buildingATitle } = firstElevator;
const elevatorFloors = [...firstElevator.elevatorFloors].sort((a, b) => a.actualFloorNumber - b.actualFloorNumber)
  .map((floor) => ({ id: floor.id.toLowerCase(), title: floor.title, number: floor.actualFloorNumber }));
const [[buildingB]] = rows(`SELECT TOP 1 CAST(b.Id AS char(36)) FROM core.Building b WHERE b.Id <> '${buildingA}'
  AND EXISTS (SELECT 1 FROM core.BuildingFloor f WHERE f.BuildingId = b.Id)`);
const [[floorB]] = rows(`SELECT TOP 1 CAST(Id AS char(36)) FROM core.BuildingFloor WHERE BuildingId = '${buildingB}'`);
// A bare access level (no doors), so saving the unit needs no board.
sql(`IF NOT EXISTS (SELECT 1 FROM core.GuardianControllerAccessLevel WHERE Title = '${LEVEL_TITLE}')
  INSERT core.GuardianControllerAccessLevel (Id, AccessLevelNumber, Title, IsActive)
  SELECT NEWID(), ISNULL(MAX(AccessLevelNumber), 0) + 1, '${LEVEL_TITLE}', 1 FROM core.GuardianControllerAccessLevel`);
const accessLevelId = sql(`SELECT LOWER(CAST(Id AS char(36))) FROM core.GuardianControllerAccessLevel WHERE Title = '${LEVEL_TITLE}'`);
let floorA = sql(`SELECT CAST(Id AS char(36)) FROM core.BuildingFloor WHERE BuildingId = '${buildingA}' AND Title = '${FLOOR_TITLE}'`);
if (!floorA) {
  await api('/api/core/BuildingFloor/Add', token, { id: crypto.randomUUID(), buildingId: buildingA, title: FLOOR_TITLE, floorActualNumber: 2, floorHardwareNumber: 2 });
  floorA = sql(`SELECT CAST(Id AS char(36)) FROM core.BuildingFloor WHERE BuildingId = '${buildingA}' AND Title = '${FLOOR_TITLE}'`);
}
for (const [unitId] of rows(`SELECT CAST(Id AS char(36)) FROM core.BuildingUnit WHERE BuildingFloorId = '${floorA}'`)) {
  await api(`/api/core/BuildingUnit/Delete/${unitId}`, token, {});
}
console.log(`elevators ${elevatorCount}, first in building A with floors ${elevatorFloors.map((floor) => floor.number).join(',')}, floor A ${floorA}, floor B ${floorB}`);

const unitMaps = () => {
  const unitId = sql(`SELECT CAST(Id AS char(36)) FROM core.BuildingUnit WHERE BuildingFloorId = '${floorA}' AND Title = '${UNIT_TITLE}'`);
  return {
    unitId,
    floors: unitId ? sql(`SELECT LOWER(CAST(ElevatorFloorId AS char(36))) FROM core.BuildingUnitElevatorFloor WHERE BuildingUnitId = '${unitId}'`)
      .split(/\r?\n/).filter(Boolean).sort() : [],
    accessLevelId: unitId ? sql(`SELECT LOWER(CAST(AccessLevelId AS char(36))) FROM core.BuildingUnit WHERE Id = '${unitId}'`) : '',
  };
};
// by position in the floor order of the elevator (the first, second, third floor of its list), whatever their numbers are
const idsOf = (...positions) => positions.map((position) => elevatorFloors[position - 1].id).sort();
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

async function openFloor(page, floorId) {
  const loaded = page.waitForResponse((r) => r.url().includes(`/BuildingFloor/GetById/${floorId}`));
  await page.goto(`${BASE_URL}/floors/${floorId}`, { waitUntil: 'commit' });
  await loaded;
}
const unitRow = (page) => page.locator('tr', { hasText: UNIT_TITLE });
// Floors of the first elevator, inside its own group (another elevator may have floors with similar titles).
const elevatorGroup = (dialog) => dialog.locator('#unitElevatorFloors [role=group]')
  .filter({ has: dialog.page().locator('bdi', { hasText: elevatorTitle }) });
const groupHeadings = (dialog) => dialog.locator('#unitElevatorFloors [role=group] > div:first-child');
const floorBox = (dialog, floor) => elevatorGroup(dialog).locator(':scope > ul label', { hasText: floor.title }).locator('input[type=checkbox]');
async function openTab(dialog, t, tab) {
  await dialog.getByRole('tab', { name: t.buildingUnits.formSections[tab] }).click();
}

async function checkedFloors(dialog) {
  const checked = [];
  for (const floor of elevatorFloors) {
    const box = floorBox(dialog, floor);
    if (await box.count() && await box.isChecked()) checked.push(floor.id);
  }
  return checked.sort();
}

// ---------- admin, fa ----------
{
  const t = locales.fa;
  const { page, shot, close } = await openSession();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await openFloor(page, floorA);

  // Add: details, an access level, elevator floors 1 and 3.
  await page.getByRole('button', { name: t.buildingUnits.addButton }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel(t.buildingUnits.fields.title).fill(UNIT_TITLE);
  await dialog.getByLabel(t.buildingUnits.fields.buildingArea).fill('80');
  await openTab(dialog, t, 'elevatorFloors');
  await dialog.locator('#unitElevatorFloors label').first().waitFor();
  const legends = (await groupHeadings(dialog).allInnerTexts()).map((text) => text.replace(/\s+/g, ' ').trim());
  check('add: every elevator listed, not only those of the unit\'s building', legends.length === elevatorCount, legends.join(' | '));
  check('add: group titled with the elevator and its building', legends.includes(`${elevatorTitle} ${buildingATitle}`), legends.join(' | '));
  const groupLabel = await elevatorGroup(dialog).evaluate((group) => document.getElementById(group.getAttribute('aria-labelledby'))?.innerText ?? '');
  check('add: each elevator group is named by its heading', groupLabel.includes(elevatorTitle), groupLabel);
  // The section title must not overlap the first elevator heading (the old nested-fieldset layout did).
  const gap = await dialog.evaluate(() => {
    const legend = document.querySelector('#unitElevatorFloors > legend').getBoundingClientRect();
    const heading = document.querySelector('#unitElevatorFloors [role=group] > div:first-child').getBoundingClientRect();
    return heading.top - legend.bottom;
  });
  check('add: space between the section title and the first elevator', gap >= 6, `${gap.toFixed(1)}px`);
  const labels = await elevatorGroup(dialog).locator(':scope > ul label').allInnerTexts();
  check('add: floors of the building elevator in floor order', same(labels.map((text) => text.replace(/\s*\([\s\S]*$/, '').trim()),
    elevatorFloors.map((floor) => floor.title)), labels.join(' | '));
  check('add: nothing checked for a new unit', (await checkedFloors(dialog)).length === 0);
  await floorBox(dialog, elevatorFloors[0]).check();
  await floorBox(dialog, elevatorFloors[2]).check();
  await shot('unit-ef-add-fa');
  await openTab(dialog, t, 'access');
  await chooseOption(dialog, '#unitAccessLevel', { value: accessLevelId });

  // Arrow keys move between the four tabs (RTL: ArrowLeft = next).
  await dialog.getByRole('tab', { name: t.buildingUnits.formSections.details }).focus();
  await page.keyboard.press('ArrowLeft');
  const second = await dialog.getByRole('tab', { selected: true }).innerText();
  await page.keyboard.press('ArrowLeft');
  const third = await dialog.getByRole('tab', { selected: true }).innerText();
  await page.keyboard.press('ArrowLeft');
  const fourth = await dialog.getByRole('tab', { selected: true }).innerText();
  await page.keyboard.press('ArrowLeft');
  const wrapped = await dialog.getByRole('tab', { selected: true }).innerText();
  check('tabs: arrow keys go through all four tabs and wrap', second === t.buildingUnits.formSections.access
    && third === t.buildingUnits.formSections.elevatorFloors && fourth === t.buildingUnits.formSections.visitors && wrapped === t.buildingUnits.formSections.details, `${second} / ${third} / ${fourth} / ${wrapped}`);

  const addRequest = page.waitForRequest((r) => r.url().includes('/BuildingUnit/Add'));
  await dialog.getByRole('button', { name: t.buildingUnits.save }).click();
  const addBody = (await addRequest).postDataJSON();
  check('add: payload carries the elevator floors', same(addBody.buildingUnitElevatorFloors.map((row) => row.elevatorFloorId).sort(), idsOf(1, 3)),
    JSON.stringify(addBody.buildingUnitElevatorFloors));
  await dialog.waitFor({ state: 'hidden' });
  await unitRow(page).waitFor();
  let maps = unitMaps();
  check('add: DB has elevator floors 1 and 3', same(maps.floors, idsOf(1, 3)), maps.floors.join(','));
  check('add: DB has the access level', maps.accessLevelId === accessLevelId, maps.accessLevelId);

  // View: loads the unit and lists its access level and elevator floors.
  const viewLoad = page.waitForResponse((r) => r.url().includes('/BuildingUnit/GetById/'));
  await unitRow(page).getByRole('button').nth(0).click();
  await viewLoad;
  const view = page.getByRole('dialog');
  await view.getByText(elevatorFloors[2].title, { exact: true }).waitFor();
  const viewText = await view.innerText();
  check('view: shows the elevator floors with their elevator', viewText.includes(`${elevatorTitle}:`)
    && viewText.includes(elevatorFloors[0].title) && !viewText.includes(elevatorFloors[1].title), viewText.replace(/\s+/g, ' '));
  check('view: shows the access level', viewText.includes(LEVEL_TITLE));
  await shot('unit-ef-view-fa');
  await page.keyboard.press('Escape');
  await view.waitFor({ state: 'hidden' });

  // Edit: the saved maps are loaded (not lost); swap floor 1 for floor 2.
  const editLoad = page.waitForResponse((r) => r.url().includes('/BuildingUnit/GetById/'));
  await unitRow(page).getByRole('button').nth(1).click();
  await editLoad;
  const edit = page.getByRole('dialog');
  await openTab(edit, t, 'elevatorFloors');
  await floorBox(edit, elevatorFloors[0]).waitFor();
  check('edit: saved elevator floors come checked', same(await checkedFloors(edit), idsOf(1, 3)));
  await openTab(edit, t, 'access');
  check('edit: saved access level comes chosen', (await selectedValue(edit, '#unitAccessLevel')).toLowerCase() === accessLevelId
    && await selectedLabel(edit, '#unitAccessLevel') === LEVEL_TITLE, await selectedLabel(edit, '#unitAccessLevel'));
  await openTab(edit, t, 'elevatorFloors');
  await floorBox(edit, elevatorFloors[0]).uncheck();
  await floorBox(edit, elevatorFloors[1]).check();
  await edit.getByRole('button', { name: t.buildingUnits.save }).click();
  await edit.waitFor({ state: 'hidden' });
  maps = unitMaps();
  check('edit: DB has elevator floors 2 and 3', same(maps.floors, idsOf(2, 3)), maps.floors.join(','));
  check('edit: access level kept', maps.accessLevelId === accessLevelId, maps.accessLevelId);

  // Edit only a detail field: the elevator floors and the access level stay as they are.
  const edit2Load = page.waitForResponse((r) => r.url().includes('/BuildingUnit/GetById/'));
  await unitRow(page).getByRole('button').nth(1).click();
  const edit2 = page.getByRole('dialog');
  await edit2Load;
  await edit2.getByLabel(t.buildingUnits.fields.telephoneNumbers).fill('02100000000');
  await edit2.getByRole('button', { name: t.buildingUnits.save }).click();
  await edit2.waitFor({ state: 'hidden' });
  maps = unitMaps();
  check('edit details only: elevator floors and access level unchanged', same(maps.floors, idsOf(2, 3)) && maps.accessLevelId === accessLevelId);

  // While the unit loads, its detail fields are read-only, so the loaded unit cannot overwrite what was typed.
  await page.route('**/BuildingUnit/GetById/**', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    await route.continue();
  });
  await unitRow(page).getByRole('button').nth(1).click();
  const slow = page.getByRole('dialog');
  const area = slow.getByLabel(t.buildingUnits.fields.buildingArea);
  await area.waitFor();
  check('loading: detail fields disabled until the unit is loaded', await area.isDisabled()
    && await slow.getByLabel(t.buildingUnits.fields.telephoneNumbers).isDisabled());
  await area.fill('81'); // waits until the field is enabled again
  check('loading: fields enabled after load and the typed value kept', await area.isEnabled() && await area.inputValue() === '81');
  await page.unroute('**/BuildingUnit/GetById/**');
  await slow.getByRole('button', { name: t.common.cancel }).click();
  await slow.waitFor({ state: 'hidden' });

  // Backend error 33500 (elevator floor not found / no access) → translated message, dialog stays open.
  await page.route('**/BuildingUnit/Update', (route) => {
    const body = route.request().postDataJSON();
    body.buildingUnitElevatorFloors.push({ elevatorFloorId: crypto.randomUUID() });
    route.continue({ postData: JSON.stringify(body) });
  });
  const edit3Load = page.waitForResponse((r) => r.url().includes('/BuildingUnit/GetById/'));
  await unitRow(page).getByRole('button').nth(1).click();
  const edit3 = page.getByRole('dialog');
  await edit3Load;
  await edit3.getByRole('button', { name: t.buildingUnits.save }).click();
  const alert = edit3.getByText(t.buildingUnits.errors['elevator-floor-not-found']);
  await alert.waitFor({ timeout: 10000 }).catch(() => {});
  check('error 33500 shows the elevator-floor message', await alert.isVisible());
  check('error: DB unchanged', same(unitMaps().floors, idsOf(2, 3)));
  await page.unroute('**/BuildingUnit/Update');
  await edit3.getByRole('button', { name: t.common.cancel }).click();
  await edit3.waitFor({ state: 'hidden' });

  // The unit cannot be loaded → message, and Save sends nothing (it would clear the elevator floors).
  await page.route('**/BuildingUnit/GetById/**', (route) => route.abort());
  let updateSent = false;
  const onRequest = (request) => { if (request.url().includes('/BuildingUnit/Update')) updateSent = true; };
  page.on('request', onRequest);
  await unitRow(page).getByRole('button').nth(1).click();
  const edit4 = page.getByRole('dialog');
  await edit4.getByText(t.buildingUnits.errors['network-error']).waitFor();
  await edit4.getByRole('button', { name: t.buildingUnits.save }).click();
  await page.waitForTimeout(800);
  check('load failure: message shown and Save sends no update', !updateSent);
  page.off('request', onRequest);
  await page.unroute('**/BuildingUnit/GetById/**');
  await edit4.getByRole('button', { name: t.common.cancel }).click();

  // A unit of another building still gets every elevator, including building A's, to pick from.
  await openFloor(page, floorB);
  await page.getByRole('button', { name: t.buildingUnits.addButton }).click();
  const addB = page.getByRole('dialog');
  await openTab(addB, t, 'elevatorFloors');
  await floorBox(addB, elevatorFloors[0]).waitFor({ timeout: 10000 }).catch(() => {});
  check('unit of another building: all elevators offered, building A included',
    await groupHeadings(addB).count() === elevatorCount && await floorBox(addB, elevatorFloors[0]).count() === 1);
  await shot('unit-ef-other-building');
  await addB.getByRole('button', { name: t.common.cancel }).click();

  // Buildings tree: add-unit dialog offers the building's elevator; the tree's unit edit shows the saved floors.
  const buildingsLoad = page.waitForResponse((r) => r.url().includes('/Building/'));
  await page.goto(`${BASE_URL}/buildings`, { waitUntil: 'commit' });
  await buildingsLoad;
  await page.getByRole('button', { name: t.buildings.tree.expand.replace('{{title}}', buildingATitle) }).click();
  await page.getByRole('button', { name: t.buildings.tree.addUnitTo.replace('{{title}}', FLOOR_TITLE) }).click();
  const treeAdd = page.getByRole('dialog');
  await openTab(treeAdd, t, 'elevatorFloors');
  await floorBox(treeAdd, elevatorFloors[0]).waitFor({ timeout: 10000 }).catch(() => {});
  check('tree add: elevator floors of the building offered', await floorBox(treeAdd, elevatorFloors[0]).count() === 1);
  await treeAdd.getByRole('button', { name: t.common.cancel }).click();
  // The tree has no unit view any more (user decision): its edit button opens the unit with the saved floors ticked.
  await page.getByRole('button', { name: t.buildings.tree.expand.replace('{{title}}', FLOOR_TITLE) }).click().catch(() => {});
  const treeUnitLoaded = page.waitForResponse((r) => r.url().includes('/BuildingUnit/GetById/'));
  const unitNumber = new Intl.NumberFormat('fa', { useGrouping: false }).format(Number(UNIT_TITLE));
  await page.getByRole('button', { name: t.buildings.tree.editUnit.replace('{{number}}', unitNumber), exact: true }).click();
  await treeUnitLoaded;
  const treeEdit = page.getByRole('dialog');
  await openTab(treeEdit, t, 'elevatorFloors');
  await floorBox(treeEdit, elevatorFloors[0]).waitFor({ timeout: 10000 }).catch(() => {});
  check('tree edit: the unit\'s saved elevator floors come ticked', same(await checkedFloors(treeEdit), idsOf(2, 3)), (await checkedFloors(treeEdit)).join(','));
  await treeEdit.getByRole('button', { name: t.common.cancel }).click();
  check('admin: no page errors', errors.length === 0, errors.join(' | '));
  await close();
}

// ---------- pw_check_edit_4: buildings menu without the elevator menu ----------
if (process.env.GUARDIAN_UI_TEST_PASSWORD) {
  const t = locales.fa;
  {
    // The elevators are readable with the buildings menu, without the elevator menu. When they are not (here the read is cut),
    // the form shows a notice, lists the unit's own floors and keeps them.
    const { page, shot, close } = await openSession({ user: 'pw_check_edit_4', password: process.env.GUARDIAN_UI_TEST_PASSWORD });
    const openUnit = async () => {
      const unitLoaded = page.waitForResponse((r) => r.url().includes('/BuildingUnit/GetById/'));
      await unitRow(page).getByRole('button').nth(1).click();
      await unitLoaded;
      const dialog = page.getByRole('dialog');
      await openTab(dialog, t, 'elevatorFloors');
      return dialog;
    };
    await openFloor(page, floorA);
    let edit = await openUnit();
    await floorBox(edit, elevatorFloors[0]).waitFor({ timeout: 10000 }).catch(() => {});
    check('pw_check_edit_4: every elevator listed without the elevator menu', await groupHeadings(edit).count() === elevatorCount
      && await edit.getByText(t.buildingUnits.elevatorsLoadError).count() === 0 && same(await checkedFloors(edit), idsOf(2, 3)));
    await edit.getByRole('button', { name: t.common.cancel }).click();
    await edit.waitFor({ state: 'hidden' });

    await page.route('**/Elevator/GetAll', (route) => route.abort());
    edit = await openUnit();
    await edit.getByText(t.buildingUnits.elevatorsLoadError).first().waitFor({ timeout: 10000 }).catch(() => {});
    check('pw_check_edit_4: notice that the elevators could not be loaded', await edit.getByText(t.buildingUnits.elevatorsLoadError).first().isVisible());
    check('pw_check_edit_4: the unit\'s own floors still listed and checked', same(await checkedFloors(edit), idsOf(2, 3)));
    await shot('unit-ef-no-elevator-menu');
    await edit.getByRole('button', { name: t.buildingUnits.save }).click();
    await edit.waitFor({ state: 'hidden' });
    check('pw_check_edit_4: saving keeps the floors', same(unitMaps().floors, idsOf(2, 3)));
    await close();
  }
  {
    const { page, close } = await openSession({ user: 'pw_check_view_4', password: process.env.GUARDIAN_UI_TEST_PASSWORD });
    await openFloor(page, floorA);
    check('pw_check_view_4: only the view button on the unit row', await unitRow(page).getByRole('button').count() === 1);
    await unitRow(page).getByRole('button').first().click();
    const view = page.getByRole('dialog');
    await view.getByText(elevatorFloors[2].title, { exact: true }).waitFor({ timeout: 10000 }).catch(() => {});
    check('pw_check_view_4: view lists the elevator floors', await view.getByText(elevatorFloors[1].title, { exact: true }).isVisible());
    await close();
  }
} else {
  console.log('SKIP  permission checks (GUARDIAN_UI_TEST_PASSWORD not set)');
}

// ---------- en dark, ar: layout of the tab ----------
for (const [language, locale, colorScheme] of [['en', 'en-US', 'dark'], ['ar', 'ar-SA', 'light']]) {
  const t = locales[language];
  const { page, shot, close } = await openSession({ locale, colorScheme });
  await openFloor(page, floorA);
  const unitLoaded = page.waitForResponse((r) => r.url().includes('/BuildingUnit/GetById/'));
  await unitRow(page).getByRole('button').nth(1).click();
  const edit = page.getByRole('dialog');
  await unitLoaded;
  await openTab(edit, t, 'elevatorFloors');
  await floorBox(edit, elevatorFloors[0]).waitFor();
  check(`${language}: floors checked`, same(await checkedFloors(edit), idsOf(2, 3)));
  // A Persian title keeps right-to-left order even on an LTR page: its first letter is drawn right of its last one.
  const order = await elevatorGroup(edit).locator('bdi').first().evaluate((bdi) => {
    const text = bdi.firstChild;
    const rectAt = (offset) => {
      const range = document.createRange();
      range.setStart(text, offset);
      range.setEnd(text, offset + 1);
      return range.getBoundingClientRect();
    };
    return { first: rectAt(0).left, last: rectAt(text.length - 1).left, text: text.textContent };
  });
  const rtlTitle = /^[؀-ۿ]/.test(order.text);
  check(`${language}: elevator title drawn in its own direction`, !rtlTitle || order.first > order.last,
    `${order.text}: first ${order.first.toFixed(0)}, last ${order.last.toFixed(0)}`);
  await shot(`unit-ef-edit-${language}`);
  await close();
}

const failed = results.filter((result) => !result.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
