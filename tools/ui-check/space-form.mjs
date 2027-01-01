// Live check of the space dialogs: the add/edit form in four tabs (details with its reservation section / placement and
// ownership / access level / elevator floors), the view dialog, and the forms that share FormSection and the form tabs.
// Test data: space "PW Form Space" (number PW-F1) on floor 3 of the building of the first elevator and access level
// "PW Space Level" (no doors); deleted before and after the run.
// Permission checks need GUARDIAN_UI_TEST_PASSWORD and the users `pw_check_edit_4` / `pw_check_view_4` (groups with menu 4 edit / view;
// made like those of `setup-permission-users.mjs 4`, with the test password).
// node tools/ui-check/space-form.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { BASE_URL, openSession } from './session.mjs';
import { chooseOption, isRequired, isValid, optionValues, selectedLabel, selectedValue, waitForOptions } from './searchable-select.mjs';

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
const API = process.env.GUARDIAN_API_URL ?? 'https://localhost:44318';
const locales = Object.fromEntries(['fa', 'en', 'ar'].map((language) => [language,
  JSON.parse(readFileSync(new URL(`../../src/i18n/locales/${language}.json`, import.meta.url), 'utf8'))]));
const SPACE_TITLE = 'PW Form Space';
const SPACE_NUMBER = 'PW-F1';
const ACCESS_LEVEL_TITLE = 'PW Space Level';
const results = [];

function check(name, ok, detail = '') {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`);
}
function sql(query) {
  return execFileSync('sqlcmd', ['-S', '.', '-U', 'sa', '-P', 'master', '-d', process.env.GUARDIAN_UI_DB ?? 'Guardian', '-C', '-h', '-1', '-W', '-f', '65001',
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

// ---------- setup ----------
const { token } = await api('/api/core/Auth/Token', null, { userId: process.env.GUARDIAN_UI_USER, secret: process.env.GUARDIAN_UI_PASSWORD });
async function deleteTestSpaces() {
  for (const id of sql(`SELECT CAST(Id AS char(36)) FROM core.BuildingSpace WHERE Title LIKE '${SPACE_TITLE}%'`).split(/\r?\n/).filter(Boolean)) {
    sql(`DELETE core.BuildingSpaceElevatorFloor WHERE BuildingSpaceId = '${id}'`);
    await api(`/api/core/BuildingSpace/Delete/${id}`, token, {});
  }
}
await deleteTestSpaces();
// Titles come from the API: sqlcmd prints some Persian titles of this DB as '?'.
const allElevators = await api('/api/core/Elevator/SearchFullInfo', token, { includeElevatorFloors: true });
const elevator = allElevators[0];
const elevatorTitle = elevator.title;
const elevatorFloors = [...elevator.elevatorFloors].sort((a, b) => a.actualFloorNumber - b.actualFloorNumber)
  .map((floor) => ({ id: floor.id.toLowerCase(), title: floor.title }));
const buildingId = elevator.buildingId.toLowerCase();
const buildingTitle = elevator.buildingTitle;
// The floor is floor number 3 of that building (it has units); its title comes from the API, sqlcmd prints '?'.
const building = await api(`/api/core/Building/GetById/${buildingId}`, token);
const floorId = sql(`SELECT TOP 1 LOWER(CAST(f.Id AS char(36))) FROM core.BuildingFloor f WHERE f.BuildingId = '${buildingId}' AND f.FloorActualNumber = 3
  AND EXISTS (SELECT 1 FROM core.BuildingUnit u WHERE u.BuildingFloorId = f.Id)`);
const floorTitle = building.floorsFullInfo.find((floor) => floor.id.toLowerCase() === floorId).title;
const unitId = sql(`SELECT TOP 1 LOWER(CAST(Id AS char(36))) FROM core.BuildingUnit WHERE BuildingFloorId = '${floorId}' ORDER BY Title`);
const unitTitle = sql(`SELECT Title FROM core.BuildingUnit WHERE Id = '${unitId}'`);
// The dev DB may have no board door to build a level on through the API, so the test level is a bare row.
sql(`IF NOT EXISTS (SELECT 1 FROM core.GuardianControllerAccessLevel WHERE Title = '${ACCESS_LEVEL_TITLE}')
  INSERT core.GuardianControllerAccessLevel (Id, AccessLevelNumber, Title, IsActive)
  SELECT NEWID(), ISNULL(MAX(AccessLevelNumber), 0) + 1, '${ACCESS_LEVEL_TITLE}', 1 FROM core.GuardianControllerAccessLevel`);
const accessLevelId = (await api('/api/core/GuardianControllerAccessLevel/GetAll', token)).find((level) => level.title === ACCESS_LEVEL_TITLE).id.toLowerCase();
console.log(`elevators ${allElevators.length}, building ${buildingTitle}, floor ${floorId}, unit ${unitTitle}, access level ${accessLevelId}`);

const spaceRow = () => sql(`SELECT CAST(BuildingFloorId AS varchar(36)) + '|' + ISNULL(CAST(OwnerBuildingUnitId AS varchar(36)), '-') + '|'
  + CAST(SpaceNature AS varchar) + '|' + CAST(IsReservable AS varchar) + '|' + CAST(IsMembershipEnabled AS varchar) + '|'
  + CAST(IsChargeable AS varchar) + '|' + CAST(CAST(Area AS int) AS varchar) + '|' + CAST(IsActive AS varchar)
  FROM core.BuildingSpace WHERE Title = '${SPACE_TITLE}'`).toLowerCase();
const spaceFloors = () => sql(`SELECT LOWER(CAST(m.ElevatorFloorId AS varchar(36))) FROM core.BuildingSpaceElevatorFloor m
  JOIN core.BuildingSpace s ON s.Id = m.BuildingSpaceId WHERE s.Title = '${SPACE_TITLE}'`).split(/\r?\n/).filter(Boolean).sort();
const spaceLevel = () => sql(`SELECT LOWER(CAST(AccessLevelId AS varchar(36))) FROM core.BuildingSpace WHERE Title = '${SPACE_TITLE}'`);
const floorIds = (...indexes) => indexes.map((index) => elevatorFloors[index].id).sort();
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const activePanel = (dialog) => dialog.locator('[role=tabpanel]:not([hidden])');
const legends = (dialog) => activePanel(dialog).locator('fieldset > legend').allInnerTexts();
const tabNames = (dialog) => dialog.getByRole('tab').allInnerTexts();
const selectedTab = (dialog) => dialog.getByRole('tab', { selected: true }).innerText();
const openTab = (dialog, t, tab) => dialog.getByRole('tab', { name: t.buildingSpaces.formSections[tab] }).click();
const elevatorGroup = (dialog) => dialog.locator('#spaceElevatorFloors [role=group]')
  .filter({ has: dialog.page().locator('bdi', { hasText: elevatorTitle }) });
const floorBox = (dialog, index) => elevatorGroup(dialog).locator('label', { hasText: elevatorFloors[index].title }).first().locator('input');
async function checkedFloors(dialog) {
  const checked = [];
  for (const [index, floor] of elevatorFloors.entries()) {
    if (await floorBox(dialog, index).count() && await floorBox(dialog, index).isChecked()) checked.push(floor.id);
  }
  return checked.sort();
}

const gridLoaded = (page) => page.waitForResponse((r) => r.url().includes('/BuildingSpace/GridView') && r.request().method() === 'GET');
async function openSpaces(page, t) {
  const loaded = gridLoaded(page);
  await page.goto(`${BASE_URL}/building-spaces`, { waitUntil: 'commit' });
  await loaded;
  // The dev DB holds hundreds of spaces (storage and parking of every unit): the grid is narrowed to the test space's title,
  // so its row is on the first page whatever the grid's order.
  const filtered = gridLoaded(page);
  const titleFilter = page.getByLabel(t.gridView.filterColumn.replace('{{column}}', t.buildingSpaces.fields.title), { exact: true });
  await titleFilter.fill(SPACE_TITLE);
  await titleFilter.press('Enter'); // a text filter is searched on Enter
  await filtered;
  await page.waitForTimeout(300);
}
async function openAdd(page, t) {
  await page.getByRole('button', { name: t.buildingSpaces.addButton }).click();
  const dialog = page.getByRole('dialog', { name: t.buildingSpaces.addTitle });
  await waitForOptions(dialog, '#spaceBuilding', 1);
  return dialog;
}
const spaceRowOf = (page) => page.locator('tr', { hasText: SPACE_TITLE });
async function openEdit(page, t, { waitForLoad = true } = {}) {
  const loaded = waitForLoad ? page.waitForResponse((r) => r.url().includes('/BuildingSpace/GetById/')) : null;
  await spaceRowOf(page).getByRole('button', { name: t.buildingSpaces.editTitle }).click();
  await loaded;
  return page.getByRole('dialog', { name: t.buildingSpaces.editTitle });
}
async function openView(page, t) {
  const loaded = page.waitForResponse((r) => r.url().includes('/BuildingSpace/GetById/'));
  await spaceRowOf(page).getByRole('button', { name: t.buildingSpaces.viewTitle }).click();
  await loaded;
  const view = page.getByRole('dialog', { name: t.buildingSpaces.viewTitle });
  await view.locator('dl').waitFor();
  return view;
}
async function noHorizontalOverflow(dialog) {
  return dialog.evaluate((element) => element.scrollWidth <= element.clientWidth + 1);
}

// ---------- admin, fa ----------
{
  const t = locales.fa;
  const s = t.buildingSpaces.formSections;
  const f = t.buildingSpaces.fields;
  const { page, shot, close } = await openSession();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await openSpaces(page, t);

  let dialog = await openAdd(page, t);
  check('add: four tabs, placement and ownership on a tab of its own', same(await tabNames(dialog), [s.details, s.placement, s.access, s.elevatorFloors]), (await tabNames(dialog)).join(' | '));
  check('add: opens on the details tab', await selectedTab(dialog) === s.details);
  check('add (exclusive): details tab holds only the details section', same(await legends(dialog), [s.details]),
    (await legends(dialog)).join(' | '));
  check('add: building, floor and owner unit are not on the details tab', await activePanel(dialog).locator('#spaceBuilding, #spaceFloor, #spaceOwnerUnit').count() === 0);
  await openTab(dialog, t, 'placement');
  check('add (exclusive): placement tab holds the placement section', same(await legends(dialog), [s.placement]) && await selectedTab(dialog) === s.placement,
    (await legends(dialog)).join(' | '));
  const placement = dialog.locator('fieldset', { has: page.locator('legend', { hasText: s.placement }) });
  check('add (exclusive): building, floor, owner unit and chargeable inside placement', await placement.locator('#spaceBuilding').isVisible()
    && await placement.locator('#spaceFloor').isVisible() && await placement.locator('#spaceOwnerUnit').isVisible()
    && await placement.getByLabel(f.isChargeable).isVisible());
  check('add: building is required, floor is not', await isRequired(placement, '#spaceBuilding')
    && !(await isRequired(placement, '#spaceFloor')));
  check('add: no horizontal overflow', await noHorizontalOverflow(dialog));
  const fit = await dialog.evaluate((element) => {
    const panel = element.querySelector('[role=tabpanel]:not([hidden])');
    const save = element.querySelector('button[type=submit]').getBoundingClientRect();
    return { bottom: element.getBoundingClientRect().bottom, saveBottom: save.bottom, viewport: innerHeight, overflowY: getComputedStyle(panel).overflowY };
  });
  check('add: dialog fits the window, save button visible, the tab scrolls on its own', fit.bottom <= fit.viewport && fit.saveBottom <= fit.viewport
    && fit.overflowY === 'auto', JSON.stringify(fit));
  await shot('space-form-exclusive-fa');
  await openTab(dialog, t, 'details');

  // Shared: the reservation section appears (on the details tab), the ownership fields of the placement tab go.
  await chooseOption(dialog, '#spaceNature', { value: '2' });
  check('shared: details tab gets the reservation section', same(await legends(dialog), [s.details, s.reservation]), (await legends(dialog)).join(' | '));
  const reservation = dialog.locator('fieldset', { has: page.locator('legend', { hasText: s.reservation }) });
  check('shared: reservable and membership in that section, the access level on its own tab', await reservation.getByLabel(f.isReservable).isVisible()
    && await reservation.getByLabel(f.isMembershipEnabled).isVisible() && await reservation.locator('#spaceAccessLevel').count() === 0);
  await shot('space-form-shared-fa');
  await openTab(dialog, t, 'placement');
  check('shared: placement tab keeps building and floor, no owner unit or chargeable', same(await legends(dialog), [s.placement])
    && await dialog.locator('#spaceBuilding').isVisible() && await dialog.locator('#spaceFloor').isVisible()
    && await dialog.locator('#spaceOwnerUnit').count() === 0 && await dialog.getByLabel(f.isChargeable).count() === 0);
  await shot('space-form-shared-placement-fa');

  // Arrow keys move between the four tabs (RTL: ArrowLeft = next).
  await dialog.getByRole('tab', { name: s.details }).focus();
  const order = [];
  for (let step = 0; step < 4; step += 1) {
    await page.keyboard.press('ArrowLeft');
    order.push(await selectedTab(dialog));
  }
  check('tabs: arrow keys go through all four tabs in order and wrap', same(order, [s.placement, s.access, s.elevatorFloors, s.details]), order.join(' / '));

  // Required fields on the details tab, saved from another tab: that tab opens and nothing is sent.
  let addSent = false;
  const onRequest = (request) => { if (request.url().includes('/BuildingSpace/Add')) addSent = true; };
  page.on('request', onRequest);
  await openTab(dialog, t, 'elevatorFloors');
  await dialog.getByRole('button', { name: t.buildingSpaces.save }).click();
  await page.waitForTimeout(500);
  check('validation: empty title, saved from the elevator tab, opens the details tab', !addSent && await selectedTab(dialog) === s.details
    && await dialog.locator('#spaceTitle').evaluate((input) => !input.validity.valid));
  await dialog.locator('#spaceTitle').fill(SPACE_TITLE);
  await dialog.locator('#spaceNumber').fill(SPACE_NUMBER);
  await openTab(dialog, t, 'access');
  await dialog.getByRole('button', { name: t.buildingSpaces.save }).click();
  await page.waitForTimeout(500);
  check('validation: no building, saved from the access tab, opens the placement tab', !addSent && await selectedTab(dialog) === s.placement
    && !(await isValid(dialog, '#spaceBuilding')));
  page.off('request', onRequest);

  // Add a shared, reservable space with an access level and two elevator floors (the placement tab is open).
  const floorsLoaded = page.waitForResponse((r) => r.url().toLowerCase().includes(`/building/getbyid/${buildingId}`));
  await chooseOption(dialog, '#spaceBuilding', { value: buildingId });
  await floorsLoaded;
  await waitForOptions(dialog, '#spaceFloor', 1);
  await chooseOption(dialog, '#spaceFloor', { label: floorTitle });
  await openTab(dialog, t, 'details');
  // A sports hall: a parking or storage space would start with the default access of its building (space-default-access.mjs).
  await chooseOption(dialog, '#spaceType', { value: '7' });
  await dialog.locator('#spaceArea').fill('25');
  await reservation.getByLabel(f.isReservable).check();
  await openTab(dialog, t, 'access');
  check('access tab: the access level with its label and hint, none for a new space', same(await legends(dialog), [s.access])
    && await activePanel(dialog).getByText(f.accessLevel, { exact: true }).isVisible()
    && await activePanel(dialog).getByText(t.buildingSpaces.accessLevelHint).isVisible()
    && await selectedValue(dialog, '#spaceAccessLevel') === '' && await selectedLabel(dialog, '#spaceAccessLevel') === t.accessLevels.picker.none,
    `${(await legends(dialog)).join(' | ')} / ${await selectedLabel(dialog, '#spaceAccessLevel')}`);
  await chooseOption(dialog, '#spaceAccessLevel', { value: accessLevelId });
  await openTab(dialog, t, 'elevatorFloors');
  await floorBox(dialog, 0).waitFor();
  const groupCount = await dialog.locator('#spaceElevatorFloors [role=group]').count();
  check('elevator tab: every elevator listed, grouped like the unit form', groupCount === allElevators.length, `${groupCount}/${allElevators.length}`);
  check('elevator tab: nothing checked for a new space', (await checkedFloors(dialog)).length === 0);
  await floorBox(dialog, 0).check();
  await floorBox(dialog, 1).check();
  check('elevator tab: no horizontal overflow', await noHorizontalOverflow(dialog));
  await shot('space-form-elevator-floors-fa');
  const addRequest = page.waitForRequest((r) => r.url().includes('/BuildingSpace/Add'));
  await dialog.getByRole('button', { name: t.buildingSpaces.save }).click();
  const body = (await addRequest).postDataJSON();
  await dialog.waitFor({ state: 'hidden' });
  check('add: payload carries the details, the access level and the elevator floors', body.title === SPACE_TITLE && body.spaceNature === 2
    && body.isReservable === true && body.ownerBuildingUnitId === null && body.buildingFloorId?.toLowerCase() === floorId
    && body.accessLevelId?.toLowerCase() === accessLevelId
    && same(body.buildingSpaceElevatorFloors.map((row) => row.elevatorFloorId.toLowerCase()).sort(), floorIds(0, 1)), JSON.stringify(body));
  check('add: DB row', spaceRow() === `${floorId}|-|2|1|0|0|25|1`, spaceRow());
  check('add: DB has the access level', spaceLevel() === accessLevelId);
  check('add: DB has elevator floors 1 and 2', same(spaceFloors(), floorIds(0, 1)));

  // View: the details from the grid row, the maps from GetById.
  await spaceRowOf(page).waitFor();
  let view = await openView(page, t);
  await view.getByText(elevatorFloors[1].title, { exact: true }).waitFor({ timeout: 10000 }).catch(() => {});
  let viewText = (await view.innerText()).replace(/\s+/g, ' ');
  check('view: details of the shared space', [SPACE_TITLE, SPACE_NUMBER, buildingTitle, floorTitle, t.buildingSpaces.spaceNatures[2],
    f.isReservable, `${f.accessLevel} ${ACCESS_LEVEL_TITLE}`, `${f.capacity} —`].every((text) => viewText.includes(text))
    && !viewText.includes(f.ownerBuildingUnit) && !viewText.includes(f.isChargeable), viewText);
  check('view: lists the elevator floors under their elevator', viewText.includes(`${elevatorTitle}:`)
    && viewText.includes(elevatorFloors[0].title) && viewText.includes(elevatorFloors[1].title), viewText);
  check('view: no horizontal overflow', await noHorizontalOverflow(view));
  await shot('space-view-shared-fa');
  await page.keyboard.press('Escape');
  await view.waitFor({ state: 'hidden' });

  // Duplicate number in the same building: backend 4514 → message in the footer, dialog stays open.
  dialog = await openAdd(page, t);
  await dialog.locator('#spaceTitle').fill(`${SPACE_TITLE} 2`);
  await dialog.locator('#spaceNumber').fill(SPACE_NUMBER);
  await chooseOption(dialog, '#spaceType', { value: '7' }); // the number is unique per type: the same type as the first space
  await openTab(dialog, t, 'placement');
  await chooseOption(dialog, '#spaceBuilding', { value: buildingId });
  await dialog.getByRole('button', { name: t.buildingSpaces.save }).click();
  const duplicate = dialog.getByText(t.buildingSpaces.errors['number-already-exists']);
  await duplicate.waitFor({ timeout: 10000 }).catch(() => {});
  check('error 4514: message shown', await duplicate.isVisible());
  const messageTop = (await duplicate.boundingBox()).y;
  const panelBottom = await activePanel(dialog).evaluate((panel) => panel.getBoundingClientRect().bottom);
  check('error: shown in the footer, under the tab', messageTop >= panelBottom);
  await shot('space-form-error-fa');
  await dialog.getByRole('button', { name: t.common.cancel }).click();
  await dialog.waitFor({ state: 'hidden' });
  check('cancel: closes, nothing saved', sql(`SELECT COUNT(*) FROM core.BuildingSpace WHERE Title = '${SPACE_TITLE} 2'`) === '0');

  // Edit: saved values and maps come back; switch to exclusive with an owner unit, swap elevator floor 1 for 3.
  dialog = await openEdit(page, t);
  await waitForOptions(dialog, '#spaceFloor', 1);
  check('edit: saved details filled in', await dialog.locator('#spaceTitle').inputValue() === SPACE_TITLE
    && await dialog.locator('#spaceNature').getAttribute('data-value') === '2' && await dialog.getByLabel(f.isReservable).isChecked());
  await openTab(dialog, t, 'placement');
  check('edit: placement tab shows the saved building and floor', await selectedValue(dialog, '#spaceBuilding') === buildingId
    && await selectedValue(dialog, '#spaceFloor') === floorId);
  await openTab(dialog, t, 'access');
  check('edit: saved access level comes chosen', (await selectedValue(dialog, '#spaceAccessLevel')).toLowerCase() === accessLevelId
    && await selectedLabel(dialog, '#spaceAccessLevel') === ACCESS_LEVEL_TITLE, await selectedLabel(dialog, '#spaceAccessLevel'));
  await openTab(dialog, t, 'elevatorFloors');
  await floorBox(dialog, 0).waitFor();
  check('edit: saved elevator floors come checked', same(await checkedFloors(dialog), floorIds(0, 1)), (await checkedFloors(dialog)).join(','));
  await floorBox(dialog, 0).uncheck();
  await floorBox(dialog, 2).check();
  await openTab(dialog, t, 'details');
  await chooseOption(dialog, '#spaceNature', { value: '1' });
  await openTab(dialog, t, 'placement');
  await waitForOptions(dialog, '#spaceOwnerUnit', 1);
  await chooseOption(dialog, '#spaceOwnerUnit', { value: unitId });
  await dialog.getByLabel(f.isChargeable).check();
  const updateRequest = page.waitForRequest((r) => r.url().includes('/BuildingSpace/Update'));
  await dialog.getByRole('button', { name: t.buildingSpaces.save }).click();
  const updateBody = (await updateRequest).postDataJSON();
  await dialog.waitFor({ state: 'hidden' });
  check('edit: payload sends the changed elevator floors', same(updateBody.buildingSpaceElevatorFloors.map((row) => row.elevatorFloorId.toLowerCase()).sort(),
    floorIds(1, 2)), JSON.stringify(updateBody.buildingSpaceElevatorFloors));
  check('edit: DB row is exclusive, owned by the unit, chargeable, no reservation', spaceRow() === `${floorId}|${unitId}|1|0|0|1|25|1`, spaceRow());
  check('edit: DB has elevator floors 2 and 3', same(spaceFloors(), floorIds(1, 2)));
  check('edit: access level kept', spaceLevel() === accessLevelId);

  // View of the exclusive space: owner and charge instead of reservation.
  await page.waitForResponse((r) => r.url().includes('/BuildingSpace/GridView')).catch(() => {});
  view = await openView(page, t);
  await view.getByText(elevatorFloors[2].title, { exact: true }).waitFor({ timeout: 10000 }).catch(() => {});
  viewText = (await view.innerText()).replace(/\s+/g, ' ');
  check('view (exclusive): owner unit and chargeable, no reservation fields; the access level stays', viewText.includes(f.ownerBuildingUnit)
    && viewText.includes(unitTitle) && viewText.includes(f.isChargeable) && !viewText.includes(f.isReservable)
    && viewText.includes(`${f.accessLevel} ${ACCESS_LEVEL_TITLE}`), viewText);
  check('view (exclusive): the new elevator floors', viewText.includes(elevatorFloors[2].title) && !viewText.includes(`${elevatorFloors[0].title} `), viewText);
  await page.keyboard.press('Escape');
  await view.waitFor({ state: 'hidden' });

  // Edit only a detail field: the elevator floors and the access level stay as they are.
  dialog = await openEdit(page, t);
  await dialog.locator('#spaceDescription').fill('PW details only');
  await dialog.getByRole('button', { name: t.buildingSpaces.save }).click();
  await dialog.waitFor({ state: 'hidden' });
  check('edit details only: elevator floors and access level unchanged', same(spaceFloors(), floorIds(1, 2)) && spaceLevel() === accessLevelId);

  // While the space loads, its fields are read-only and Save waits.
  await page.route('**/BuildingSpace/GetById/**', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    await route.continue();
  });
  dialog = await openEdit(page, t, { waitForLoad: false });
  await dialog.locator('#spaceTitle').waitFor();
  check('loading: fields disabled until the space is loaded', await dialog.locator('#spaceTitle').isDisabled()
    && await dialog.locator('#spaceBuilding').isDisabled());
  await dialog.locator('#spaceArea').fill('26'); // waits until enabled
  check('loading: enabled after load, typed value kept', await dialog.locator('#spaceArea').inputValue() === '26');
  await page.unroute('**/BuildingSpace/GetById/**');
  await dialog.getByRole('button', { name: t.common.cancel }).click();
  await dialog.waitFor({ state: 'hidden' });

  // Backend errors on the access: 33500 (elevator floor not found / no access) and 36000 (access level not found).
  for (const [key, spoil] of [
    ['elevator-floor-not-found', (request) => request.buildingSpaceElevatorFloors.push({ elevatorFloorId: crypto.randomUUID() })],
    ['access-level-not-found', (request) => { request.accessLevelId = crypto.randomUUID(); }],
  ]) {
    await page.route('**/BuildingSpace/Update', (route) => {
      const request = route.request().postDataJSON();
      spoil(request);
      route.continue({ postData: JSON.stringify(request) });
    });
    dialog = await openEdit(page, t);
    await dialog.getByRole('button', { name: t.buildingSpaces.save }).click();
    const alert = dialog.getByText(t.buildingSpaces.errors[key]);
    await alert.waitFor({ timeout: 10000 }).catch(() => {});
    check(`error ${key}: translated message, dialog stays open`, await alert.isVisible());
    await page.unroute('**/BuildingSpace/Update');
    await dialog.getByRole('button', { name: t.common.cancel }).click();
    await dialog.waitFor({ state: 'hidden' });
  }
  check('access errors: DB unchanged', same(spaceFloors(), floorIds(1, 2)) && spaceLevel() === accessLevelId);

  // The space cannot be loaded: message, and Save sends nothing (it would clear the elevator floors). The view says so too.
  await page.route('**/BuildingSpace/GetById/**', (route) => route.abort());
  let updateSent = false;
  const onUpdate = (request) => { if (request.url().includes('/BuildingSpace/Update')) updateSent = true; };
  page.on('request', onUpdate);
  dialog = await openEdit(page, t, { waitForLoad: false });
  await dialog.getByText(t.buildingSpaces.errors['network-error']).waitFor({ timeout: 10000 }).catch(() => {});
  check('load failure: message shown', await dialog.getByText(t.buildingSpaces.errors['network-error']).isVisible());
  await dialog.getByRole('button', { name: t.buildingSpaces.save }).click();
  await page.waitForTimeout(800);
  check('load failure: Save sends no update, elevator floors and access level intact', !updateSent && spaceFloors().length === 2
    && spaceLevel() === accessLevelId);
  page.off('request', onUpdate);
  await dialog.getByRole('button', { name: t.common.cancel }).click();
  await dialog.waitFor({ state: 'hidden' });
  await spaceRowOf(page).getByRole('button', { name: t.buildingSpaces.viewTitle }).click();
  view = page.getByRole('dialog', { name: t.buildingSpaces.viewTitle });
  await view.getByText(t.buildingSpaces.errors['network-error']).waitFor({ timeout: 10000 }).catch(() => {});
  check('view load failure: message shown, details still listed', await view.getByText(t.buildingSpaces.errors['network-error']).isVisible()
    && (await view.innerText()).includes(SPACE_TITLE));
  await page.unroute('**/BuildingSpace/GetById/**');
  await page.keyboard.press('Escape');
  check('admin fa: no page errors', errors.length === 0, errors.join(' | '));
  await close();
}

// ---------- permissions: buildings menu (4) ----------
if (process.env.GUARDIAN_UI_TEST_PASSWORD) {
  const t = locales.fa;
  {
    // The access levels and the elevators are readable with the buildings menu, without the board and elevator menus. When they are
    // not (here the reads are cut), the form still loads, shows the space's level by its saved title and its own floors, and keeps them.
    const { page, shot, close } = await openSession({ user: 'pw_check_edit_4', password: process.env.GUARDIAN_UI_TEST_PASSWORD });
    await openSpaces(page, t);
    let dialog = await openEdit(page, t);
    await openTab(dialog, t, 'access');
    await waitForOptions(dialog, '#spaceAccessLevel', 1, 10000).catch(() => {});
    check('pw_check_edit_4: the access levels are listed without the board menus, the saved one chosen',
      (await optionValues(dialog, '#spaceAccessLevel')).map((value) => value.toLowerCase()).includes(accessLevelId)
      && await selectedLabel(dialog, '#spaceAccessLevel') === ACCESS_LEVEL_TITLE && await dialog.getByText(t.accessLevels.picker.loadError).count() === 0);
    await openTab(dialog, t, 'elevatorFloors');
    await floorBox(dialog, 0).waitFor({ timeout: 10000 }).catch(() => {});
    check('pw_check_edit_4: every elevator listed without the elevator menu', await dialog.locator('#spaceElevatorFloors [role=group]').count() === allElevators.length
      && await dialog.getByText(t.buildingSpaces.elevatorsLoadError).count() === 0 && same(await checkedFloors(dialog), floorIds(1, 2)));
    await dialog.getByRole('button', { name: t.common.cancel }).click();
    await dialog.waitFor({ state: 'hidden' });

    await page.route('**/GuardianControllerAccessLevel/GetAll', (route) => route.abort());
    await page.route('**/Elevator/GetAll', (route) => route.abort());
    dialog = await openEdit(page, t);
    await waitForOptions(dialog, '#spaceBuilding', 1, 10000).catch(() => {});
    check('pw_check_edit_4: buildings listed although the access levels are not readable', await selectedValue(dialog, '#spaceBuilding') === buildingId);
    await openTab(dialog, t, 'access');
    await dialog.getByText(t.accessLevels.picker.loadError).first().waitFor({ timeout: 10000 }).catch(() => {});
    const levelText = await selectedLabel(dialog, '#spaceAccessLevel');
    check('pw_check_edit_4: the saved access level shown by its title, with a notice', (await selectedValue(dialog, '#spaceAccessLevel')).toLowerCase() === accessLevelId
      && levelText === ACCESS_LEVEL_TITLE && await dialog.getByText(t.accessLevels.picker.loadError).first().isVisible(), levelText);
    await openTab(dialog, t, 'elevatorFloors');
    await dialog.getByText(t.buildingSpaces.elevatorsLoadError).first().waitFor({ timeout: 10000 }).catch(() => {});
    check('pw_check_edit_4: notice that the elevators could not be loaded', await dialog.getByText(t.buildingSpaces.elevatorsLoadError).first().isVisible());
    check('pw_check_edit_4: the space\'s own floors still listed and checked', same(await checkedFloors(dialog), floorIds(1, 2)));
    await shot('space-form-no-elevator-menu');
    await dialog.getByRole('button', { name: t.buildingSpaces.save }).click();
    await dialog.waitFor({ state: 'hidden' });
    check('pw_check_edit_4: saving keeps the floors and the access level', same(spaceFloors(), floorIds(1, 2)) && spaceLevel() === accessLevelId);
    await close();
  }
  {
    const { page, close } = await openSession({ user: 'pw_check_view_4', password: process.env.GUARDIAN_UI_TEST_PASSWORD });
    await openSpaces(page, t);
    await spaceRowOf(page).waitFor();
    const names = await spaceRowOf(page).getByRole('button').evaluateAll((buttons) => buttons.map((button) => button.getAttribute('aria-label')));
    check('pw_check_view_4: only the view button on the space row', same(names, [t.buildingSpaces.viewTitle]), names.join(' | '));
    check('pw_check_view_4: no add button', await page.getByRole('button', { name: t.buildingSpaces.addButton }).count() === 0);
    const view = await openView(page, t);
    await view.getByText(elevatorFloors[2].title, { exact: true }).waitFor({ timeout: 10000 }).catch(() => {});
    check('pw_check_view_4: view shows the access level and the elevator floors', (await view.innerText()).includes(ACCESS_LEVEL_TITLE)
      && await view.getByText(elevatorFloors[2].title, { exact: true }).isVisible());
    await close();
  }
} else {
  console.log('SKIP  permission checks (GUARDIAN_UI_TEST_PASSWORD not set)');
}

// ---------- en dark and ar: layout ----------
for (const [language, locale, colorScheme] of [['en', 'en-US', 'dark'], ['ar', 'ar-SA', 'light']]) {
  const t = locales[language];
  const s = t.buildingSpaces.formSections;
  const { page, shot, close } = await openSession({ locale, colorScheme });
  await openSpaces(page, t);
  let dialog = await openAdd(page, t);
  await chooseOption(dialog, '#spaceNature', { value: '2' });
  check(`${language}: tab and section titles`, same(await tabNames(dialog), [s.details, s.placement, s.access, s.elevatorFloors])
    && same(await legends(dialog), [s.details, s.reservation]), `${(await tabNames(dialog)).join(' | ')} / ${(await legends(dialog)).join(' | ')}`);
  check(`${language}: no horizontal overflow`, await noHorizontalOverflow(dialog));
  // Two columns: title and number side by side, first field on the reading-start side.
  const sides = await dialog.evaluate(() => {
    const title = document.getElementById('spaceTitle').getBoundingClientRect();
    const number = document.getElementById('spaceNumber').getBoundingClientRect();
    return { sameRow: Math.abs(title.top - number.top) < 2, titleLeft: title.left, numberLeft: number.left, dir: document.documentElement.dir };
  });
  check(`${language}: two columns in reading order`, sides.sameRow && (sides.dir === 'rtl' ? sides.titleLeft > sides.numberLeft : sides.titleLeft < sides.numberLeft),
    JSON.stringify(sides));
  await shot(`space-form-shared-${language}`);
  await dialog.getByRole('button', { name: t.common.cancel }).click();
  await dialog.waitFor({ state: 'hidden' });

  dialog = await openEdit(page, t);
  await openTab(dialog, t, 'elevatorFloors');
  await floorBox(dialog, 1).waitFor();
  check(`${language}: edit elevator tab, saved floors checked, no overflow`, same(await checkedFloors(dialog), floorIds(1, 2))
    && await noHorizontalOverflow(dialog));
  await shot(`space-form-elevator-floors-${language}`);
  await dialog.getByRole('button', { name: t.common.cancel }).click();
  await dialog.waitFor({ state: 'hidden' });

  const view = await openView(page, t);
  await view.getByText(elevatorFloors[2].title, { exact: true }).waitFor({ timeout: 10000 }).catch(() => {});
  check(`${language}: view shows the access level and the elevator floors, no overflow`, (await view.innerText()).includes(ACCESS_LEVEL_TITLE)
    && (await view.innerText()).includes(`${elevatorTitle}:`) && await noHorizontalOverflow(view));
  await shot(`space-view-${language}`);
  await close();
}

// ---------- forms that share FormSection and the form tabs: the new-person page and the unit dialog ----------
{
  const t = locales.fa;
  const { page, shot, close } = await openSession();
  // A person is added on the full page /persons/new (there is no add dialog any more); its first tab holds the titled sections.
  await page.goto(`${BASE_URL}/persons/new`, { waitUntil: 'commit' });
  await page.locator('main fieldset > legend:visible').first().waitFor();
  const personLegends = await page.locator('main fieldset > legend:visible').allInnerTexts();
  const p = t.persons.formSections;
  check('person add: the personal tab titled sections (identity, registration, notes; contact has its own tab)', same(personLegends, [p.identity, p.registration, p.notes]), personLegends.join(' | '));
  await shot('space-form-person-regression');

  const floorLoaded = page.waitForResponse((r) => r.url().includes(`/BuildingFloor/GetById/`));
  await page.goto(`${BASE_URL}/floors/${floorId}`, { waitUntil: 'commit' });
  await floorLoaded;
  await page.getByRole('button', { name: t.buildingUnits.addButton }).click();
  const unitDialog = page.getByRole('dialog');
  await unitDialog.locator('fieldset > legend').first().waitFor();
  const u = t.buildingUnits.formSections;
  check('unit add: same tabs and the guests, details and contact sections', same(await tabNames(unitDialog), [u.details, u.access, u.elevatorFloors, u.visitors])
    && same(await legends(unitDialog), [u.details, u.contact]), (await tabNames(unitDialog)).join(' | '));
  const unitSides = await unitDialog.evaluate(() => {
    const title = document.getElementById('unitTitle').getBoundingClientRect();
    const type = document.getElementById('unitType').getBoundingClientRect();
    return Math.abs(title.top - type.top) < 2;
  });
  check('unit add: still two columns', unitSides);
  // The unit's required fields are checked from another tab the same way.
  await unitDialog.getByRole('tab', { name: u.elevatorFloors }).click();
  await unitDialog.getByRole('button', { name: t.buildingUnits.save }).click();
  await page.waitForTimeout(400);
  check('unit add: empty title, saved from the elevator tab, opens the details tab', await selectedTab(unitDialog) === u.details);
  await shot('space-form-unit-regression');
  await close();
}

// The space owns a unit of the shared test floor; remove it so unit-elevator-floors.mjs can rebuild that floor's units.
await deleteTestSpaces();
sql(`DELETE core.GuardianControllerAccessLevel WHERE Title = '${ACCESS_LEVEL_TITLE}'`);

const failed = results.filter((result) => !result.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
