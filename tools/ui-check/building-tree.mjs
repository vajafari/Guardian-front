// Live check of the buildings tree: expand all / collapse all, edit and delete of floors and units from the tree,
// and the delete errors (in use / not found) shown inside the confirm dialog on the buildings page, the building
// detail page (floors) and the floor detail page (units).
// Test data: building "PW Tree Building" (#9901) with three floors, units 9301 (owns space "PW Tree Space", so it
// cannot be deleted) and 9302, both with the access level "PW Tree Unit Level" (no doors); rebuilt on every run and deleted
// at the end (the building through the UI).
// Needs: dev server, backend, GUARDIAN_UI_USER/PASSWORD (admin), GUARDIAN_UI_TEST_PASSWORD (pw_view_4).
// node tools/ui-check/building-tree.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { BASE_URL, openSession } from './session.mjs';

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
const API = process.env.GUARDIAN_API_URL ?? 'https://localhost:44318';
const locales = Object.fromEntries(['fa', 'en', 'ar'].map((language) => [language,
  JSON.parse(readFileSync(new URL(`../../src/i18n/locales/${language}.json`, import.meta.url), 'utf8'))]));
const BUILDING_TITLE = 'PW Tree Building';
const BUILDING_NUMBER = 9901;
const SPACE_TITLE = 'PW Tree Space';
const LEVEL_TITLE = 'PW Tree Unit Level';
const results = [];

function check(name, ok, detail = '') {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`);
}

function sql(query) {
  return execFileSync('sqlcmd', ['-S', '.', '-U', 'sa', '-P', 'master', '-d', 'Guardian', '-C', '-h', '-1', '-W', '-f', '65001',
    '-Q', `SET NOCOUNT ON; ${query}`], { encoding: 'utf8' }).trim();
}
const lines = (query) => sql(query).split(/\r?\n/).filter(Boolean);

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
const number = (language, value) => new Intl.NumberFormat(language, { useGrouping: false }).format(value);

// ---------- setup ----------
const { token } = await api('/api/core/Auth/Token', null, { userId: process.env.GUARDIAN_UI_USER, secret: process.env.GUARDIAN_UI_PASSWORD });
const idOf = (query) => sql(query).toLowerCase();

async function tearDown(buildingId) {
  for (const spaceId of lines(`SELECT CAST(Id AS char(36)) FROM core.BuildingSpace WHERE BuildingId = '${buildingId}'`)) {
    await api(`/api/core/BuildingSpace/Delete/${spaceId}`, token, {});
  }
  for (const unitId of lines(`SELECT CAST(u.Id AS char(36)) FROM core.BuildingUnit u JOIN core.BuildingFloor f ON f.Id = u.BuildingFloorId
    WHERE f.BuildingId = '${buildingId}'`)) {
    await api(`/api/core/BuildingUnit/Delete/${unitId}`, token, {});
  }
  for (const floorId of lines(`SELECT CAST(Id AS char(36)) FROM core.BuildingFloor WHERE BuildingId = '${buildingId}'`)) {
    await api(`/api/core/BuildingFloor/Delete/${floorId}`, token, {});
  }
}

const oldBuilding = idOf(`SELECT CAST(Id AS char(36)) FROM core.Building WHERE BuildingNumber = ${BUILDING_NUMBER}`);
if (oldBuilding) {
  await tearDown(oldBuilding);
  await api(`/api/core/Building/Delete/${oldBuilding}`, token, {});
}
const deleteLevel = () => sql(`DELETE core.GuardianControllerAccessLevel WHERE Title = '${LEVEL_TITLE}'`);
deleteLevel();
// The backend assigns its own ids on Add, so they are read back from the DB.
await api('/api/core/Building/Add', token, { id: crypto.randomUUID(), buildingNumber: BUILDING_NUMBER, title: BUILDING_TITLE });
const buildingId = idOf(`SELECT CAST(Id AS char(36)) FROM core.Building WHERE BuildingNumber = ${BUILDING_NUMBER}`);
async function addFloor(title, floorNumber) {
  await api('/api/core/BuildingFloor/Add', token, { id: crypto.randomUUID(), buildingId, title, floorActualNumber: floorNumber, floorHardwareNumber: floorNumber });
  return idOf(`SELECT CAST(Id AS char(36)) FROM core.BuildingFloor WHERE BuildingId = '${buildingId}' AND Title = '${title}'`);
}
const floors = [];
for (const [index, title] of ['PW Tree Floor 1', 'PW Tree Floor 2', 'PW Tree Floor 3'].entries()) {
  floors.push({ id: await addFloor(title, index + 1), title });
}
// A bare access level (no doors), so saving the units needs no board.
sql(`INSERT core.GuardianControllerAccessLevel (Id, AccessLevelNumber, Title, IsActive)
  SELECT NEWID(), ISNULL(MAX(AccessLevelNumber), 0) + 1, '${LEVEL_TITLE}', 1 FROM core.GuardianControllerAccessLevel`);
const accessLevelId = idOf(`SELECT CAST(Id AS char(36)) FROM core.GuardianControllerAccessLevel WHERE Title = '${LEVEL_TITLE}'`);
const unitPayload = (id, floorId, title) => ({
  id, buildingFloorId: floorId, title, description: null, telephoneNumbers: null, postalCode: null, isEmpty: false, unitType: 1,
  buildingArea: 80, residancePersons: 2, accessLevelId, buildingUnitElevatorFloors: [],
});
async function addUnit(title, floor) {
  await api('/api/core/BuildingUnit/Add', token, unitPayload('00000000-0000-0000-0000-000000000000', floor.id, title));
  return { id: idOf(`SELECT CAST(Id AS char(36)) FROM core.BuildingUnit WHERE BuildingFloorId = '${floor.id}' AND Title = ${title}`), title, floor };
}
const usedUnit = await addUnit(9301, floors[0]);
const freeUnit = await addUnit(9302, floors[1]);
await api('/api/core/BuildingSpace/Add', token, {
  id: crypto.randomUUID(), buildingId, buildingFloorId: usedUnit.floor.id, ownerBuildingUnitId: usedUnit.id, spaceType: 1, spaceNature: 1,
  spaceNumber: 'PW-T1', title: SPACE_TITLE, area: 10, capacity: null, isChargeable: false, isReservable: false, isMembershipEnabled: false,
  accessLevelId: null, isActive: true, description: null, settingsInJson: null,
});
const exists = (table, id) => sql(`SELECT COUNT(*) FROM ${table} WHERE Id = '${id}'`) === '1';
const unitLevel = (id) => idOf(`SELECT CAST(AccessLevelId AS char(36)) FROM core.BuildingUnit WHERE Id = '${id}'`);
const allBuildings = lines('SELECT LOWER(CAST(Id AS char(36))) FROM core.Building');
const floorCount = Number(sql('SELECT COUNT(*) FROM core.BuildingFloor'));
console.log(`building ${buildingId}, floors ${floors.map((floor) => floor.id).join(', ')}; ${allBuildings.length} buildings, ${floorCount} floors`);

// ---------- tree helpers ----------
const buildingToggle = (page, id) => page.locator(`button[aria-controls="building-tree-${id}"]`);
const floorToggle = (page, id) => page.locator(`button[aria-controls="building-tree-floor-${id}"]`);
const named = (page, name) => page.getByRole('button', { name, exact: true });

async function openBuildings(page) {
  const loaded = page.waitForResponse((r) => r.url().includes('/Building/Search'));
  await page.goto(`${BASE_URL}/buildings`, { waitUntil: 'commit' });
  await loaded;
  await buildingToggle(page, buildingId).waitFor();
}
const branchLoaded = (page, id) => page.waitForResponse((r) => r.url().toLowerCase().includes(`/building/getbyid/${id}`));
async function expandOurBuilding(page) {
  if (await buildingToggle(page, buildingId).getAttribute('aria-expanded') === 'true') return;
  const loaded = branchLoaded(page, buildingId);
  await buildingToggle(page, buildingId).click();
  await loaded.catch(() => {});
  await floorToggle(page, floors[0].id).waitFor();
}
const expandedStates = (locator) => locator.evaluateAll((buttons) => buttons.map((button) => button.getAttribute('aria-expanded')));

// ---------- admin, fa ----------
{
  const language = 'fa';
  const t = locales[language];
  const { page, shot, close } = await openSession();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await openBuildings(page);

  // Expand all: every building, and every floor in it.
  const allLoaded = Promise.all(allBuildings.map((id) => branchLoaded(page, id)));
  await named(page, t.buildings.tree.expandAll).click();
  await allLoaded;
  await page.locator(`button[aria-controls^="building-tree-floor-"]`).nth(floorCount - 1).waitFor();
  const buildingStates = await expandedStates(page.locator('button[aria-controls^="building-tree-"]:not([aria-controls^="building-tree-floor-"]):not([aria-controls^="building-tree-unit-"])'));
  const floorStates = await expandedStates(page.locator('button[aria-controls^="building-tree-floor-"]'));
  check('expand all: every building open', buildingStates.length === allBuildings.length && buildingStates.every((state) => state === 'true'),
    buildingStates.join(','));
  check('expand all: every floor open', floorStates.length === floorCount && floorStates.every((state) => state === 'true'), floorStates.join(','));
  const usedUnitName = fill(t.buildings.tree.unitNumber, { number: number(language, usedUnit.title) });
  check('expand all: units visible', await page.getByText(usedUnitName, { exact: true }).first().isVisible());
  await shot('building-tree-expanded-fa');

  // Collapse all.
  await named(page, t.buildings.tree.collapseAll).click();
  const collapsedStates = await expandedStates(page.locator('button[aria-controls^="building-tree-"]:not([aria-controls^="building-tree-floor-"]):not([aria-controls^="building-tree-unit-"])'));
  check('collapse all: every building closed', collapsedStates.every((state) => state === 'false'), collapsedStates.join(','));
  check('collapse all: floors hidden', !(await floorToggle(page, floors[0].id).isVisible()));

  // A floor closed by hand stays closed across its building being closed and reopened; expand all opens it again.
  await named(page, t.buildings.tree.expandAll).click();
  await floorToggle(page, floors[0].id).click();
  check('manual: one floor closed, its neighbour still open', await floorToggle(page, floors[0].id).getAttribute('aria-expanded') === 'false'
    && await floorToggle(page, floors[1].id).getAttribute('aria-expanded') === 'true');
  await buildingToggle(page, buildingId).click();
  await buildingToggle(page, buildingId).click();
  check('manual: floor state kept when its building is reopened', await floorToggle(page, floors[0].id).getAttribute('aria-expanded') === 'false');
  await named(page, t.buildings.tree.expandAll).click();
  check('expand all reopens a floor closed by hand', await floorToggle(page, floors[0].id).getAttribute('aria-expanded') === 'true');

  // Edit a floor from the tree.
  await named(page, fill(t.buildings.tree.editFloor, { title: floors[1].title })).click();
  let dialog = page.getByRole('dialog');
  check('edit floor: edit dialog with the floor filled in', await dialog.getByText(t.buildingFloors.editTitle).isVisible()
    && await dialog.getByLabel(t.buildingFloors.fields.title).inputValue() === floors[1].title);
  await dialog.getByLabel(t.buildingFloors.fields.title).fill('PW Tree Floor 2b');
  let reloaded = branchLoaded(page, buildingId);
  await dialog.getByRole('button', { name: t.buildingFloors.save }).click();
  await dialog.waitFor({ state: 'hidden' });
  await reloaded;
  floors[1].title = 'PW Tree Floor 2b';
  await floorToggle(page, floors[1].id).filter({ hasText: floors[1].title }).waitFor();
  check('edit floor: tree shows the new title', true);
  check('edit floor: DB updated', sql(`SELECT Title FROM core.BuildingFloor WHERE Id = '${floors[1].id}'`) === floors[1].title);
  check('edit floor: floors stay open after the reload', await floorToggle(page, floors[1].id).getAttribute('aria-expanded') === 'true');

  // Edit a unit from the tree (the unit is loaded by GetById first, so its access level is kept).
  const unitLoaded = page.waitForResponse((r) => r.url().includes(`/BuildingUnit/GetById/${usedUnit.id}`));
  await named(page, fill(t.buildings.tree.editUnit, { number: number(language, usedUnit.title) })).click();
  await unitLoaded;
  dialog = page.getByRole('dialog');
  check('edit unit: edit dialog with the unit filled in', await dialog.getByText(t.buildingUnits.editTitle).isVisible()
    && await dialog.getByLabel(t.buildingUnits.fields.title).inputValue() === String(usedUnit.title));
  await dialog.getByLabel(t.buildingUnits.fields.buildingArea).fill('95');
  reloaded = branchLoaded(page, buildingId);
  await dialog.getByRole('button', { name: t.buildingUnits.save }).click();
  await dialog.waitFor({ state: 'hidden' });
  await reloaded;
  const savedArea = sql(`SELECT CAST(BuildingArea AS int) FROM core.BuildingUnit WHERE Id = '${usedUnit.id}'`);
  check('edit unit: DB updated, access level kept', savedArea === '95' && unitLevel(usedUnit.id) === accessLevelId,
    `area ${savedArea}, access level ${unitLevel(usedUnit.id)}`);

  // The tree shows no details (user decision): a unit row is plain text, only edit / delete act.
  check('unit row: its name is not a button (no details dialog)', await page.getByRole('button', { name: new RegExp(`^${usedUnitName}`) }).count() === 0
    && await page.locator('[aria-label*="جزئیات"], [aria-label^="مشاهدهٔ"]').count() === 0);

  // Delete a unit that a space still uses: message in the dialog, nothing deleted.
  const deleteUsedUnit = fill(t.buildings.tree.deleteUnit, { number: number(language, usedUnit.title) });
  await named(page, deleteUsedUnit).click();
  dialog = page.getByRole('dialog');
  check('delete unit: confirm text names the unit', await dialog.getByText(fill(t.buildingUnits.deleteConfirm, { title: number(language, usedUnit.title) })).isVisible());
  await dialog.getByRole('button', { name: t.common.delete, exact: true }).click();
  await dialog.getByText(t.buildingUnits.errors['in-use']).waitFor({ timeout: 10000 }).catch(() => {});
  check('delete unit in use: message shown in the dialog', await dialog.getByText(t.buildingUnits.errors['in-use']).isVisible());
  check('delete unit in use: unit and its access level still in DB', exists('core.BuildingUnit', usedUnit.id) && unitLevel(usedUnit.id) === accessLevelId);
  await shot('building-tree-unit-in-use-fa');
  await dialog.getByRole('button', { name: t.common.cancel }).click();
  await dialog.waitFor({ state: 'hidden' });
  await named(page, deleteUsedUnit).click();
  check('delete unit: reopened dialog has no old error', !(await page.getByRole('dialog').getByText(t.buildingUnits.errors['in-use']).isVisible()));
  await page.getByRole('dialog').getByRole('button', { name: t.common.cancel }).click();

  // Delete a floor that has a unit and a space.
  await named(page, fill(t.buildings.tree.deleteFloor, { title: floors[0].title })).click();
  dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: t.common.delete, exact: true }).click();
  await dialog.getByText(t.buildingFloors.errors['in-use']).waitFor({ timeout: 10000 }).catch(() => {});
  check('delete floor in use: message shown in the dialog', await dialog.getByText(t.buildingFloors.errors['in-use']).isVisible());
  check('delete floor in use: floor still in DB', exists('core.BuildingFloor', floors[0].id));
  await dialog.getByRole('button', { name: t.common.cancel }).click();

  // Delete a free unit and an empty floor.
  reloaded = branchLoaded(page, buildingId);
  await named(page, fill(t.buildings.tree.deleteUnit, { number: number(language, freeUnit.title) })).click();
  await page.getByRole('dialog').getByRole('button', { name: t.common.delete, exact: true }).click();
  await page.getByRole('dialog').waitFor({ state: 'hidden' });
  await reloaded;
  await floorToggle(page, freeUnit.floor.id).waitFor();
  check('delete free unit: gone from tree and DB', !exists('core.BuildingUnit', freeUnit.id)
    && await named(page, fill(t.buildings.tree.deleteUnit, { number: number(language, freeUnit.title) })).count() === 0);
  check('delete free unit: its floor stays open', await floorToggle(page, freeUnit.floor.id).getAttribute('aria-expanded') === 'true'
    && await page.locator(`#building-tree-floor-${freeUnit.floor.id}`).getByText(t.buildingUnits.empty).isVisible());
  reloaded = branchLoaded(page, buildingId);
  await named(page, fill(t.buildings.tree.deleteFloor, { title: floors[2].title })).click();
  await page.getByRole('dialog').getByRole('button', { name: t.common.delete, exact: true }).click();
  await page.getByRole('dialog').waitFor({ state: 'hidden' });
  await reloaded;
  await floorToggle(page, floors[1].id).waitFor();
  check('delete empty floor: gone from tree and DB', !exists('core.BuildingFloor', floors[2].id) && await floorToggle(page, floors[2].id).count() === 0);

  // Not found: the floor was deleted elsewhere while its confirm dialog was open.
  const goneFloor = await addFloor('PW Tree Floor Gone', 7);
  await openBuildings(page);
  await expandOurBuilding(page);
  await named(page, fill(t.buildings.tree.deleteFloor, { title: 'PW Tree Floor Gone' })).click();
  await api(`/api/core/BuildingFloor/Delete/${goneFloor}`, token, {});
  dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: t.common.delete, exact: true }).click();
  await dialog.getByText(t.buildingFloors.errors['not-found']).waitFor({ timeout: 10000 }).catch(() => {});
  check('delete floor not found: message shown in the dialog', await dialog.getByText(t.buildingFloors.errors['not-found']).isVisible());
  await dialog.getByRole('button', { name: t.common.cancel }).click();

  // Buildings page: deleting a building that has floors shows the message in the dialog, not the page load error.
  const buildingRow = buildingToggle(page, buildingId).locator('xpath=..');
  await buildingRow.getByRole('button', { name: t.common.delete, exact: true }).click();
  dialog = page.getByRole('dialog');
  check('delete building: confirm text names the building', await dialog.getByText(fill(t.buildings.deleteConfirm, { title: BUILDING_TITLE })).isVisible());
  await dialog.getByRole('button', { name: t.common.delete, exact: true }).click();
  await dialog.getByText(t.buildings.errors['in-use']).waitFor({ timeout: 10000 }).catch(() => {});
  check('delete building in use: message shown in the dialog', await dialog.getByText(t.buildings.errors['in-use']).isVisible());
  check('delete building in use: tree still shown, no load error', await buildingToggle(page, buildingId).isVisible()
    && !(await page.getByText(t.buildings.loadError).isVisible()));
  check('delete building in use: building still in DB', exists('core.Building', buildingId));
  await shot('building-delete-in-use-fa');
  await dialog.getByRole('button', { name: t.common.cancel }).click();
  await dialog.waitFor({ state: 'hidden' });
  await buildingRow.getByRole('button', { name: t.common.delete, exact: true }).click();
  check('delete building: reopened dialog has no old error', !(await page.getByRole('dialog').getByText(t.buildings.errors['in-use']).isVisible()));
  await page.getByRole('dialog').getByRole('button', { name: t.common.cancel }).click();

  // Building detail page: floor delete error inside the dialog.
  const detailLoaded = branchLoaded(page, buildingId);
  await page.goto(`${BASE_URL}/buildings/${buildingId}`, { waitUntil: 'commit' });
  await detailLoaded;
  const floorRow = page.locator('tr', { hasText: floors[0].title });
  await floorRow.getByRole('button').last().click();
  dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: t.common.delete, exact: true }).click();
  await dialog.getByText(t.buildingFloors.errors['in-use']).waitFor({ timeout: 10000 }).catch(() => {});
  check('building detail: floor in use message in the dialog', await dialog.getByText(t.buildingFloors.errors['in-use']).isVisible());
  check('building detail: floor list still shown', await floorRow.isVisible() && !(await page.getByText(t.buildings.detail.loadError).isVisible()));
  await dialog.getByRole('button', { name: t.common.cancel }).click();

  // Floor detail page: unit delete error inside the dialog.
  const floorLoaded = page.waitForResponse((r) => r.url().includes(`/BuildingFloor/GetById/${floors[0].id}`));
  await page.goto(`${BASE_URL}/floors/${floors[0].id}`, { waitUntil: 'commit' });
  await floorLoaded;
  const unitRow = page.locator('tr', { hasText: String(usedUnit.title) });
  await unitRow.getByRole('button').last().click();
  dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: t.common.delete, exact: true }).click();
  await dialog.getByText(t.buildingUnits.errors['in-use']).waitFor({ timeout: 10000 }).catch(() => {});
  check('floor detail: unit in use message in the dialog', await dialog.getByText(t.buildingUnits.errors['in-use']).isVisible());
  check('floor detail: unit list still shown', await unitRow.isVisible());
  await shot('floor-detail-unit-in-use-fa');
  await dialog.getByRole('button', { name: t.common.cancel }).click();

  check('admin fa: no page errors', errors.length === 0, errors.join(' | '));
  await close();
}

// ---------- pw_view_4: no edit/delete in the tree, expand/collapse still there ----------
if (process.env.GUARDIAN_UI_TEST_PASSWORD) {
  const language = 'fa';
  const t = locales[language];
  const { page, close } = await openSession({ user: 'pw_view_4', password: process.env.GUARDIAN_UI_TEST_PASSWORD });
  const loaded = page.waitForResponse((r) => r.url().includes('/Building/Search'));
  await page.goto(`${BASE_URL}/buildings`, { waitUntil: 'commit' });
  await loaded;
  await page.locator('button[aria-controls^="building-tree-"]').first().waitFor();
  await named(page, t.buildings.tree.expandAll).click();
  await page.locator('button[aria-controls^="building-tree-floor-"]').first().waitFor({ timeout: 10000 }).catch(() => {});
  const floorsShown = await page.locator('button[aria-controls^="building-tree-floor-"]').count();
  const unitItems = await page.locator('[id^="building-tree-floor-"] li').count();
  // the button that opens the spaces of a unit is no action
  const unitButtons = await page.locator('[id^="building-tree-floor-"] li button:not([aria-controls])').count();
  const writeButtons = await page.locator('ul').first().getByRole('button', { name: /ویرایش|حذف|افزودن/ }).count();
  check('pw_view_4: expand all shows floors', floorsShown > 0, `${floorsShown} floors`);
  check('pw_view_4: no add/edit/delete buttons in the tree', writeButtons === 0, `${writeButtons} found`);
  check('pw_view_4: the unit rows have no action button', unitItems > 0 && unitButtons === 0, `${unitItems} units, ${unitButtons} buttons`);
  await close();
} else {
  console.log('SKIP  permission checks (GUARDIAN_UI_TEST_PASSWORD not set)');
}

// ---------- en (dark) and ar: labels and the delete error ----------
for (const [language, locale, colorScheme] of [['en', 'en-US', 'dark'], ['ar', 'ar-SA', 'light']]) {
  const t = locales[language];
  const { page, shot, close } = await openSession({ locale, colorScheme });
  await openBuildings(page);
  await named(page, t.buildings.tree.expandAll).click();
  await floorToggle(page, floors[0].id).waitFor();
  check(`${language}: floor edit/delete and unit edit/delete labelled`, await named(page, fill(t.buildings.tree.editFloor, { title: floors[0].title })).isVisible()
    && await named(page, fill(t.buildings.tree.deleteFloor, { title: floors[0].title })).isVisible()
    && await named(page, fill(t.buildings.tree.editUnit, { number: number(language, usedUnit.title) })).isVisible()
    && await named(page, fill(t.buildings.tree.deleteUnit, { number: number(language, usedUnit.title) })).isVisible());
  await named(page, fill(t.buildings.tree.deleteFloor, { title: floors[0].title })).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: t.common.delete, exact: true }).click();
  await dialog.getByText(t.buildingFloors.errors['in-use']).waitFor({ timeout: 10000 }).catch(() => {});
  check(`${language}: floor in use message`, await dialog.getByText(t.buildingFloors.errors['in-use']).isVisible());
  await shot(`building-tree-floor-in-use-${language}`);
  await dialog.getByRole('button', { name: t.common.cancel }).click();
  await dialog.waitFor({ state: 'hidden' });
  // Unit row: number and type on the start side, edit/delete on the end side.
  const row = named(page, fill(t.buildings.tree.editUnit, { number: number(language, usedUnit.title) })).locator('xpath=../..');
  const sides = await row.evaluate((element) => {
    const view = element.querySelector('button').getBoundingClientRect();
    const actions = element.lastElementChild.getBoundingClientRect();
    return { view: [view.left, view.right], actions: [actions.left, actions.right], dir: getComputedStyle(element).direction };
  });
  const ordered = sides.dir === 'rtl' ? sides.actions[1] <= sides.view[0] + 1 : sides.view[1] <= sides.actions[0] + 1;
  check(`${language}: unit row actions sit after the unit (${sides.dir})`, ordered, JSON.stringify(sides));
  await shot(`building-tree-expanded-${language}`);
  await close();
}

// ---------- cleanup through the UI: an empty building deletes ----------
{
  const t = locales.fa;
  await tearDown(buildingId);
  deleteLevel();
  const { page, close } = await openSession();
  await openBuildings(page);
  await buildingToggle(page, buildingId).locator('xpath=..').getByRole('button', { name: t.common.delete, exact: true }).click();
  const searched = page.waitForResponse((r) => r.url().includes('/Building/Search'));
  await page.getByRole('dialog').getByRole('button', { name: t.common.delete, exact: true }).click();
  await page.getByRole('dialog').waitFor({ state: 'hidden' });
  await searched;
  await page.locator('button[aria-controls^="building-tree-"]').first().waitFor();
  check('delete empty building: gone from tree and DB', !exists('core.Building', buildingId) && await buildingToggle(page, buildingId).count() === 0);
  await close();
}

const failed = results.filter((result) => !result.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
