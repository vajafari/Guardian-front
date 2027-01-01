// Test data of the access checks (access-level-form, access-level-places, access-group-form, building-door-form, door-access-report,
// space-default-access …), made and deleted through the API only, so they run on any backend: a building with units and spaces, a board in
// it with doors and their readers, a calendar, access levels, and elevators, parkings, cameras, video recorders and other buildings when
// a check asks for them. Everything is named «PW <tag> …», so checks with different tags can run at the same time.
// Nothing is created for people: the checks use the first active people of the database.
import { readFileSync } from 'node:fs';
import { filterTrigger, setFilterText } from './multiselect-filter-helpers.mjs';

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
export const API_URL = process.env.GUARDIAN_API_URL ?? 'https://localhost:44318';
export const locales = Object.fromEntries(['fa', 'en', 'ar'].map((language) => [language,
  JSON.parse(readFileSync(new URL(`../../src/i18n/locales/${language}.json`, import.meta.url), 'utf8'))]));
export const fill = (template, values) => template.replace(/\{\{(\w+)\}\}/g, (_, key) => values[key]);
export const sameIds = (first, second) => JSON.stringify([...first].map(lower).sort()) === JSON.stringify([...second].map(lower).sort());
const lower = (id) => String(id).toLowerCase();

const PRODUCER_GUARDIAN = 16;
const PRODUCER_ZK = 1;
const NATURE_EXCLUSIVE = 1;
const NATURE_COMMON = 2;
const ELEVATOR_DOOR = 2;
export const RENT_CONTRACT = 2;
export const PRINCIPAL_ROLE = 1;

/** Prints PASS / FAIL lines; `finish` prints the count and sets the exit code. */
export function createResults() {
  const results = [];
  const check = (name, ok, detail = '') => {
    results.push({ name, ok: Boolean(ok) });
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail && !ok ? `  — ${detail}` : ''}`);
  };
  return {
    check,
    /** Runs a part of the check; an error in it is one failed line and the next part still runs. */
    section: async (name, run) => {
      try {
        await run();
      } catch (error) {
        check(`${name}: finished without an error`, false, String(error.message).split('\n').slice(0, 3).join(' '));
      }
    },
    /** Prints the total and ends the script, also when a part that failed left its browser open. */
    finish: () => {
      const failed = results.filter(({ ok }) => !ok);
      console.log(`--- ${results.length - failed.length}/${results.length} passed`);
      process.exit(failed.length ? 1 : 0);
    },
  };
}

/** Signs in; the returned function posts when it gets a body and gets otherwise, and throws with the server's answer. */
export async function signIn(userId = process.env.GUARDIAN_UI_USER, secret = process.env.GUARDIAN_UI_PASSWORD) {
  const request = async (path, token, body) => {
    const response = await fetch(`${API_URL}${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    if (!response.ok) throw Object.assign(new Error(`${path} ${response.status} ${text.slice(0, 300)}`), { status: response.status });
    return text ? JSON.parse(text) : null;
  };
  const { token } = await request('/api/core/Auth/Token', null, { userId, secret });
  return (path, body) => request(path, token, body);
}

/** Two checks at the same time can be given the same free number: the add is tried again with the next one. */
async function withFreeNumber(api, numberPath, add) {
  for (let attempt = 1; ; attempt += 1) {
    const number = await api(numberPath);
    try {
      return await add(number);
    } catch (error) {
      if (attempt === 6) throw error;
      await new Promise((resolve) => setTimeout(resolve, 100 + Math.random() * 400));
    }
  }
}

const isoDay = (offset) => {
  const day = new Date(Date.now() + offset * 86_400_000);
  return `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
};

/**
 * Makes the data and returns it with `api` (the admin's calls) and `cleanup`. The levels, groups, contracts and doors a check
 * makes itself are deleted by `cleanup` too: it deletes everything on the board and in the building, and what has the tag in
 * its title.
 */
export async function createWorld(tag) {
  const api = await signIn();
  const prefix = `PW ${tag}`;
  /** Not only the prefix: «PW Doors …» belongs to another check than «PW Door …». */
  const isOwn = (title) => Boolean(title?.startsWith(`${prefix} `));
  const boardTitle = `${prefix} برد`;
  const calendarTitle = `${prefix} تقویم`;

  const grid = async (path) => (await api(`${path}?C=&S=&P=1&I=100000`)).rows;
  const boardDoors = async () => (await api('/api/core/BuildingDoor/SearchFullInfo', { filter: {} })).filter((door) => isOwn(door.deviceTitle));
  const buildings = async () => (await api('/api/core/Building/Search', {
    filter: {}, includeFloorsFullInfo: true, includeUnitsFullInfo: true, includeSpacesFullInfo: true,
  })).filter((building) => isOwn(building.title));

  /** The main building of the test data; a script may add others (`addBuilding`). */
  const ownBuilding = async () => (await buildings()).find((building) => building.id === buildingId);

  /** The temporary accesses of the check: their description starts with the tag's prefix. */
  const tempAccesses = async () => (await grid('/api/core/GuardianControllerTempAccessPerson/GridViewData')).filter((row) => isOwn(row.Description));

  async function cleanup() {
    const titled = async (path) => (await grid(path)).filter((row) => isOwn(row.Title));
    for (const row of await tempAccesses()) await api(`/api/core/GuardianControllerTempAccessPerson/Delete/${row.Id}`, {});
    for (const row of await titled('/api/core/Contract/GridView')) await api(`/api/core/Contract/AggregateDelete/${row.Id}`, {});
    for (const { id } of await boardDoors()) { // a group or a calendar that a door uses is not deleted
      const door = await api(`/api/core/BuildingDoor/GetById/${id}`);
      if (door.calendarCodesFullInfo.length + door.masterAccessPrimerGroupsFullInfo.length > 0) {
        await api('/api/core/BuildingDoor/Save/1', { ...door, calendarCodes: [], masterAccessPrimerGroups: [] });
      }
    }
    for (const row of await titled('/api/core/GuardianControllerAccessGroup/GridViewData')) await api(`/api/core/GuardianControllerAccessGroup/Delete/${row.Id}`, {});
    for (const row of await titled('/api/core/Calendar/GridViewData')) { // a space that has a calendar is not deleted
      if (row.BuildingSpaceId) await api(`/api/core/Calendar/Delete/${row.Id}`, {});
    }
    for (const building of await buildings()) {
      const spaces = building.spacesFullInfo ?? [];
      for (const space of spaces) {
        for (const kind of ['Membership', 'Reservation']) {
          const setting = await api(`/api/rsv/${kind}Setting/GetByBuildingSpaceId/${space.id}`);
          if (setting) await api(`/api/rsv/${kind}Setting/Delete/${setting.id}`, {});
        }
        await api(`/api/core/BuildingSpace/Delete/${space.id}`, {});
      }
      for (const floor of building.floorsFullInfo) {
        for (const unit of floor.unitsFullInfo) await api(`/api/core/BuildingUnit/Delete/${unit.id}`, {});
      }
    }
    for (const row of await titled('/api/core/GuardianControllerAccessLevel/GridViewData')) await api(`/api/core/GuardianControllerAccessLevel/Delete/${row.Id}`, {});
    const boards = (await titled('/api/core/Device/GridViewData')).filter((device) => device.ProducerNumber === PRODUCER_GUARDIAN);
    for (const device of boards) {
      for (const port of ['Relay', 'Wiegand', 'IoPort']) {
        const rows = await api(`/api/core/GuardianController${port}/GetAll/${device.Id}`).catch(() => []);
        for (const row of rows) await api(`/api/core/GuardianController${port}/Delete/${row.id}`, {});
      }
    }
    // Before the doors and the cameras: neither of them is deleted while a camera action names it.
    for (const row of await grid('/api/core/CameraAction/GridViewData')) {
      if (isOwn(row.CameraTitle) || isOwn(row.DoorTitle)) await api(`/api/core/CameraAction/Delete/${row.Id}`, {});
    }
    for (const door of await boardDoors()) await api(`/api/core/BuildingDoor/Delete/${door.id}`, {});
    // After the doors: a board that has doors and the reader of a door are not deleted.
    for (const device of await titled('/api/core/Device/GridViewData')) await api(`/api/core/Device/Delete/${device.Id}`, {});
    // After the doors: a camera that a door uses is not deleted.
    for (const row of await titled('/api/core/Camera/GridViewData')) await api(`/api/core/Camera/Delete/${row.Id}`, {});
    // After the cameras that are connected to them.
    for (const row of await titled('/api/core/NetworkVideoRecorder/GridViewData')) await api(`/api/core/NetworkVideoRecorder/Delete/${row.Id}`, {});
    // After the doors and the groups: a door points to its elevator, a group to its floors.
    for (const row of await titled('/api/core/Elevator/GridViewData')) await api(`/api/core/Elevator/Delete/${row.Id}`, {});
    // After the doors, before the buildings: a door points to its parking, a car to its place group; boards, cameras and parkings are in a building.
    for (const row of await titled('/api/core/Car/GridViewData')) await api(`/api/core/Car/Delete/${row.Id}`, {});
    for (const row of await titled('/api/core/ParkPlaceGroup/GridViewData')) await api(`/api/core/ParkPlaceGroup/Delete/${row.Id}`, {});
    for (const row of await titled('/api/core/Parking/GridViewData')) await api(`/api/core/Parking/Delete/${row.Id}`, {});
    for (const building of await buildings()) {
      for (const floor of building.floorsFullInfo) await api(`/api/core/BuildingFloor/Delete/${floor.id}`, {});
      await api(`/api/core/Building/Delete/${building.id}`, {});
    }
    for (const row of await titled('/api/core/Calendar/GridViewData')) await api(`/api/core/Calendar/Delete/${row.Id}`, {});
  }
  await cleanup(); // of a run that was stopped

  // ---------- buildings and floors ----------
  const addBuilding = async (title) => {
    await withFreeNumber(async () => 9000 + Math.floor(Math.random() * 900), null, (buildingNumber) =>
      api('/api/core/Building/Add', { buildingNumber, title: `${prefix} ${title}` }));
    return (await buildings()).find((building) => building.title === `${prefix} ${title}`);
  };
  const { id: buildingId, title: buildingTitle } = await addBuilding('برج');
  /** A floor of the building of the test data, or of another one. */
  const addFloor = async (floorActualNumber, title, inBuildingId = buildingId) => {
    await api('/api/core/BuildingFloor/Add', { buildingId: inBuildingId, title: `${prefix} ${title}`, floorActualNumber, floorHardwareNumber: floorActualNumber });
    return (await buildings()).find((building) => building.id === inBuildingId).floorsFullInfo.find((floor) => floor.floorActualNumber === floorActualNumber);
  };
  const floorId = (await addFloor(1, 'طبقه یک')).id;
  /** Where the board, the readers and the cameras are installed when a check says nothing else. A board has no floor. */
  const installPlace = { buildingId, buildingFloorId: floorId };

  // ---------- board, doors with their readers, calendar ----------
  const [model] = await api('/api/core/GuardianControllerBoard/GetModels');
  const deviceTypes = await api('/api/core/DeviceType/GetAllDeviceTypes');
  /** Always the same kind of reader: a ZK that reads a card and a QR code, and knows no face from a photo. The list has no order, so its first row differs per database. */
  const readerType = deviceTypes.find((type) => type.producerNumber === PRODUCER_ZK && type.hasUserStorage && type.hasRfReader && !type.hasVisiblelight);
  /** A type of the simple readers: they are wired to a board, have no network address and store no users. */
  const simpleReaderType = deviceTypes.find((type) => type.title === 'RF Card Reader');
  const deviceBody = (deviceNumber, title, deviceTypeId) => ({
    id: crypto.randomUUID(), deviceNumber, deviceTypeId, ...installPlace, title, isActive: true, serialNumber: null, devicePassword: null,
    connectionMode: 1, connectionType: 1, deviceIp: `10.99.${Math.floor(Math.random() * 250) + 1}.${Math.floor(Math.random() * 250) + 1}`, deviceSettingInJson: '{}',
    tcpPort: 4000, connectTimeout: 5000, timeZone: 330, deviceDescription: null,
  });
  const addDevice = async (title, deviceTypeId, extra) => {
    await withFreeNumber(api, '/api/core/Device/GetFirstUnusedNumber', (deviceNumber) => api('/api/core/Device/Save/0', { ...deviceBody(deviceNumber, title, deviceTypeId), ...extra }));
    return (await grid('/api/core/Device/GridViewData')).find((row) => row.Title === title).Id;
  };
  const addBoardDevice = (title, extra) => addDevice(title, model.deviceTypeId, { buildingFloorId: null, ...extra });
  const boardId = await addBoardDevice(boardTitle);
  /** A reader that no door has chosen; `extra` changes any field of its save (its place, …). */
  const addReader = async (title, extra) => ({ id: await addDevice(`${prefix} ${title}`, readerType.id, extra), title: `${prefix} ${title}` });
  const addSimpleReader = (title, extra) => addReader(title, { deviceTypeId: simpleReaderType.id, deviceIp: null, tcpPort: 0, ...extra });
  /**
   * A door with a new reader of its own, named after the door; `readerPlace` moves the reader and `extra` changes any field of the door's
   * save (`readerDeviceId`: another reader, or null for none). An elevator door that names no board is on the board of the elevator doors,
   * because it cannot be on one board with a door for people or a parking door.
   */
  const addDoor = async (doorNumber, title, { readerPlace, ...extra } = {}) => {
    const readerDeviceId = extra.readerDeviceId === undefined ? (await addReader(`ریدر ${title}`, readerPlace)).id : extra.readerDeviceId;
    const deviceId = extra.deviceId ?? (extra.doorUsage === ELEVATOR_DOOR ? (await liftBoard()).id : boardId);
    await api('/api/core/BuildingDoor/Save/0', {
      doorNumber, title: `${prefix} ${title}`, isActive: true, ioType: 1, doorUsage: 1, doorUnlockDuration: 5, ...extra, deviceId, readerDeviceId,
    });
    return (await boardDoors()).find((door) => door.title === `${prefix} ${title}`);
  };
  /** Another board, for doors on several boards: `addDoor(1, title, { deviceId: (await addBoard(title)).id })`; `extra` changes any field of its save. */
  const addBoard = async (title, extra) => ({ id: await addBoardDevice(`${prefix} ${title}`, extra), title: `${prefix} ${title}` });
  let liftBoardAdded;
  /** The board of the elevator doors, made with the first of them. */
  const liftBoard = () => (liftBoardAdded ??= addBoard('برد درب های آسانسور'));
  /** A plate camera; `extra` changes any field of its save (`cameraTask: 1` = a monitoring camera). */
  const addCamera = async (title, extra = {}) => {
    await api('/api/core/Camera/Save/0', {
      title: `${prefix} ${title}`, ipAddress: '10.98.0.1', port: 80, userName: 'u', password: 'p', ...installPlace, cameraProducer: 1, cameraTask: 2,
      cameraSettingsInJson: '{}', isActive: true, ...extra,
    });
    return (await api('/api/core/Camera/GetAllCameras')).find((camera) => camera.title === `${prefix} ${title}`);
  };
  /** A video recorder (NVR); `extra` changes any field of its save. */
  const addRecorder = async (title, extra = {}) => {
    await api('/api/core/NetworkVideoRecorder/Save/0', {
      title: `${prefix} ${title}`, vendorType: 1, ipAddress: '10.97.0.1', userName: 'u', password: 'p', isActive: true, isOnVifSupported: false,
      description: null, ...extra,
    });
    return (await api('/api/core/NetworkVideoRecorder/GetAll')).find((recorder) => recorder.title === `${prefix} ${title}`);
  };
  const lobby = await addDoor(1, 'درب لابی');
  const yard = await addDoor(2, 'درب حیاط');

  await withFreeNumber(api, '/api/core/Calendar/GetFirstUnusedNumber', (calendarNumber) => api('/api/core/Calendar/Save/0', {
    calendarNumber, title: calendarTitle, isActive: true, calendarType: 1,
    calendarDetails: Array.from({ length: 10 }, (_, day) => ({ date: isoDay(day), startTime: 0, endTime: 2359 })),
  }));
  const calendar = (await api('/api/core/Calendar/GetAll')).find((row) => row.title === calendarTitle);
  /** The calendar of a space, with the same windows ({ startTime, endTime, audience, purpose }) on each of the next ten days. */
  const addSpaceCalendar = (buildingSpaceId, title, windows) => withFreeNumber(api, '/api/core/Calendar/GetFirstUnusedNumber', (calendarNumber) => api('/api/core/Calendar/Save/0', {
    calendarNumber, title: `${prefix} ${title}`, isActive: true, calendarType: 1, buildingSpaceId,
    calendarDetails: Array.from({ length: 10 }, (_, day) => windows.map((window) => ({ date: isoDay(day), ...window }))).flat(),
  }));

  // ---------- levels ----------
  const levelByTitle = async (title) => (await api('/api/core/GuardianControllerAccessLevel/GetAll')).find((row) => row.title === title);
  const addLevel = async (title, doors, extra = {}) => {
    await withFreeNumber(api, '/api/core/GuardianControllerAccessLevel/GetFirstUnusedNumber', (accessLevelNumber) => api('/api/core/GuardianControllerAccessLevel/Save/0', {
      accessLevelNumber, title: `${prefix} ${title}`, isActive: true, accessLevelDoors: doors.map((door) => ({ doorId: door.id })), ...extra,
    }));
    return levelByTitle(`${prefix} ${title}`);
  };
  /** An access group that gives these levels in the calendar of the test data, without persons; `extra` changes any field of the save. */
  const addGroup = async (title, levels, extra = {}) => {
    await withFreeNumber(api, '/api/core/GuardianControllerAccessGroup/GetFirstUnusedNumber', (accessGroupNumber) => api('/api/core/GuardianControllerAccessGroup/Save/0', {
      accessGroupNumber, title: `${prefix} ${title}`, isActive: true, accessGroupAccessData: levels.map((level) => ({ accessLevelId: level.id, calendarId: calendar.id })), accessGroupPersons: [], ...extra,
    }));
    return (await api('/api/core/GuardianControllerAccessGroup/GetAll')).find((row) => row.title === `${prefix} ${title}`);
  };
  const residents = await addLevel('ساکنان', [lobby]);
  const wholeSite = await addLevel('همه درب ها', [lobby, yard]);

  // ---------- elevators, parkings, units and spaces ----------
  /** An elevator of the building that stops at these floor numbers; returns it with its floors. Its building and the floors that are always free are optional. */
  const addElevator = async (title, floorNumbers, { inBuildingId = buildingId, alwaysFree = [] } = {}) => {
    await api('/api/core/Elevator/Save/0', {
      title: `${prefix} ${title}`, buildingId: inBuildingId, floorCount: floorNumbers.length,
      elevatorFloors: floorNumbers.map((number, index) => ({
        title: `${title} ${number}`, actualFloorNumber: number, hardwareFloorNumber: index + 1, isAlwaysFree: alwaysFree.includes(number),
      })),
    });
    return (await api('/api/core/Elevator/Search', { filter: {}, includeElevatorFloors: true })).find((elevator) => elevator.title === `${prefix} ${title}`);
  };
  /** A parking of the building of the test data, or of another one. */
  const addParking = async (title, inBuildingId = buildingId) => {
    await api('/api/core/Parking/Add', { title: `${prefix} ${title}`, buildingId: inBuildingId });
    return (await api('/api/core/Parking/GetAll')).find((parking) => parking.title === `${prefix} ${title}` && sameIds([parking.buildingId], [inBuildingId]));
  };
  const addUnit = (title, accessLevelId = null) => api('/api/core/BuildingUnit/Add', {
    buildingFloorId: floorId, title, unitType: 1, buildingArea: 100, residancePersons: 2, isEmpty: false, accessLevelId,
  });
  /** A space of the building of the test data; `extra` changes any field of its add (another `buildingId`, its switches). */
  const addSpace = (spaceType, spaceNature, spaceNumber, title, extra = {}) => api('/api/core/BuildingSpace/Add', {
    buildingId, spaceType, spaceNature, spaceNumber, title: `${prefix} ${title}`, isActive: true, area: 10, ...extra,
  });
  await addUnit(101, residents.id);
  await addUnit(102, wholeSite.id);
  const unitOf = async (title) => (await ownBuilding()).floorsFullInfo[0].unitsFullInfo.find((unit) => Number(unit.title) === title);
  await addSpace(2, NATURE_EXCLUSIVE, 'S1', 'انباری', { buildingFloorId: floorId, ownerBuildingUnitId: (await unitOf(101)).id });
  await addSpace(3, NATURE_COMMON, 'C1', 'سالن', { buildingFloorId: floorId, accessLevelId: residents.id });
  await addSpace(7, NATURE_COMMON, 'G1', 'باشگاه');
  const spaceOf = async (number, inBuildingId = buildingId) => (await buildings()).find((building) => building.id === inBuildingId).spacesFullInfo.find((space) => space.spaceNumber === number);

  const people = (await api('/api/core/Person/SearchSummaryByFullName/10/1?q=')).filter((person) => person.firstName && person.lastName);

  return {
    api, cleanup, prefix, tag, isoDay,
    boardId, boardTitle, readerType, simpleReaderType, installPlace, lobby, yard, addDoor, addReader, addSimpleReader, addBoard, addCamera, addRecorder, boardDoors, tempAccesses,
    calendar, residents, wholeSite, addLevel, levelByTitle, addGroup,
    buildingId, buildingTitle, floorId, floorTitle: `${prefix} طبقه یک`, addBuilding, addFloor, addElevator, addParking, addUnit, unitOf, addSpace, spaceOf, addSpaceCalendar,
    people,
  };
}

/** The title-bar row of a grid whose cell holds this exact text. */
export const gridRow = (scope, text) => scope.locator('tr.grid-view-row').filter({
  has: (scope.page ? scope.page() : scope).locator('td', { hasText: new RegExp(`^\\s*${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`) }),
});

/**
 * Narrows a grid to the rows that have this text in a column («» = all rows) and waits for the answer: a text filter is typed and searched with
 * Enter, and in a list filter every choice with the text is ticked and applied.
 */
export async function filterGrid(page, t, header, text, urlPart) {
  const label = fill(t.gridView.filterColumn, { column: header });
  const list = filterTrigger(page, label);
  const box = page.locator(`input[aria-label="${label}"]`);
  await box.or(list).first().waitFor();
  const isList = await list.count() > 0;
  const filter = async () => {
    if (isList) return setFilterText(page, label, text);
    await box.fill(text);
    return box.press('Enter');
  };
  await Promise.all([page.waitForResponse((response) => response.url().includes(urlPart) && response.request().method() === 'GET'), filter()]);
  await page.waitForTimeout(200);
}

/** Waits until a form with tabs is open and its lists are read. */
export async function formReady(dialog) {
  await dialog.waitFor();
  await dialog.locator('[role=tabpanel][aria-busy=true]').first().waitFor({ state: 'detached' });
}

export const openTab = (dialog, name) => dialog.getByRole('tab', { name, exact: true }).click();
export const selectedTab = async (dialog) => (await dialog.getByRole('tab', { selected: true }).innerText()).trim();
/** A dialog or a page part never scrolls sideways. */
export const fitsSideways = (locator) => locator.evaluate((element) => element.scrollWidth <= element.clientWidth + 1);
