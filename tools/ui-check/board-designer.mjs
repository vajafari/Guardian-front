// Live check of the board designer (/devices/board-designer, components/GuardianBoardDesigner): the box of six elements (the board, a door of each kind,
// the reader and the camera; only what the licence has), and the doors. The kind of a door is chosen in the box and does not change; an elevator door
// gets its elevator and a parking door its parking in the settings, and is on another board than the other two kinds (board-door-kinds.mjs). A new door has the first free number, a reader that is chosen from the
// defined ones, and ports that are connected to it before the save (the server gives a new door its own id, so the page reads the id back). A
// parking door has a reader, a camera or both, and with a reader on a board that does not ask the server the page says so. A whole new board is
// made with its first door, and what the server refuses is named on its item.
// The terminals of the board: board-designer-terminals.mjs, the readers and cameras on the canvas: board-designer-equipment.mjs.
// Test data: access-world.mjs (made and deleted through the API).
// Needs GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD (admin), GUARDIAN_API_URL and GUARDIAN_UI_URL.
// node tools/ui-check/board-designer.mjs
import { BASE_URL } from './session.mjs';
import { createResults, createWorld, fill, fitsSideways, locales, openTab, sameIds } from './access-world.mjs';
import { channelName, confirmSave, designerPart, dragTo, openDesigner, saveDesign, saveRefused } from './board-designer-helpers.mjs';
import { clearButton, pickerText } from './equipment-picker-helpers.mjs';
import { chooseOption, openSelect, optionValues, selectedLabel, selectedValue, waitForOptions } from './searchable-select.mjs';

/** The licence flags of the elevators and the parkings (types/applicationInfo). */
const [ELEVATOR_MODULE, PARKING_MODULE] = [16, 256];

const results = createResults();
const { check, section, finish } = results;
const world = await createWorld('Designer');
const { api, prefix, boardId, lobby, yard } = world;
const t = locales.fa;
const d = t.boardDesigner;
const p = t.equipmentPicker;
const f = t.buildingDoors.fields;
const doorOf = async (id) => api(`/api/core/BuildingDoor/GetById/${id}`);
const doorNamed = async (title) => (await world.boardDoors()).find((door) => door.title === title);
const standaloneHint = fill(t.buildingDoors.standaloneBoardHint, { standalone: t.devices.connectionModes[1], push: t.devices.connectionModes[2] });
const deviceOf = async (id) => (await api('/api/core/Device/GetFullInfoByIds', { ids: [id] }))[0];

const elevator = await world.addElevator('آسانسور', [1]);
const parking = await world.addParking('پارکینگ');
const camera = await world.addCamera('پلاک خوان');
const [reader, liftReader, gateReader, boardReader] = [
  await world.addReader('ریدر تازه'), await world.addReader('ریدر کابین'), await world.addReader('ریدر راهبند'), await world.addReader('ریدر برد تازه'),
];
const farReader = await world.addReader('ریدر بی طبقه', { buildingFloorId: null });
const pushBoard = await world.addBoard('برد پوش', { connectionMode: 2 });
const [emptyBoard, gateBoard] = [await world.addBoard('برد خالی'), await world.addBoard('برد پارکینگ')];
const cabin = await world.addDoor(1, 'درب آسانسور یک', { doorUsage: 2, elevatorId: elevator.id });
const gate = await world.addDoor(1, 'درب راهبند', { deviceId: pushBoard.id, doorUsage: 3, parkingId: parking.id });
const walk = await world.addDoor(1, 'درب پیاده', { deviceId: gateBoard.id });

/** The settings that only one kind of door has: whether the parking, the elevator and the camera are there, and never the kind itself. */
const ownFields = async (field) => (await Promise.all([`${f.parking} *`, `${f.elevator} *`, `${f.readerCamera} *`, f.usage].map((label) => field(label).count()))).join();

async function boxPart({ page, shot, settings, palette, canvas, field, inSettings, node, element, add, status }) {
  const elements = async () => (await palette.getByRole('button').allInnerTexts()).map((text) => text.trim());
  const enabled = async () => (await palette.locator('button:enabled').allInnerTexts()).map((text) => text.trim());
  const kinds = d.kinds;
  const all = [kinds.board, ...Object.values(d.doorKinds), kinds.reader, kinds.camera];
  const is = (names, expected) => JSON.stringify(names) === JSON.stringify(expected);
  const heading = async () => (await settings.locator('h5').innerText()).trim();

  await section('the box', async () => {
    await openDesigner(page, boardId, lobby.title);
    check('six elements in one list, without groups', is(await elements(), all) && await palette.locator('[aria-expanded]').count() === 0, (await elements()).join(' | '));
    check('what a board with doors for people takes can be added', is(await enabled(), all.slice(1).filter((name) => name !== d.doorKinds[2])), (await enabled()).join(' | '));
    check('all of them are in view at once', await palette.evaluate(({ scrollHeight, clientHeight }) => scrollHeight <= clientHeight) && await fitsSideways(palette));
    await shot('board-designer-box');
  });

  await section('the doors of the box', async () => {
    const second = `${prefix} درب دوم`;
    await page.goto(`${BASE_URL}/devices/board-designer/${emptyBoard.id}`, { waitUntil: 'commit' });
    await element(kinds.board).waitFor();
    check('before the board nothing else can be added, and the canvas says so', is(await enabled(), [kinds.board]) && await canvas.getByText(d.dropBoard).isVisible(), (await enabled()).join(' | '));
    await add(kinds.board);
    check('after it everything else can', is(await enabled(), all.slice(1)), (await enabled()).join(' | '));
    await page.keyboard.press('Control+z');
    check('Ctrl+Z takes the board off the canvas again', is(await enabled(), [kinds.board]));
    await page.keyboard.press('Control+y');
    const needs = { 1: '0,0,0,0', 2: '0,1,0,0', 3: '1,0,1,0' };
    /** The direction that each kind starts with, and the ones that it can have. */
    const directions = { 1: ['1', '1,2,3,0'], 2: ['0', '1,2,3,0'], 3: ['1', '1,2,3'] };
    const addsDoor = async (usage, number) => {
      await add(d.doorKinds[usage]);
      check(`${d.doorKinds[usage]}: a door with its name, the next number, what its kind needs, and no way to change the kind`, await heading() === d.doorKinds[usage] && await field(f.title).inputValue() === d.doorKinds[usage]
        && await selectedValue(settings, inSettings(f.doorNumber)) === String(number) && await ownFields(field) === needs[usage]
        && (await node(d.doorKinds[usage]).innerText()).includes(channelName('door', number)), await ownFields(field));
      const direction = [await selectedValue(settings, inSettings(f.ioType)), (await optionValues(settings, inSettings(f.ioType))).join()];
      check(`${d.doorKinds[usage]}: starts as «${t.buildingDoors.ioTypes[directions[usage][0]]}»`, is(direction, directions[usage]), direction.join(' / '));
    };
    await addsDoor(2, 1);
    await page.keyboard.press('Delete'); // the other two kinds are not on one board with it
    await addsDoor(1, 1);
    await add(d.doorKinds[1]);
    await field(f.title).fill(second);
    await addsDoor(3, 3);
    await field(f.title).fill('');
    check('a door without a title is named by its kind on the canvas', await node(d.doorKinds[3]).isVisible());
    await saveRefused(page, d.readerRequired);
    check('nothing is saved before the first door is complete', await field(f.title).inputValue() === d.doorKinds[1] && !(await world.boardDoors()).some(({ deviceId }) => sameIds([deviceId], [emptyBoard.id])));

    await element(d.doorKinds[1]).dragTo(canvas, { targetPosition: { x: 420, y: 480 } });
    const [dropped, area] = [await node(d.doorKinds[1]).last().locator('xpath=..').boundingBox(), await canvas.boundingBox()];
    check('an element can also be dragged onto the canvas, and stands where it is dropped', Math.abs(dropped.x - area.x - 396) < 4 && Math.abs(dropped.y - area.y - 460) < 4, JSON.stringify({ dropped, area }));
    check('it has the last number', await selectedValue(settings, inSettings(f.doorNumber)) === '4' && (await optionValues(settings, inSettings(f.doorNumber))).join() === '4');
    await add(d.doorKinds[1]);
    await status.getByText(fill(d.noFreeDoorNumber, { total: 4 }), { exact: true }).waitFor();
    check('the board has no room for a fifth door', await canvas.locator('.guardian-node[data-kind=door]').count() === 4);
    await shot('board-designer-box-doors');
    await node(second).click();
    await page.keyboard.press('Delete');
    await node(d.doorKinds[3]).click();
    check('the number of a door that was taken off is free again', (await optionValues(settings, inSettings(f.doorNumber))).join() === '2,3');
    await chooseOption(settings, field(f.doorNumber), { value: '2' });
    check('a new door can take it', (await node(d.doorKinds[3]).innerText()).includes(channelName('door', 2)));
  });

  await section('the number of a saved door', async () => {
    page.once('dialog', (dialog) => dialog.accept()); // the page is left with a change that is not saved
    await openDesigner(page, boardId, yard.title);
    await node(yard.title).click();
    check('it does not change, and neither does its kind', await field(f.doorNumber).count() === 0 && await field(f.usage).count() === 0 && await heading() === d.doorKinds[1]);
    await settings.getByRole('button', { name: t.common.delete, exact: true }).click();
    await add(d.doorKinds[1]);
    check('a new door takes the number of a door that was removed', await selectedValue(settings, inSettings(f.doorNumber)) === '2');
  });

  await section('a licence without elevators and parkings', async () => {
    page.once('dialog', (dialog) => dialog.accept());
    await page.route('**/api/core/GeneralInfo/GetApplicationInfo', async (route) => {
      const response = await route.fetch();
      const info = await response.json();
      await route.fulfill({ response, json: { ...info, modules: info.modules & ~(ELEVATOR_MODULE | PARKING_MODULE) } });
    });
    await openDesigner(page, boardId, lobby.title);
    check('neither their doors nor the camera is in the box', is(await elements(), [kinds.board, d.doorKinds[1], kinds.reader]), (await elements()).join(' | '));
  });
}

async function doorPart({ page, shot, settings, add, field, inSettings, node, terminal, lines, choose }) {
  const [newDoor, lift] = [`${prefix} درب طراح`, `${prefix} درب کابین`];
  let doorId;

  await section('a new door with its reader and its lock', async () => {
    await openDesigner(page, boardId, lobby.title);
    await add(d.doorKinds[1]);
    await field(f.title).fill(newDoor);
    check('it starts as an entry door without a reader', await selectedLabel(settings, inSettings(f.ioType)) === t.buildingDoors.ioTypes[1] && await pickerText(field(`${f.readerDevice} *`)) === p.reader.none);
    await saveRefused(page, d.readerRequired);
    check('without a reader it is not saved', !await doorNamed(newDoor));

    await choose(`${f.readerDevice} *`, reader.title);
    check('the settings name the reader with its place', await pickerText(field(`${f.readerDevice} *`)) === `${reader.title} ${world.buildingTitle} · ${world.floorTitle}`, await pickerText(field(`${f.readerDevice} *`)));
    check('and it stands on the canvas with a line to the door', await node(reader.title).isVisible() && await lines('reader').count() === 3);

    await dragTo(page, terminal('relay', 1), node(newDoor));
    await field(t.relays.fields.title).fill(`${prefix} قفل`);
    await shot('board-designer-new-door');
    await saveDesign(page);
    const row = await doorNamed(newDoor);
    doorId = row.id;
    const door = await doorOf(doorId);
    const relays = await api(`/api/core/GuardianControllerRelay/GetAll/${boardId}`);
    check('the door is saved with the chosen reader', row.doorNumber === 3 && door.doorUsage === 1 && sameIds([door.readerDeviceId, door.readerDevice.id], [reader.id, reader.id]) && door.readerDevice.title === reader.title, JSON.stringify(door));
    check('the lock is connected to the door that was added with it', relays.length === 1 && relays[0].doorId === doorId, JSON.stringify(relays));

    // The same page goes on with the id the server gave: the next save is an edit of that door.
    await dragTo(page, terminal('wiegand', 1), node(newDoor));
    await node(newDoor).click();
    await field(f.doorUnlockDuration).fill('');
    await saveRefused(page, d.invalidUnlockDuration);
    check('the unlock time cannot be empty', (await doorOf(doorId)).doorUnlockDuration === 3 && await field(f.doorUnlockDuration).getAttribute('aria-invalid') === 'true');
    await field(f.doorUnlockDuration).fill('7');
    await chooseOption(settings, field(f.ioType), { value: '3' });
    await saveDesign(page);
    const again = await doorOf(doorId);
    check('a second save on the same page uses the id of the door', (await api(`/api/core/GuardianControllerWiegand/GetAll/${boardId}`))[0]?.doorId === doorId && again.doorUnlockDuration === 7 && again.ioType === 3, JSON.stringify(again));
  });

  await section('an elevator door', async () => {
    await openDesigner(page, cabin.deviceId, cabin.title);
    await add(d.doorKinds[2]);
    await field(f.title).fill(lift);
    await choose(`${f.readerDevice} *`, liftReader.title);
    await saveRefused(page, d.elevatorRequired);
    check('it needs its elevator', !await doorNamed(lift));
    await choose(`${f.elevator} *`, elevator.title);
    check('the elevator is chosen in its settings, and the door names it on the canvas', (await node(lift).innerText()).includes(`${channelName('door', 2)} · ${elevator.title}`) && await lines('reader').count() === 2, await node(lift).innerText());
    await shot('board-designer-elevator');
    await saveDesign(page);
    const door = await doorOf((await doorNamed(lift)).id);
    check('saved with the elevator and the reader, and without a direction', door.doorUsage === 2 && door.ioType === 0 && door.doorNumber === 2 && sameIds([door.elevatorId, door.readerDeviceId], [elevator.id, liftReader.id]), JSON.stringify(door));
    await openDesigner(page, cabin.deviceId, lift);
    await node(lift).click();
    check('after a reload it is there again, and still an elevator door', (await pickerText(field(`${f.elevator} *`))).startsWith(elevator.title) && (await node(lift).innerText()).includes(elevator.title)
      && await field(f.usage).count() === 0 && await settings.getByText(standaloneHint).count() === 0 && await selectedLabel(settings, inSettings(f.ioType)) === t.buildingDoors.ioTypes[0]);
  });
}

async function parkingPart({ page, shot, settings, add, field, notes, node, choose }) {
  const title = `${prefix} درب خودرو`;
  const readerField = () => field(f.readerDevice).or(field(`${f.readerDevice} *`));

  await section('a parking door', async () => {
    await openDesigner(page, gateBoard.id, walk.title);
    await add(d.doorKinds[3]);
    await field(f.title).fill(title);
    await saveRefused(page, d.readerOrCameraRequired);
    check('it needs a reader or a camera', await field(`${f.readerDevice} *`).isVisible() && await field(`${f.readerCamera} *`).isVisible() && await settings.getByText(standaloneHint).count() === 0);
    await choose(`${f.readerDevice} *`, gateReader.title);
    check('a reader of a parking door on a standalone board: the hint', await settings.getByText(standaloneHint).isVisible());
    await saveRefused(page, d.parkingRequired);
    check('and its parking', !await doorNamed(title));
    await chooseOption(settings, field(`${f.parking} *`), { value: parking.id });
    check('the door names its parking on the canvas', (await node(title).innerText()).includes(`${channelName('door', 2)} · ${parking.title}`), await node(title).innerText());
    check('with a reader the camera may stay empty', await field(f.readerCamera).isVisible() && await field(`${f.readerDevice} *`).isVisible());
    await choose(f.readerCamera, camera.title);
    check('and with a camera the reader', await field(f.readerDevice).isVisible());
    await shot('board-designer-parking');
    await clearButton(readerField(), t, gateReader.title).click();
    check('the camera alone needs no hint: it asks the server itself', await settings.getByText(standaloneHint).count() === 0 && await field(`${f.readerCamera} *`).isVisible());
    check('the reader stays on the canvas without a door, and the page says it is not saved', await node(gateReader.title).isVisible() && await notes.getByText(fill(d.looseEquipment, { count: 1 })).isVisible());
    await saveDesign(page);
    const { id } = await doorNamed(title);
    let door = await doorOf(id);
    check('saved with the camera alone; the reader is free and stays defined', door.doorUsage === 3 && sameIds([door.parkingId, door.readerCameraId], [parking.id, camera.id])
      && door.readerDeviceId === null && door.readerDevice === null && door.elevatorId === null && (await deviceOf(gateReader.id)).doorId === null, JSON.stringify(door));

    await choose(f.readerDevice, farReader.title);
    await saveRefused(page, fill(d.failedItem, { title, detail: t.buildingDoors.errors['readers-not-in-same-place'] }));
    check('a reader in another place than the camera is refused and named on the door', (await doorOf(id)).readerDeviceId === null);
    await choose(f.readerDevice, gateReader.title);
    await saveDesign(page);
    door = await doorOf(id);
    check('a reader in the place of the camera is saved beside it', sameIds([door.readerCameraId, door.readerDeviceId], [camera.id, gateReader.id]), JSON.stringify(door));

    await clearButton(readerField(), t, gateReader.title).click();
    await clearButton(field(`${f.readerCamera} *`), t, camera.title).click();
    await saveRefused(page, d.readerOrCameraRequired);
    door = await doorOf(id);
    check('without both it is not saved', sameIds([door.readerCameraId, door.readerDeviceId], [camera.id, gateReader.id]));
    await choose(`${f.readerDevice} *`, gateReader.title);
    await saveDesign(page);
    door = await doorOf(id);
    check('with the reader alone it is', door.readerCameraId === null && sameIds([door.readerDeviceId, door.parkingId], [gateReader.id, parking.id]), JSON.stringify(door));
  });
}

async function boardPart({ page, shot, settings, add, field, inSettings, node, choose }) {
  await section('a parking door of a push board', async () => {
    await openDesigner(page, pushBoard.id, gate.title);
    await node(gate.title).click();
    check('its parking is shown, without the hint', await selectedValue(settings, inSettings(`${f.parking} *`)) === parking.id && (await pickerText(field(`${f.readerDevice} *`))).startsWith(gate.readerDeviceTitle)
      && await settings.getByText(standaloneHint).count() === 0);
    const list = await openSelect(settings, inSettings(`${f.parking} *`));
    check('the parking is listed with its building', (await list.locator(`[role=option][data-value="${parking.id}"]`).innerText()).includes(world.buildingTitle));
    await page.keyboard.press('Escape');
  });

  await section('what the server refuses is named on its item', async () => {
    await openDesigner(page, boardId, lobby.title);
    await node(lobby.title).click();
    await settings.getByRole('button', { name: t.common.delete, exact: true }).click();
    check('the reader leaves the canvas with its door', await node(lobby.readerDeviceTitle).count() === 0);
    await confirmSave(page, fill(d.failedItem, { title: lobby.title, detail: t.buildingDoors.errors['used-in-access-level'] }));
    check('a door of a level is not deleted', (await world.boardDoors()).some(({ id }) => id === lobby.id));
    await shot('board-designer-refused');
  });

  await section('a new board with its first door', async () => {
    const [title, first] = [`${prefix} برد طراح`, `${prefix} درب اول`];
    page.once('dialog', (dialog) => dialog.accept()); // the page is left with a change that is not saved
    await page.goto(`${BASE_URL}/devices/board-designer`, { waitUntil: 'commit' });
    await page.getByRole('button', { name: d.addBoard }).click();
    const dialog = page.getByRole('dialog', { name: t.devices.board.addTitle });
    await waitForOptions(dialog, '#deviceType', 1);
    await page.waitForFunction(() => Number(document.querySelector('#deviceNumber')?.value) > 0);
    const board = await deviceOf(boardId);
    await dialog.locator('#deviceTitle').fill(title);
    await chooseOption(dialog, '#deviceType', { value: board.deviceTypeId });
    await waitForOptions(dialog, '#deviceBuilding', 1);
    await chooseOption(dialog, '#deviceBuilding', { value: world.buildingId });
    await openTab(dialog, t.devices.sections.connection);
    await dialog.locator('#deviceIp').fill('10.94.0.9');
    await openTab(dialog, t.devices.sections.configuration);
    await dialog.locator('label', { hasText: t.devices.settings.isAutomaticDataCollectActive }).locator('input').check();
    await dialog.locator('button[type=submit]').click();
    await dialog.waitFor({ state: 'detached' });
    await add(d.doorKinds[1]);
    await field(f.title).fill(first);
    for (let count = 0; count < 3; count += 1) await page.keyboard.press('Control+z');
    check('on a board that is not saved yet Ctrl+Z goes back to the board alone', await page.locator('[data-canvas-item]').count() === 1 && await page.locator('.guardian-board').isVisible());
    for (let count = 0; count < 2; count += 1) await page.keyboard.press('Control+y');
    check('and Ctrl+Y gives back the door with its title', await node(first).isVisible() && await field(f.title).inputValue() === first);
    await choose(`${f.readerDevice} *`, boardReader.title);
    await saveDesign(page);
    const door = await doorNamed(first);
    const saved = await deviceOf(door.deviceId);
    check('the board and its door are saved together, with the free reader', saved.title === title && JSON.parse(saved.deviceSettingInJson).IsAutomaticDataCollectActive === true
      && door.doorNumber === 1 && sameIds([door.readerDeviceId], [boardReader.id]), JSON.stringify(door));
  });
}

const languagePart = (language, locale, colorScheme, width) => designerPart(results, `${language} ${width}`, async ({ page, shot, node, field, palette }) => {
  const texts = locales[language].boardDesigner;
  await openDesigner(page, pushBoard.id, gate.title);
  if (width < 640) await page.locator('button[aria-controls=dashboard-side-menu][aria-expanded=true]').click(); // the menu takes half of a phone
  const names = (await palette.getByRole('button').allInnerTexts()).map((text) => text.trim());
  check(`${language} ${width}: the elements of the box`, names.join() === [texts.kinds.board, ...Object.values(texts.doorKinds), texts.kinds.reader, texts.kinds.camera].join()
    && await fitsSideways(palette) && await fitsSideways(page.locator('html')), names.join(' | '));
  await shot(`board-designer-box-${language}-${colorScheme}-${width}`);
  await node(gate.title).click();
  check(`${language} ${width}: the settings of a door fit`, await field(locales[language].buildingDoors.fields.readerCamera).isVisible() && await fitsSideways(page.locator('html')));
  await shot(`board-designer-${language}-${colorScheme}-${width}`);
}, { language, locale, colorScheme, width });

try {
  await Promise.all([
    designerPart(results, 'box', boxPart, { width: 1700 }), designerPart(results, 'doors', doorPart), designerPart(results, 'parking', parkingPart),
    designerPart(results, 'boards', boardPart),
  ]);
  await Promise.all([
    languagePart('en', 'en-US', 'dark', 1700), languagePart('ar', 'ar-SA', 'light', 390), languagePart('fa', 'fa-IR', 'light', 1366),
  ]);
} finally {
  await world.cleanup();
}
finish();
