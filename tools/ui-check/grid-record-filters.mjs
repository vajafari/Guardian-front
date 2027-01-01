// Live check of the list filters of the columns that show a building, a floor, a unit, a door, a device, a camera, a video recorder, an elevator or a
// parking (utils/recordFilters, hooks/useFilterRecords): in every grid such a column is chosen from a list and not typed. The list offers the
// records of all rows, the grid compares their ids, and two choices bring the rows of both with one query. How the list itself works:
// `grid-multiselect-filter.mjs`. The devices grid and the reader picker: `device-grid-filters.mjs`.
// The parts run at the same time, each in a browser of its own:
// - the pages (`GRIDS`), in four parts;
// - the grids whose rows are in the browser: the door access report and the table of the traffic monitoring;
// - the pickers inside a form (units and spaces of a contract, cameras and elevators of a door, park place groups of a car): Enter and Escape in a
//   list do nothing to the picker and the form;
// - lists that cannot be read;
// - with GUARDIAN_UI_TEST_PASSWORD, the menus: a user who has only one menu of a page (`setup-permission-users.mjs` with the codes of `GRIDS`) may read
//   everything that the page asks for.
// Nothing is saved: the page gets an empty user profile, so that every column is shown, and does not save another one. The check reads the rows that
// the database has and names the columns that it could not cover, because no row has a value there.
// Needs GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD (admin). node tools/ui-check/grid-record-filters.mjs
import { browserPart } from './session.mjs';
import { createResults, fill, fitsSideways, formReady, locales, openTab, sameIds, signIn } from './access-world.mjs';
import { openPicker, selectableOnly } from './equipment-picker-helpers.mjs';
import { applyFilter, clearFilter, closeFilter, filterOptions, filterSummary, filterTrigger, openFilter, tickOptions } from './multiselect-filter-helpers.mjs';
import { pickerDialog } from './person-picker-helpers.mjs';
import { chooseOption, waitForOptions } from './searchable-select.mjs';
import { ALL_FIELDS, dataOf, readLatest } from './traffic-helpers.mjs';

const results = createResults();
const { check, finish } = results;
const t = locales.fa;
const json = JSON.stringify;
const api = await signIn();
const labelOf = (header) => fill(t.gridView.filterColumn, { column: header });
/** The columns that no row of the database fills. */
const uncovered = [];

const { buildingDoors: { fields: door }, cameras: { fields: camera }, attendanceReports: { fields: report }, buildingSpaces: { fields: space } } = t;
const participants = t.surveys.participants.columns;
const place = [[t.installPlace.building, 'BuildingId'], [t.installPlace.floor, 'BuildingFloorId']];
const surveys = (await api('/api/core/Survey/GridViewData?C=&S=&P=1&I=100')).rows;
/** The survey that most places answered. */
const survey = [...surveys].sort((first, second) => second.ParticipantCount - first.ParticipantCount)[0];

/**
 * Every page with such columns, in the four parts that run at the same time: the address of its grid, the menus that may read it, and each column with
 * the id that its list compares. A third value is for the rows that do not have this id: `idOf` finds it, `title` names the column with the title of
 * the record, and `anyOf` the one with the titles of several records (such a list finds the rows that have one of the chosen records). `fixed` is the
 * filter that the page itself always sends.
 */
const GRIDS = [
  [
    { path: '/doors', grid: 'core/BuildingDoor/GridViewData', menus: [1000, 2065], lists: [[door.board, 'DeviceId'], [door.elevator, 'ElevatorId'],
      [door.parking, 'ParkingId'], [door.readerDevice, 'ReaderDeviceId'], [door.readerCamera, 'ReaderCameraId'], ...place] },
    { path: '/cameras', grid: 'core/Camera/GridViewData', menus: [1001], lists: [...place, [camera.door, 'DoorId'], [camera.networkVideoRecorder, 'NetworkVideoRecorderId']] },
    { path: '/elevators', grid: 'core/Elevator/GridViewData', menus: [2105], lists: [[t.elevators.fields.building, 'BuildingId']] },
  ],
  [
    { path: '/building-units', grid: 'core/BuildingUnit/GridView', menus: [4], lists: [[t.buildingUnits.fields.building, 'BuildingId'], [t.buildingUnits.fields.buildingFloor, 'BuildingFloorId']] },
    { path: '/building-spaces', grid: 'core/BuildingSpace/GridView', menus: [4], lists: [[space.building, 'BuildingId'], [space.buildingFloor, 'BuildingFloorId'], [space.ownerBuildingUnit, 'OwnerBuildingUnitId']] },
    { path: '/contracts', grid: 'core/Contract/GridView', menus: [4], lists: [[t.contracts.fields.building, 'BuildingId']] },
    { path: '/parkings', grid: 'core/Parking/GridViewData', menus: [4001], lists: [[t.parkings.fields.building, 'BuildingId']] },
    { path: '/fin/payrolls', grid: 'fin/Payroll/GridView', menus: [8009], lists: [[t.payrolls.fields.building, 'BuildingId']] },
  ],
  [
    { path: '/attendance', grid: 'core/Attendance/GridViewData', menus: [10001, 2101], lists: [[report.building, 'BuildingId'], [report.device, 'DeviceId'], [report.door, 'DoorId']] },
    { path: '/attendance/invalid', grid: 'core/Attendance/GridViewInvalidAttendance', menus: [10062], lists: [[report.building, 'BuildingId'], [report.door, 'DoorId']] },
    { path: '/attendance/parking', grid: 'core/Attendance/GridViewParkingAttendance', menus: [10060, 4004], lists: [[report.parking, 'ParkingId'], [report.building, 'BuildingId', { title: 'BuildingTitle' }]] },
    { path: '/attendance/cars-in-parking', grid: 'core/Attendance/GridViewCarsInParking', menus: [10061], lists: [[report.parking, 'ParkingId'], [report.building, 'BuildingId', { title: 'BuildingTitle' }]] },
    { path: '/device-log-report', grid: 'core/DeviceLog/GridViewData', menus: [10021, 1000], lists: [[report.building, 'BuildingId'], [report.door, 'DoorId'], [report.device, 'DeviceId']] },
  ],
  [
    { path: '/surveys', grid: 'core/Survey/GridViewData', menus: [11000], lists: [[t.surveys.columns.buildings, 'SurveyBuildings', { anyOf: 'BuildingTitles' }]] },
    ...(survey ? [
      { path: `/surveys/${survey.Id}/participants`, grid: `core/Survey/ParticipationGridViewData/${survey.Id}`, menus: [11000], panel: '#surveyParticipants-panel-answered',
        lists: [[participants.building, 'BuildingId'], [participants.floor, 'BuildingFloorId', { title: 'FloorTitle' }],
          [participants.place, 'PlaceId', { idOf: (row) => row.BuildingUnitId || row.BuildingSpaceId }]] },
      { path: `/surveys/${survey.Id}/participants`, grid: `core/Survey/NonRespondentGridViewData/${survey.Id}`, menus: [11000], panel: '#surveyParticipants-panel-notAnswered',
        tab: t.surveys.participants.tabs.notAnswered, lists: [[participants.building, 'BuildingId'], [participants.floor, 'BuildingFloorId', { title: 'FloorTitle' }], [participants.place, 'PlaceId']] },
    ] : []),
    { path: '/visitor-forms', grid: 'core/VisitorForm/GridViewData', menus: [3004], lists: [[t.visitorForms.fields.building, 'BuildingId'],
      [t.visitorForms.fields.place, 'PlaceId', { idOf: (row) => row.BuildingUnitId || row.BuildingSpaceId }]] },
    { path: '/visitor-form-approvals', grid: 'core/VisitorForm/GridViewData', fixed: 'αStatus=1¤1', menus: [3005], lists: [[t.visitorForms.fields.building, 'BuildingId'],
      [t.visitorForms.fields.place, 'PlaceId', { idOf: (row) => row.BuildingUnitId || row.BuildingSpaceId }]] },
    { path: '/temp-access-persons', grid: 'core/GuardianControllerTempAccessPerson/GridViewData', menus: [2066], lists: [[t.countingDoors.doors, 'CountingDoors', { anyOf: 'CountingDoorTitles' }]] },
  ],
];
const titleOf = ({ path, tab }) => `${path.replace(survey?.Id ?? '', '…')}${tab ? ` (${tab})` : ''}`;
/** What each page asks the server for, for the part of the menus: [{ path, body }]. */
const callsOf = new Map();

/** Gives the page this profile and not the one of the user. In an empty one every grid shows all its columns. Nothing that the check does is saved. */
async function withProfile(page, profile = []) {
  await page.route('**/api/core/UserProfile/GetAll*', (route) => route.fulfill({ json: profile }));
  await page.route('**/api/core/UserProfile/Save*', (route) => route.fulfill({ json: null }));
}

/** The title of the record itself in the text of a choice: «درب ورودی — برج مرکزی» is the door «درب ورودی». */
const nameIn = (text) => text.split(' — ')[0];

/** Opens a list and waits for its choices; without a choice it is the empty list after five seconds. */
async function openedList(scope, label) {
  const panel = await openFilter(scope, label);
  await panel.locator('input[type=checkbox]').first().waitFor({ timeout: 5000 }).catch(() => {});
  return panel;
}

/** Goes to a page without loading the application again, which takes most of the time on the dev server. */
const goTo = (page, path) => page.evaluate((address) => {
  history.pushState(null, '', address);
  window.dispatchEvent(new PopStateEvent('popstate'));
}, path);

async function checkGrid(page, definition) {
  const { path, grid, lists, fixed = '', panel: panelSelector, tab } = definition;
  const calls = [];
  const requests = [];
  const collect = (request) => {
    if (!request.url().includes('/api/') || request.method() === 'OPTIONS') return;
    const { pathname, search } = new URL(request.url());
    // `Survey/MySearch` is the home page's: its answer may still be on the way when the first page of a part opens.
    if (!/\/(UserProfile|Account|Notification\w*|GeneralInfo|Auth)\/|\/Survey\/MySearch$/u.test(pathname)) calls.push({ path: `${pathname}${search}`, body: request.postData() });
    if (pathname === `/api/${grid}`) requests.push(new URL(request.url()).searchParams.get('C'));
  };
  page.on('request', collect);
  const scope = page.locator(panelSelector ?? 'main');
  /** Does something that makes the grid read its rows, and answers how many it has then. */
  const totalAfter = async (action) => {
    const [response] = await Promise.all([
      page.waitForResponse((answer) => new URL(answer.url()).pathname === `/api/${grid}` && answer.request().method() === 'GET', { timeout: 30_000 }), action(),
    ]);
    return (await response.json()).totalRows;
  };
  // The page before this one stays until the new one is there, and only then the new grid reads its rows.
  await totalAfter(async () => {
    await goTo(page, path);
    if (tab) await page.getByRole('tab', { name: tab, exact: true }).click();
  });
  await filterTrigger(scope, labelOf(lists[0][0])).waitFor();
  const { rows } = await api(`/api/${grid}?C=${encodeURIComponent(fixed)}&S=&P=1&I=500`);
  const totalOf = async (property, id) => (await api(`/api/${grid}?C=${encodeURIComponent(`${fixed}α${property}=${id}¤1`)}&S=&P=1&I=1`)).totalRows;

  for (const [header, property, where = {}] of lists) {
    const name = `${titleOf(definition)}, «${header}»`;
    const label = labelOf(header);
    const list = await openedList(scope, label);
    const options = await filterOptions(scope, label);
    const isTyped = await scope.getByRole('textbox', { name: label, exact: true }).count() > 0;
    const titles = where.title ?? where.anyOf;
    /** The ids of the records that the rows have, or their titles when the rows do not have the ids. */
    const used = [...new Set(rows.flatMap((row) => (titles ? row[titles] : (where.idOf?.(row) ?? row[property])) || []))];
    if (options.length === 0) {
      await openFilter(scope, label);
      check(`${name}: a list, which says that there is nothing to choose`, !isTyped && used.length === 0 && await list.getByText(t.gridView.noOptions).isVisible(), `${used.length} records in the rows`);
      await closeFilter(scope, label);
      uncovered.push(name);
      continue;
    }
    const offered = new Set(options.map(({ value }) => value.toLowerCase()));
    const missing = used.filter((record) => !(titles ? options.some(({ text }) => record.includes(nameIn(text)) || text.includes(record)) : offered.has(record.toLowerCase())));
    check(`${name}: a list with the records of the rows, each once`, !isTyped && offered.size === options.length && missing.length === 0,
      `${options.length} choices, missing ${missing.length} of ${used.length}`);

    let chosen;
    let expected;
    if (where.anyOf) {
      chosen = options.filter(({ text }) => rows.some((row) => row[titles]?.includes(nameIn(text)))).slice(0, 2);
      expected = rows.filter((row) => chosen.some(({ text }) => row[titles]?.includes(nameIn(text)))).length;
    } else {
      const candidates = titles ? options.filter(({ text }) => used.some((title) => text.includes(title))).slice(0, 12).map(({ value }) => value) : used.slice(0, 2);
      const totals = await Promise.all(candidates.map(async (id) => ({ value: id, total: await totalOf(property, id) })));
      chosen = totals.filter(({ total }) => total > 0).slice(0, 2);
      expected = chosen.reduce((sum, { total }) => sum + total, 0);
    }
    if (chosen.length === 0) {
      uncovered.push(name);
      continue;
    }
    const ids = chosen.map(({ value }) => value);
    requests.length = 0;
    await openedList(scope, label);
    await tickOptions(list, ({ value }) => ids.some((id) => sameIds([id], [value])));
    const totalRows = await totalAfter(() => applyFilter(scope, label));
    const [, sent = '', operator] = requests[0]?.match(new RegExp(`α${property}=([^¤]+)¤(\\d+)`, 'u')) ?? [];
    check(`${name}: ${ids.length === 1 ? 'a choice brings its' : 'two choices bring their'} rows with one query of ids`, requests.length === 1 && sameIds(sent.split(','), ids)
      && operator === (where.anyOf ? '19' : '3') && totalRows === expected && await filterSummary(scope, label) === fill(t.gridView.chosenCount, { count: ids.length }),
      `${requests.length} request(s) ${requests[0]}; ${totalRows} rows, expected ${expected}; «${await filterSummary(scope, label)}»`);
    await totalAfter(() => clearFilter(scope, label));
  }
  page.off('request', collect);
  callsOf.set(definition, calls.filter(({ path: address }, index) => calls.findIndex((call) => call.path === address) === index));
}

const pagesPart = (definitions) => async ({ page }) => {
  await withProfile(page);
  for (const definition of definitions) await checkGrid(page, definition);
};

/** The number of rows that a grid in the browser says it has («ردیف ۱ تا ۱۵ از ۵۷»). */
async function localTotal(scope) {
  const footer = scope.locator('.grid-view-row-range');
  if (!await footer.count()) return 0;
  return Number((await footer.innerText()).replace(/[۰-۹]/gu, (digit) => String(digit.charCodeAt(0) - 0x06f0)).replace(/[٬,]/gu, '').match(/\d+/gu).at(-1));
}

/** The lists of a grid whose rows are in the browser: they offer the records of the rows, and a choice shows its rows without the request `reading`. */
async function checkLocalGrid(page, name, rows, reading, lists) {
  const scope = page.locator('main');
  const requests = [];
  page.on('request', (request) => { if (request.url().includes(reading) && request.method() !== 'OPTIONS') requests.push(request.url()); });
  await filterTrigger(scope, labelOf(lists[0][0])).waitFor();
  await page.locator('tr.grid-view-row').nth(1).waitFor();
  requests.length = 0;
  for (const [header, idName] of lists) {
    const label = labelOf(header);
    const ids = [...new Set(rows.map((row) => row[idName]).filter(Boolean))];
    const options = (await openedList(scope, label), await filterOptions(scope, label));
    check(`${name}, «${header}»: a list with the records of its rows`, sameIds(options.map(({ value }) => value), ids), `${options.length} choices for ${ids.length} records`);
    if (ids.length === 0) {
      uncovered.push(`${name}, «${header}»`);
      continue;
    }
    const list = await openFilter(scope, label);
    await tickOptions(list, ({ value }) => sameIds([value], [ids[0]]));
    await applyFilter(scope, label);
    await page.waitForTimeout(200);
    const expected = rows.filter((row) => row[idName] === ids[0]).length;
    check(`${name}, «${header}»: a choice shows its rows`, await localTotal(scope) === expected, `${await localTotal(scope)} rows, expected ${expected}`);
    await clearFilter(scope, label);
    await page.waitForTimeout(200);
  }
  check(`${name}: the browser filters by itself`, requests.length === 0, requests.join(' | '));
}

async function doorAccessPart({ page }) {
  await withProfile(page);
  await goTo(page, '/door-access-report');
  await page.getByRole('button', { name: t.doorAccessReport.runButton, exact: true }).click();
  const { door: doorHeader, board } = t.doorAccessReport.columns;
  await checkLocalGrid(page, 'door access report', await api('/api/core/Person/DoorAccessReport', {}), 'Person/DoorAccessReport', [[doorHeader, 'doorId'], [board, 'deviceId']]);
}

/** The table with every field, so that the device and the camera of a traffic are there too. */
async function trafficTablePart({ page }) {
  const fields = ALL_FIELDS.map((propertyName, sortNumber) => ({ propertyName, sortNumber, visibility: true }));
  await withProfile(page, [{ settingCode: 2, settingValue: json({ monitoringSettings: { 2: { view: 'table', rowsData: fields } } }) }]);
  const rows = (await readLatest(api)).map(dataOf).map(({ doorInfo, buildingInfo, deviceInfo, cameraInfo }) => ({
    doorId: doorInfo?.doorId, buildingId: buildingInfo?.buildingId, deviceId: deviceInfo?.deviceId, cameraId: cameraInfo?.cameraId,
  }));
  await goTo(page, '/traffic-monitoring');
  // The page reads the traffics once more as soon as it is live.
  await page.getByText(t.trafficMonitoring.live.live, { exact: true }).waitFor({ timeout: 30000 });
  await page.waitForTimeout(1000);
  await checkLocalGrid(page, 'traffic monitoring', rows, 'GetLatestRecordsForMonitoring', [[report.door, 'doorId'], [report.building, 'buildingId'], [report.device, 'deviceId'], [report.camera, 'cameraId']]);
}

/** Enter in a list applies the ticks and Escape closes the list: the picker and the form around it stay open and nothing is saved. */
async function checkListInDialog(page, form, picker, label, name) {
  const saves = [];
  const collect = (request) => { if (request.method() === 'POST' && /\/(Add|Update|Save|AddPersonCar|UpdatePersonCar)(\/|$)/u.test(new URL(request.url()).pathname)) saves.push(request.url()); };
  page.on('request', collect);
  const list = await openedList(picker, label);
  check(`${name}: the list opens inside the picker and the screen`, await list.evaluate((element) => {
    const { left, right, top, bottom } = element.getBoundingClientRect();
    return Boolean(element.closest('.dialog-content')) && left >= 0 && right <= window.innerWidth + 1 && top >= 0 && bottom <= window.innerHeight + 1;
  }) && await fitsSideways(list));
  await list.locator('input[type=checkbox]').first().check();
  await closeFilter(picker, label);
  check(`${name}: Escape closes only the list`, await picker.isVisible() && await form.isVisible() && await filterSummary(picker, label) === t.gridView.allValues);
  await openedList(picker, label);
  await list.locator('input[type=checkbox]').first().check();
  await applyFilter(picker, label);
  await page.waitForTimeout(400);
  check(`${name}: Enter filters and neither confirms the picker nor saves the form`, await picker.isVisible() && await form.isVisible() && saves.length === 0
    && await filterSummary(picker, label) === fill(t.gridView.chosenCount, { count: 1 }), saves.join(' | '));
  page.off('request', collect);
}

async function pickersPart({ page, shot }) {
  await withProfile(page);
  const cancel = async (dialog) => { await dialog.getByRole('button', { name: t.common.cancel, exact: true }).last().click(); await dialog.waitFor({ state: 'detached' }); };
  const buildings = await api('/api/core/Building/Search', { includeFloorsFullInfo: true, includeUnitsFullInfo: true });
  const building = buildings.sort((first, second) => second.floorsFullInfo.length - first.floorsFullInfo.length)[0];
  const floors = building.floorsFullInfo.map(({ title }) => title);

  // The units and the spaces of a contract: only the floors of the chosen building, so their names do not have to say the building.
  await goTo(page, '/contracts');
  await page.getByRole('button', { name: t.contracts.addButton }).click();
  const contract = page.getByRole('dialog').filter({ has: page.locator('#contractTitle') });
  await waitForOptions(contract, '#contractBuilding', 1);
  await chooseOption(contract, '#contractBuilding', { value: building.id });
  const units = await openPicker(contract.locator('#contractTarget'), t.buildingPlacePicker.unitTitle);
  await openedList(units, labelOf(t.buildingUnits.fields.buildingFloor));
  const offered = (await filterOptions(units, labelOf(t.buildingUnits.fields.buildingFloor))).map(({ text }) => text);
  check('unit picker of a contract: the floors of the chosen building without its name', json([...offered].sort()) === json([...floors].sort()), offered.join(' | '));
  check('unit picker of a contract: no building column', await filterTrigger(units, labelOf(t.buildingUnits.fields.building)).count() === 0);
  await checkListInDialog(page, contract, units, labelOf(t.buildingUnits.fields.buildingFloor), 'unit picker of a contract');
  await shot('record-filters-unit-picker-fa');
  await cancel(units);
  await cancel(contract);

  // The camera and the elevator of a door.
  await goTo(page, '/doors');
  await page.getByRole('button', { name: t.buildingDoors.addButton }).click();
  const doorForm = page.getByRole('dialog', { name: t.buildingDoors.addTitle });
  await formReady(doorForm);
  for (const [usage, field, title, kind] of [['3', '#doorReaderCamera', door.readerCamera, 'camera'], ['2', '#doorElevator', door.elevator, 'elevator']]) {
    await chooseOption(doorForm, '#doorUsage', { value: usage });
    await doorForm.locator(field).click();
    const picker = pickerDialog(page, title);
    await picker.waitFor();
    await page.waitForTimeout(400);
    if (await selectableOnly(picker, t).count()) await selectableOnly(picker, t).uncheck();
    if (await picker.locator('tr.grid-view-row').count() === 0) uncovered.push(`${kind} picker of a door`);
    else await checkListInDialog(page, doorForm, picker, labelOf(kind === 'camera' ? t.installPlace.building : t.elevators.fields.building), `${kind} picker of a door`);
    if (kind === 'camera') await shot('record-filters-camera-picker-fa');
    await cancel(picker);
  }
  await page.keyboard.press('Escape');
  await doorForm.waitFor({ state: 'detached' });

  // The park place groups of a car.
  const groups = (await api('/api/core/ParkPlaceGroup/GridViewData?C=&S=&P=1&I=500')).rows;
  await goTo(page, '/cars');
  await page.getByRole('button', { name: t.cars.addButton }).click();
  const car = page.getByRole('dialog').filter({ has: page.locator('#carTitle') });
  await openTab(car, t.cars.formSections.traffic);
  await car.locator('#carParkPlaceGroups').click();
  const groupPicker = pickerDialog(page, t.cars.fields.parkPlaceGroups);
  await groupPicker.waitFor();
  const parkings = await api('/api/core/Parking/GetAll');
  const parkingLabel = labelOf(t.parkPlaceGroups.fields.parking);
  await openedList(groupPicker, parkingLabel);
  check('park place groups of a car: every parking with its building', sameIds((await filterOptions(groupPicker, parkingLabel)).map(({ value }) => value), parkings.map(({ id }) => id)));
  if (groups.length === 0) uncovered.push('park place groups of a car');
  else {
    await checkListInDialog(page, car, groupPicker, parkingLabel, 'park place groups of a car');
    const [first] = await filterOptions(groupPicker, parkingLabel);
    check('park place groups of a car: only the groups of the chosen parking', await localTotal(groupPicker) === groups.filter((row) => sameIds([row.ParkingId], [first.value])).length, String(await localTotal(groupPicker)));
  }
}

/** The records of the lists cannot be read: the lists are empty and say so, and the grid still has its rows. */
async function failedListsPart({ page }) {
  await withProfile(page);
  for (const path of ['Building/Search', 'BuildingDoor/SearchFullInfo', 'Device/GetAllWithoutPassword']) await page.route(`**/api/core/${path}`, (route) => route.abort());
  await goTo(page, '/attendance');
  await page.locator('tr.grid-view-row').first().waitFor();
  const empty = [];
  for (const header of [report.building, report.device, report.door]) {
    const list = await openFilter(page, labelOf(header));
    empty.push(await list.getByText(t.gridView.noOptions).isVisible() && await list.locator('input[type=checkbox]').count() === 0);
    await page.keyboard.press('Enter');
    await list.waitFor({ state: 'hidden' });
  }
  check('lists that cannot be read are empty and say so, and the grid has its rows', empty.every(Boolean) && await page.locator('tr.grid-view-row').count() > 1, json(empty));
}

/** Every request of a page, sent again as a user who has only one of the menus of the page. */
async function menusPart(password) {
  for (const [definition, calls] of callsOf) {
    for (const code of definition.menus) {
      const limited = await signIn(`pw_view_${code}`, password).catch((error) => error);
      if (limited instanceof Error) {
        check(`${titleOf(definition)}: a user who has only the menu ${code} signs in`, false, limited.message);
        continue;
      }
      const answers = await Promise.all(calls.map(({ path, body }) => limited(path, body ? JSON.parse(body) : undefined).then(() => null, (error) => `${path.split('?')[0]} ${error.status}`)));
      const refused = answers.filter(Boolean);
      check(`${titleOf(definition)}: the menu ${code} alone is enough for the page and its lists`, refused.length === 0, refused.join(' | '));
    }
  }
}

await Promise.all(GRIDS.map((definitions, index) => browserPart(results, `pages ${index + 1}`, pagesPart(definitions))));
await Promise.all([
  browserPart(results, 'door access report', doorAccessPart),
  browserPart(results, 'traffic monitoring', trafficTablePart),
  browserPart(results, 'pickers in a form', pickersPart),
  browserPart(results, 'lists that cannot be read', failedListsPart),
  ...(process.env.GUARDIAN_UI_TEST_PASSWORD ? [results.section('menus', () => menusPart(process.env.GUARDIAN_UI_TEST_PASSWORD))] : []),
]);
if (uncovered.length) console.log(`Not covered, because the database has no such rows:\n  ${uncovered.join('\n  ')}`);
finish();
