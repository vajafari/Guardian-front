// Live check of the default access of a space: a parking gets the entrances, the parking and the elevators of its building, a storage
// room the entrances and the elevators (utils/spaceDefaultAccess, the note above the access tabs of the space form).
// - a new space holds that access as soon as its building is chosen (and its floor, for the elevator floors) and follows the building,
//   floor and type until the access is changed by hand; the save sends exactly it;
// - an existing space keeps its access; the button of the note adds the default to it;
// - a type without such a rule gets nothing; en (dark), ar, 360 px; a user without the locations/elevators menus can still save.
// Test data: spaces PW-DEFACC-* (deleted before and after the run).
// Needs: dev server + backend, GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD (admin), GUARDIAN_UI_TEST_PASSWORD (pw_check_edit_4: menu 4
// edit only), optional GUARDIAN_UI_URL / GUARDIAN_API_URL. node tools/ui-check/space-default-access.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { BASE_URL, openSession } from './session.mjs';
import { chooseOption, waitForOptions } from './searchable-select.mjs';

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
const API = process.env.GUARDIAN_API_URL ?? 'https://localhost:44318';
const locales = Object.fromEntries(['fa', 'en', 'ar'].map((language) => [language,
  JSON.parse(readFileSync(new URL(`../../src/i18n/locales/${language}.json`, import.meta.url), 'utf8'))]));
const fa = locales.fa;
const PREFIX = 'PW-DEFACC-';
const results = [];
const pageErrors = [];

function check(name, ok, detail = '') {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`);
}
function sql(query) {
  return execFileSync('sqlcmd', ['-S', '.', '-U', 'sa', '-P', 'master', '-d', 'Guardian', '-C', '-h', '-1', '-W', '-f', '65001',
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
// the kit Button only fades when it is disabled (no native attribute), and ignores the click
const isFaded = (element) => element.className.includes('cursor-not-allowed');
const sameSet = (a, b) => JSON.stringify([...new Set(a)].sort()) === JSON.stringify([...new Set(b)].sort());
async function section(name, body) {
  try {
    await body();
  } catch (error) {
    check(`${name}: finished without an exception`, false, String(error.message).split('\n').slice(0, 3).join(' ⏎ '));
  }
}

// ---------- setup ----------
const { token } = await api('/api/core/Auth/Token', null, { userId: process.env.GUARDIAN_UI_USER, secret: process.env.GUARDIAN_UI_PASSWORD });
async function deleteTestSpaces() {
  for (const id of sql(`SELECT LOWER(CAST(Id AS char(36))) FROM core.BuildingSpace WHERE SpaceNumber LIKE '${PREFIX}%'`).split(/\r?\n/).filter(Boolean)) {
    sql(`DELETE core.BuildingSpaceElevatorFloor WHERE BuildingSpaceId = '${id}'; DELETE core.BuildingSpaceLocation WHERE BuildingSpaceId = '${id}'`);
    await api(`/api/core/BuildingSpace/Delete/${id}`, token, {});
  }
}
await deleteTestSpaces();

const locations = await api('/api/core/Location/GetAll', token);
const elevators = await api('/api/core/Elevator/SearchFullInfo', token, { includeElevatorFloors: true });
const buildings = await api('/api/core/Building/Search', token, {});
const details = new Map();
for (const building of buildings) details.set(building.id, await api(`/api/core/Building/GetById/${building.id}`, token));
const blockB = buildings.find((building) => building.buildingNumber === 2);
const blockA = buildings.find((building) => building.buildingNumber === 1);
const floorOf = (building, number) => details.get(building.id).floorsFullInfo.find((floor) => floor.floorActualNumber === number);
const locationTitle = (id) => locations.find((location) => location.id === id)?.title;

// The check's own reading of the data (the app's rule written again, from the titles of the seeded locations).
const zonesOf = (building) => locations.filter((location) => location.title.includes(building.title));
const entrancesOf = (building) => zonesOf(building).filter((location) => location.title.startsWith('ورودی'));
const parkingOf = (building) => zonesOf(building).filter((location) => location.title.startsWith('پارکینگ'));
const elevatorsOf = (building) => elevators.filter((elevator) => elevator.buildingId === building.id);
const expected = (building, floor, { parking }) => ({
  locationIds: [...new Set([...entrancesOf(building), ...(parking ? parkingOf(building) : [])].map((location) => location.id)
    .concat(elevatorsOf(building).map((elevator) => elevator.locationId)))],
  elevatorFloorIds: elevatorsOf(building).flatMap((elevator) => elevator.elevatorFloors
    .filter((elevatorFloor) => elevatorFloor.actualFloorNumber === floor.floorActualNumber).map((elevatorFloor) => elevatorFloor.id)),
});
const parkingFloorB = floorOf(blockB, -1);
const floor3A = floorOf(blockA, 3);
const parkingB = expected(blockB, parkingFloorB, { parking: true });
const storageA = expected(blockA, floor3A, { parking: false });
console.log(`block B parking floor: ${parkingB.locationIds.map(locationTitle).join(' / ')} | ${parkingB.elevatorFloorIds.length} elevator floors`);
console.log(`block A floor 3 storage: ${storageA.locationIds.map(locationTitle).join(' / ')} | ${storageA.elevatorFloorIds.length} elevator floors`);

// ---------- helpers ----------
const tabOf = (dialog, t, tab) => dialog.getByRole('tab', { name: t.buildingSpaces.formSections[tab], exact: true });
const panel = (dialog, t, tab) => dialog.getByRole('tabpanel', { name: t.buildingSpaces.formSections[tab], exact: true });
const note = (dialog, t, tab) => panel(dialog, t, tab).locator('[data-space-default-access]');
const checkedZones = (dialog) => dialog.locator('#spaceLocations input[type=checkbox]:checked').evaluateAll((boxes) => boxes.map((box) => box.closest('label').innerText.trim()));
const checkedFloorCount = (dialog) => dialog.locator('#spaceElevatorFloors input[type=checkbox]:checked').count();
async function openAdd(page, t) {
  const loaded = page.waitForResponse((r) => r.url().includes('/BuildingSpace/GridView') && r.request().method() === 'GET');
  await page.goto(`${BASE_URL}/building-spaces`, { waitUntil: 'commit' });
  await loaded;
  await page.getByRole('button', { name: t.buildingSpaces.addButton }).click();
  const dialog = page.getByRole('dialog', { name: t.buildingSpaces.addTitle });
  await waitForOptions(dialog, '#spaceBuilding', 2);
  return dialog;
}
async function chooseBuilding(dialog, t, building, floor) {
  await tabOf(dialog, t, 'placement').click();
  await chooseOption(dialog, '#spaceBuilding', { value: building.id });
  if (floor) {
    await waitForOptions(dialog, '#spaceFloor', 1);
    await chooseOption(dialog, '#spaceFloor', { value: floor.id });
  }
}
async function chooseFloor(dialog, t, floor) {
  await tabOf(dialog, t, 'placement').click();
  await chooseOption(dialog, '#spaceFloor', { value: floor.id });
}
async function fillAndSave(page, dialog, t, number, spaceType) {
  await tabOf(dialog, t, 'details').click();
  await dialog.locator('#spaceTitle').fill(`PW default access ${number}`);
  await dialog.locator('#spaceNumber').fill(`${PREFIX}${number}`);
  if (spaceType) await chooseOption(dialog, '#spaceType', { value: String(spaceType) });
  const request = page.waitForRequest((r) => r.url().includes('/BuildingSpace/Add'));
  await dialog.getByRole('button', { name: t.buildingSpaces.save, exact: true }).click();
  const body = (await request).postDataJSON();
  await dialog.waitFor({ state: 'hidden' });
  return body;
}
const sent = (body) => ({
  locationIds: body.buildingSpaceLocations.map((row) => row.locationId.toLowerCase()),
  elevatorFloorIds: body.buildingSpaceElevatorFloors.map((row) => row.elevatorFloorId.toLowerCase()),
});
const lower = (ids) => ids.map((id) => id.toLowerCase());
const dbMap = (number, table, column) => sql(`SELECT LOWER(CAST(m.${column} AS varchar(36))) FROM core.${table} m JOIN core.BuildingSpace s ON s.Id = m.BuildingSpaceId WHERE s.SpaceNumber = '${PREFIX}${number}'`)
  .split(/\r?\n/).filter(Boolean);

const { page, shot, close } = await openSession({});
page.on('pageerror', (error) => pageErrors.push(error.message));
try {
  await section('new parking in block B', async () => {
    const dialog = await openAdd(page, fa);
    await tabOf(dialog, fa, 'access').click();
    check('no building yet: the note asks for the building', (await note(dialog, fa, 'access').innerText()).includes(fa.buildingSpaces.formSections.placement)
      && await checkedZones(dialog).then((zones) => zones.length === 0));
    await chooseBuilding(dialog, fa, blockB, parkingFloorB);
    await tabOf(dialog, fa, 'access').click();
    await page.waitForFunction(() => document.querySelector('[data-space-default-access="applied"]'), null, { timeout: 15000 });
    const zones = await checkedZones(dialog);
    check('parking: the zones ticked are the entrances, the parking and the elevators of the building', sameSet(zones, parkingB.locationIds.map(locationTitle)), zones.join(' / '));
    const noteText = (await note(dialog, fa, 'access').innerText()).replace(/\s+/g, ' ');
    check('the note names the type, the building and what it gives', noteText.includes(fa.buildingSpaces.spaceTypes[1]) && noteText.includes(blockB.title)
      && noteText.includes(fa.buildingSpaces.defaultAccess.parts.parking), noteText.slice(0, 160));
    await shot('space-default-access-parking-fa');
    await tabOf(dialog, fa, 'elevatorFloors').click();
    check('parking: the floor of the space is ticked on every elevator of the building', await checkedFloorCount(dialog) === parkingB.elevatorFloorIds.length, `${await checkedFloorCount(dialog)} / ${parkingB.elevatorFloorIds.length}`);
    const body = await fillAndSave(page, dialog, fa, 'P1');
    check('the save sends exactly that access', sameSet(sent(body).locationIds, parkingB.locationIds) && sameSet(sent(body).elevatorFloorIds, parkingB.elevatorFloorIds));
    check('DB: the same zones and elevator floors are stored', sameSet(dbMap('P1', 'BuildingSpaceLocation', 'LocationId'), lower(parkingB.locationIds))
      && sameSet(dbMap('P1', 'BuildingSpaceElevatorFloor', 'ElevatorFloorId'), lower(parkingB.elevatorFloorIds)));
  });

  await section('new storage in block A', async () => {
    const dialog = await openAdd(page, fa);
    await chooseBuilding(dialog, fa, blockA, floor3A);
    await tabOf(dialog, fa, 'details').click();
    await chooseOption(dialog, '#spaceType', { value: '1' });
    await tabOf(dialog, fa, 'access').click();
    await page.waitForFunction(() => document.querySelector('[data-space-default-access="applied"]'), null, { timeout: 15000 });
    const parkingZones = await checkedZones(dialog);
    const parkingExpected = expected(blockA, floor3A, { parking: true }).locationIds.map(locationTitle);
    check('block A parking: its parking zone and its elevators are ticked', sameSet(parkingZones, parkingExpected), parkingZones.join(' / '));
    check('block A has no entrance zone: the note says what was not found', (await note(dialog, fa, 'access').innerText()).includes(fa.buildingSpaces.defaultAccess.parts.entrances)
      && (await note(dialog, fa, 'access').innerText()).includes('پیدا نشد'), (await note(dialog, fa, 'access').innerText()).replace(/\s+/g, ' ').slice(-160));
    // the type changes → the access follows
    await tabOf(dialog, fa, 'details').click();
    await chooseOption(dialog, '#spaceType', { value: '2' });
    await tabOf(dialog, fa, 'access').click();
    const storageZones = await checkedZones(dialog);
    check('storage room: no parking zone any more, the rest stays', sameSet(storageZones, storageA.locationIds.map(locationTitle)) && storageZones.length < parkingZones.length + 1, storageZones.join(' / '));
    await tabOf(dialog, fa, 'elevatorFloors').click();
    check('storage room: its floor on the elevators of block A', await checkedFloorCount(dialog) === storageA.elevatorFloorIds.length, `${await checkedFloorCount(dialog)} / ${storageA.elevatorFloorIds.length}`);
    const body = await fillAndSave(page, dialog, fa, 'S1', 2);
    check('the save sends the storage room access', sameSet(sent(body).locationIds, storageA.locationIds) && sameSet(sent(body).elevatorFloorIds, storageA.elevatorFloorIds));
    check('DB: stored', sameSet(dbMap('S1', 'BuildingSpaceLocation', 'LocationId'), lower(storageA.locationIds))
      && sameSet(dbMap('S1', 'BuildingSpaceElevatorFloor', 'ElevatorFloorId'), lower(storageA.elevatorFloorIds)));
  });

  await section('a type without a rule, no floor', async () => {
    const dialog = await openAdd(page, fa);
    await tabOf(dialog, fa, 'details').click();
    await chooseOption(dialog, '#spaceType', { value: '3' });
    await chooseBuilding(dialog, fa, blockB, null);
    await tabOf(dialog, fa, 'access').click();
    check('commercial space: no note, nothing ticked', await note(dialog, fa, 'access').count() === 0 && (await checkedZones(dialog)).length === 0);
    await tabOf(dialog, fa, 'details').click();
    await chooseOption(dialog, '#spaceType', { value: '1' });
    await tabOf(dialog, fa, 'access').click();
    check('parking without a floor: the zones are given, the note says no elevator floor is added', sameSet(await checkedZones(dialog), expected(blockB, parkingFloorB, { parking: true }).locationIds.map(locationTitle))
      && (await note(dialog, fa, 'access').innerText()).includes(fa.buildingSpaces.defaultAccess.noFloor));
    await tabOf(dialog, fa, 'elevatorFloors').click();
    check('parking without a floor: no elevator floor ticked', await checkedFloorCount(dialog) === 0);
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
  });

  await section('changed by hand', async () => {
    const dialog = await openAdd(page, fa);
    await chooseBuilding(dialog, fa, blockB, parkingFloorB);
    await tabOf(dialog, fa, 'access').click();
    await page.waitForFunction(() => document.querySelector('[data-space-default-access="applied"]'), null, { timeout: 15000 });
    const firstZone = parkingB.locationIds.map(locationTitle)[0];
    const extraZone = locations.find((location) => !parkingB.locationIds.includes(location.id) && location.title.includes(blockA.title) && location.title.startsWith('پارکینگ'));
    await dialog.locator('#spaceLocations label', { hasText: firstZone }).first().locator('input').uncheck();
    check('unticking a zone ends the automatic access (the button appears)', await note(dialog, fa, 'access').getAttribute('data-space-default-access') === 'available'
      && await panel(dialog, fa, 'access').getByRole('button', { name: fa.buildingSpaces.defaultAccess.apply, exact: true }).isVisible());
    // a change of floor no longer rewrites the access
    await chooseFloor(dialog, fa, floorOf(blockB, -2));
    await tabOf(dialog, fa, 'access').click();
    check('the zones are as the user left them after a floor change', !(await checkedZones(dialog)).includes(firstZone) && (await checkedZones(dialog)).length === parkingB.locationIds.length - 1);
    await tabOf(dialog, fa, 'elevatorFloors').click();
    check('the elevator floors kept the first floor (the user did not touch them, the form kept what it held)', await checkedFloorCount(dialog) === parkingB.elevatorFloorIds.length, `${await checkedFloorCount(dialog)}`);
    // the button adds the default back, keeping the user's own extras
    await tabOf(dialog, fa, 'access').click();
    if (extraZone) {
      // the group of block A is closed (nothing ticked in it): open it to reach its parking zone
      await dialog.locator('#spaceLocations').getByRole('button', { name: fa.locations.expandBranch.replace('{{title}}', blockA.title), exact: true }).click();
      await dialog.locator('#spaceLocations label', { hasText: extraZone.title }).first().locator('input').check();
    }
    await panel(dialog, fa, 'access').getByRole('button', { name: fa.buildingSpaces.defaultAccess.apply, exact: true }).click();
    const zones = await checkedZones(dialog);
    check('the button adds the default zones back and keeps the extra one', parkingB.locationIds.map(locationTitle).every((title) => zones.includes(title)) && (!extraZone || zones.includes(extraZone.title)), zones.join(' / '));
    check('once everything is given the button is off, with the reason', await panel(dialog, fa, 'access').getByRole('button', { name: fa.buildingSpaces.defaultAccess.apply, exact: true }).evaluate(isFaded)
      && (await note(dialog, fa, 'access').innerText()).includes(fa.buildingSpaces.defaultAccess.allGiven));
    await tabOf(dialog, fa, 'elevatorFloors').click();
    check('the floors of floor −2 were added to the first ones (both stay)', await checkedFloorCount(dialog) === parkingB.elevatorFloorIds.length + expected(blockB, floorOf(blockB, -2), { parking: true }).elevatorFloorIds.length, `${await checkedFloorCount(dialog)}`);
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
  });

  await section('an existing space', async () => {
    // an older space: parking in block B with no access at all
    const created = await api('/api/core/BuildingSpace/Add', token, {
      id: crypto.randomUUID(), buildingId: blockB.id, buildingFloorId: parkingFloorB.id, ownerBuildingUnitId: null, spaceType: 1, spaceNature: 1,
      spaceNumber: `${PREFIX}E1`, title: 'PW default access E1', area: null, capacity: null, isChargeable: false, isReservable: false, isMembershipEnabled: false,
      accessLevelId: null, buildingSpaceLocations: [], buildingSpaceElevatorFloors: [], isActive: true, description: null, settingsInJson: null,
    }).catch((error) => { throw error; });
    void created;
    const loaded = page.waitForResponse((r) => r.url().includes('/BuildingSpace/GridView') && r.request().method() === 'GET');
    await page.goto(`${BASE_URL}/building-spaces`, { waitUntil: 'commit' });
    await loaded;
    const filtered = page.waitForResponse((r) => r.url().includes('/BuildingSpace/GridView') && r.request().method() === 'GET');
    const filter = page.getByLabel(fa.gridView.filterColumn.replace('{{column}}', fa.buildingSpaces.fields.spaceNumber), { exact: true });
    await filter.fill(`${PREFIX}E1`);
    await filter.press('Enter');
    await filtered;
    await page.waitForTimeout(300);
    const getById = page.waitForResponse((r) => r.url().includes('/BuildingSpace/GetById/'));
    await page.locator('tr', { hasText: `${PREFIX}E1` }).getByRole('button', { name: fa.buildingSpaces.editTitle }).click();
    await getById;
    const dialog = page.getByRole('dialog', { name: fa.buildingSpaces.editTitle });
    await tabOf(dialog, fa, 'access').click();
    await page.waitForTimeout(600);
    check('editing keeps the access of the space (none) and offers the default', (await checkedZones(dialog)).length === 0
      && await note(dialog, fa, 'access').getAttribute('data-space-default-access') === 'available');
    await panel(dialog, fa, 'access').getByRole('button', { name: fa.buildingSpaces.defaultAccess.apply, exact: true }).click();
    check('the button gives the default zones', sameSet(await checkedZones(dialog), parkingB.locationIds.map(locationTitle)));
    const update = page.waitForRequest((r) => r.url().includes('/BuildingSpace/Update'));
    await dialog.getByRole('button', { name: fa.buildingSpaces.save, exact: true }).click();
    const body = (await update).postDataJSON();
    await dialog.waitFor({ state: 'hidden' });
    check('the save sends the default access', sameSet(sent(body).locationIds, parkingB.locationIds) && sameSet(sent(body).elevatorFloorIds, parkingB.elevatorFloorIds));
    check('DB: stored for the existing space', sameSet(dbMap('E1', 'BuildingSpaceLocation', 'LocationId'), lower(parkingB.locationIds))
      && sameSet(dbMap('E1', 'BuildingSpaceElevatorFloor', 'ElevatorFloorId'), lower(parkingB.elevatorFloorIds)));
    // reopened: all given → the button is off
    const again = page.waitForResponse((r) => r.url().includes('/BuildingSpace/GetById/'));
    await page.locator('tr', { hasText: `${PREFIX}E1` }).getByRole('button', { name: fa.buildingSpaces.editTitle }).click();
    await again;
    const reopened = page.getByRole('dialog', { name: fa.buildingSpaces.editTitle });
    await tabOf(reopened, fa, 'access').click();
    await page.waitForTimeout(600);
    const reopenedZones = await checkedZones(reopened);
    check('reopened: the saved access is shown and nothing is left to add', sameSet(reopenedZones, parkingB.locationIds.map(locationTitle))
      && await panel(reopened, fa, 'access').getByRole('button', { name: fa.buildingSpaces.defaultAccess.apply, exact: true }).evaluate(isFaded),
      `${reopenedZones.join(' / ')} | disabled ${await panel(reopened, fa, 'access').getByRole('button', { name: fa.buildingSpaces.defaultAccess.apply, exact: true }).evaluate(isFaded).catch((e) => e.message.slice(0, 40))}`);
    await page.keyboard.press('Escape');
    await reopened.waitFor({ state: 'hidden' });
  });

  // ===================================================================== languages and a narrow window
  for (const [language, colorScheme] of [['en', 'dark'], ['ar', 'light']]) {
    await section(`default access ${language}`, async () => {
      const t = locales[language];
      const session = await openSession({ locale: language === 'ar' ? 'ar-SA' : 'en-US', colorScheme });
      session.page.on('pageerror', (error) => pageErrors.push(error.message));
      try {
        await session.page.evaluate((lang) => localStorage.setItem('i18nextLng', lang), language);
        const dialog = await openAdd(session.page, t);
        await chooseBuilding(dialog, t, blockB, parkingFloorB);
        await tabOf(dialog, t, 'access').click();
        await session.page.waitForFunction(() => document.querySelector('[data-space-default-access="applied"]'), null, { timeout: 15000 });
        const text = (await note(dialog, t, 'access').innerText()).replace(/\s+/g, ' ');
        const panelText = (await panel(dialog, t, 'access').innerText()).replace(/\s+/g, ' ');
        check(`${language}: the note is translated (title with the type, building, parts, counts)`, panelText.includes(t.buildingSpaces.defaultAccess.title.replace('{{type}}', t.buildingSpaces.spaceTypes[1]))
          && text.includes(blockB.title) && text.includes(t.buildingSpaces.defaultAccess.parts.parking) && /\d/.test(text), text.slice(0, 140));
        check(`${language}: no «{{» left over`, !text.includes('{{'));
        await session.shot(`space-default-access-${language}`);
        check(`${language}: the dialog fits (no sideways scroll)`, await session.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)
          && await panel(dialog, t, 'access').evaluate((element) => element.scrollWidth <= element.clientWidth + 1));
        await session.page.keyboard.press('Escape');
      } finally {
        await session.close();
      }
    });
  }
  await section('default access narrow', async () => {
    const session = await openSession({});
    session.page.on('pageerror', (error) => pageErrors.push(error.message));
    try {
      await session.page.setViewportSize({ width: 360, height: 720 });
      const dialog = await openAdd(session.page, fa);
      await chooseBuilding(dialog, fa, blockB, parkingFloorB);
      await tabOf(dialog, fa, 'access').click();
      await session.page.waitForFunction(() => document.querySelector('[data-space-default-access="applied"]'), null, { timeout: 15000 });
      check('360 px: the note and the zones fit the dialog', await session.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)
        && await panel(dialog, fa, 'access').evaluate((element) => element.scrollWidth <= element.clientWidth + 1));
      await session.shot('space-default-access-narrow');
    } finally {
      await session.close();
    }
  });

  // ===================================================================== a user who cannot read the locations or the elevators
  await section('limited user', async () => {
    const password = process.env.GUARDIAN_UI_TEST_PASSWORD;
    if (!password) {
      check('limited user (skipped: no GUARDIAN_UI_TEST_PASSWORD)', true);
      return;
    }
    const session = await openSession({ user: 'pw_check_edit_4', password });
    session.page.on('pageerror', (error) => pageErrors.push(error.message));
    try {
      const dialog = await openAdd(session.page, fa);
      await chooseBuilding(dialog, fa, blockB, parkingFloorB);
      await session.page.waitForTimeout(1500);
      await tabOf(dialog, fa, 'access').click();
      const text = (await note(dialog, fa, 'access').innerText()).replace(/\s+/g, ' ');
      const elevatorsUnreadable = fa.buildingSpaces.defaultAccess.unreadable.replace('{{parts}}', fa.buildingSpaces.defaultAccess.parts.elevators);
      check('a user without the elevators menu: the note says the elevators could not be read (not «not found»), nothing hangs',
        text.includes(elevatorsUnreadable) && !text.includes(fa.buildingSpaces.defaultAccess.missing.split('{{parts}}')[0]), text.slice(0, 400));
      const body = await fillAndSave(session.page, dialog, fa, 'L1');
      check('and the space is saved (with the access this user can read)', Array.isArray(body.buildingSpaceLocations), `${body.buildingSpaceLocations.length} zones, ${body.buildingSpaceElevatorFloors.length} floors`);
    } finally {
      await session.close();
    }
  });

  // ===================================================================== the lists the default is made from fail or come late
  await section('failed and slow lists', async () => {
    const session = await openSession();
    session.page.on('pageerror', (error) => pageErrors.push(error.message));
    try {
      // The locations cannot be read: no entrance / parking / elevator zone is given (a zone the user cannot see is never sent), the
      // elevator floors still are, and the note says so instead of «not found».
      await session.page.route('**/api/core/Location/GetAll', (route) => route.fulfill({
        status: 500, contentType: 'application/json', body: JSON.stringify({ errorCodes: [1], additionalInfo: '', stackTrace: '' }),
      }));
      const dialog = await openAdd(session.page, fa);
      await chooseBuilding(dialog, fa, blockB, parkingFloorB);
      await session.page.waitForTimeout(1500);
      await tabOf(dialog, fa, 'access').click();
      const text = (await note(dialog, fa, 'access').innerText()).replace(/\s+/g, ' ');
      const zonesUnreadable = fa.buildingSpaces.defaultAccess.unreadable.replace('{{parts}}',
        new Intl.ListFormat('fa', { style: 'long', type: 'conjunction' }).format([fa.buildingSpaces.defaultAccess.parts.entrances, fa.buildingSpaces.defaultAccess.parts.parking]));
      check('locations list failed: the note says entrances and parking could not be read', text.includes(zonesUnreadable), text.slice(0, 400));
      check('locations list failed: they are not reported as «not found»', !text.includes(fa.buildingSpaces.defaultAccess.missing.split('{{parts}}')[0]), text.slice(0, 200));
      const body = await fillAndSave(session.page, dialog, fa, 'F1');
      check('locations list failed: no zone is sent, the elevator floors of the floor still are',
        body.buildingSpaceLocations.length === 0 && body.buildingSpaceElevatorFloors.length > 0,
        `${body.buildingSpaceLocations.length} zones, ${body.buildingSpaceElevatorFloors.length} floors`);
      await session.page.unroute('**/api/core/Location/GetAll');

      // The elevators come late: the access controls stay inert and the save waits until the default is complete.
      await session.page.route('**/api/core/Elevator/SearchFullInfo', async (route) => {
        await new Promise((resolve) => setTimeout(resolve, 3500));
        await route.continue();
      });
      const slow = await openAdd(session.page, fa);
      await chooseBuilding(slow, fa, blockB, parkingFloorB);
      await tabOf(slow, fa, 'access').click();
      const frozen = await slow.locator('#spaceLocations').evaluate((element) => Boolean(element.closest('[inert]')));
      check('elevators still loading: the access controls are inert', frozen);
      await session.page.waitForFunction(() => !document.querySelector('[role="tabpanel"] [inert]'), null, { timeout: 15000 });
      check('elevators loaded: the access controls work again', !await slow.locator('#spaceLocations').evaluate((element) => Boolean(element.closest('[inert]'))));
      const slowBody = await fillAndSave(session.page, slow, fa, 'F2');
      check('elevators came late: the save carries the complete default (zones and elevator floors)',
        slowBody.buildingSpaceLocations.length > 0 && slowBody.buildingSpaceElevatorFloors.length > 0,
        `${slowBody.buildingSpaceLocations.length} zones, ${slowBody.buildingSpaceElevatorFloors.length} floors`);
    } finally {
      await session.close();
    }
  });
} finally {
  await close();
  await deleteTestSpaces();
}

check('no page errors', pageErrors.length === 0, pageErrors.slice(0, 3).join(' | '));
const failed = results.filter((result) => !result.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exitCode = failed.length ? 1 : 0;
