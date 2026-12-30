// Live check of the board designer (/devices/board-designer, components/GuardianBoardDesigner): the equipment box, whose elements are in groups
// that open and close (a door per usage, a relay and an IO port per type, only what the licence has), and a door with its ports on the canvas. A port is connected to a door added with it (the server gives a new door its own id, so the page reads the id back), the door has
// a reader chosen from the defined ones, an elevator door needs its elevator too, a parking door its parking and a reader, a camera or both;
// a parking door with a reader on a board that does not ask the server says so, and a whole new board is made with its first door.
// The readers, cameras and elevators as elements of the canvas: board-designer-equipment.mjs. Test data: access-world.mjs (made and deleted through the API).
// Needs GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD (admin), GUARDIAN_API_URL and GUARDIAN_UI_URL.
// node tools/ui-check/board-designer.mjs
import { BASE_URL } from './session.mjs';
import { createResults, createWorld, fill, fitsSideways, locales, openTab, sameIds } from './access-world.mjs';
import { designerPart, openDesigner, saveDesign, saveRefused } from './board-designer-helpers.mjs';
import { clearButton, pickerText } from './equipment-picker-helpers.mjs';
import { chooseOption, openSelect, selectedLabel, selectedValue, waitForOptions } from './searchable-select.mjs';

/** The licence flags of the elevators and the parkings (types/applicationInfo). */
const [ELEVATOR_MODULE, PARKING_MODULE] = [16, 256];

const results = createResults();
const { check, section, finish } = results;
const world = await createWorld('Designer');
const { api, prefix, boardId, lobby } = world;
const t = locales.fa;
const d = t.boardDesigner;
const p = t.equipmentPicker;
const f = t.buildingDoors.fields;
const newDoor = `${prefix} درب طراح`;
const doorOf = async (id) => api(`/api/core/BuildingDoor/GetById/${id}`);
const standaloneHint = fill(t.buildingDoors.standaloneBoardHint, { standalone: t.devices.connectionModes[1], push: t.devices.connectionModes[2] });
const deviceOf = async (id) => (await api('/api/core/Device/GetFullInfoByIds', { ids: [id] }))[0];

const elevator = await world.addElevator('آسانسور', [1]);
const parking = await world.addParking('پارکینگ');
const camera = await world.addCamera('پلاک خوان');
const reader = await world.addReader('ریدر تازه');
const farReader = await world.addReader('ریدر بی طبقه', { buildingFloorId: null });
const boardReader = await world.addReader('ریدر برد تازه');
const pushBoard = await world.addBoard('برد پوش', { connectionMode: 2 });
const emptyBoard = await world.addBoard('برد خالی');
const gate = await world.addDoor(1, 'درب راهبند', { deviceId: pushBoard.id, doorUsage: 3, parkingId: parking.id });

async function boxPart({ page, shot, settings, palette, canvas, field, inSettings, node, boxButton, openGroups, element, add }) {
  const lines = async () => (await palette.getByRole('button').allInnerTexts()).map((text) => text.trim());
  const isBox = async (...expected) => JSON.stringify(await lines()) === JSON.stringify(expected.flat());
  const kinds = d.kinds;
  const [doors, relays, ports] = [Object.values(d.doorKinds), Object.values(d.relayKinds), [...Object.values(t.ioPorts.gpioTypes), kinds.wiegand]];

  await section('the groups of the box', async () => {
    await openDesigner(page, boardId, lobby.title);
    check('at first only the doors are open', await isBox(kinds.board, kinds.door, doors, kinds.lock, d.groups.io, kinds.elevator, d.groups.device), (await lines()).join(' | '));
    await shot('board-designer-box');
    await openGroups();
    check('every group opens under its name', await isBox(kinds.board, kinds.door, doors, kinds.lock, relays, d.groups.io, ports, kinds.elevator, d.groups.device, kinds.reader, kinds.camera), (await lines()).join(' | '));
    const [box, area] = [await palette.boundingBox(), await canvas.locator('xpath=..').boundingBox()];
    check('with all of them open the box scrolls and is not longer than the canvas', box.height <= area.height + 1 && await fitsSideways(palette)
      && await palette.evaluate((element) => element.scrollHeight > element.clientHeight), `${box.height} / ${area.height}`);
    await shot('board-designer-box-open');
    await boxButton(kinds.door).click();
    await boxButton(d.groups.io).focus();
    await page.keyboard.press('Enter');
    check('they close again, with the keyboard too', await isBox(kinds.board, kinds.door, kinds.lock, relays, d.groups.io, kinds.elevator, d.groups.device, kinds.reader, kinds.camera), (await lines()).join(' | '));
    await page.keyboard.press('Space');
    check('and open with it', (await lines()).includes(kinds.wiegand) && await boxButton(d.groups.io).getAttribute('aria-expanded') === 'true');
  });

  await section('what each element is', async () => {
    const heading = async () => (await settings.locator('h5').innerText()).trim();
    for (const usage of [1, 2, 3]) {
      await add(d.doorKinds[usage]);
      check(`${d.doorKinds[usage]}: a door with its usage and what that usage needs`, await heading() === d.doorKinds[usage] && await field(f.title).inputValue() === d.doorKinds[usage]
        && await selectedLabel(settings, inSettings(f.usage)) === t.buildingDoors.usages[usage] && await field(`${f.elevator} *`).count() === Number(usage === 2)
        && await field(`${f.parking} *`).count() + await field(`${f.readerCamera} *`).count() === (usage === 3 ? 2 : 0));
    }
    await chooseOption(settings, field(f.usage), { value: '2' });
    check('with another usage a door that still has the name of its kind gets the new one', await field(f.title).inputValue() === d.doorKinds[2] && await heading() === d.doorKinds[2]);
    await field(f.title).fill(newDoor);
    await chooseOption(settings, field(f.usage), { value: '1' });
    check('and a typed title stays', await field(f.title).inputValue() === newDoor && await heading() === d.doorKinds[1]);
    for (const type of [1, 2, 3]) {
      await add(d.relayKinds[type]);
      check(`${d.relayKinds[type]}: a relay with its type`, await heading() === d.relayKinds[type] && await field(f.title).inputValue() === d.relayKinds[type]
        && await selectedLabel(settings, inSettings(t.relays.fields.relayType)) === t.relays.relayTypes[type]);
    }
    for (const type of Object.keys(t.ioPorts.gpioTypes)) {
      await add(t.ioPorts.gpioTypes[type]);
      check(`${t.ioPorts.gpioTypes[type]}: an IO port with its type`, await heading() === t.ioPorts.gpioTypes[type]
        && await selectedLabel(settings, inSettings(t.ioPorts.fields.gpioType)) === t.ioPorts.gpioTypes[type]);
    }
    await chooseOption(settings, inSettings(t.ioPorts.fields.gpioType), { value: '1' });
    check('its name follows its type too', await field(f.title).inputValue() === t.ioPorts.gpioTypes[1]);
    await add(kinds.wiegand);
    check('a Wiegand port', await heading() === kinds.wiegand);

    const count = await node(d.doorKinds[2]).count();
    await (await element(d.doorKinds[2])).dragTo(canvas, { targetPosition: { x: 420, y: 330 } });
    const [dropped, area] = [await node(d.doorKinds[2]).last().locator('xpath=..').boundingBox(), await canvas.boundingBox()];
    check('an element of a group can be dragged onto the canvas', await node(d.doorKinds[2]).count() === count + 1
      && Math.abs(dropped.x - area.x - 396) < 4 && Math.abs(dropped.y - area.y - 310) < 4, JSON.stringify({ dropped, area }));
    await shot('board-designer-box-elements');
  });

  await section('a board that is not on the canvas yet, and a licence without elevators and parkings', async () => {
    page.once('dialog', (dialog) => dialog.accept()); // the page is left with a change that is not saved
    await page.route('**/api/core/GeneralInfo/GetApplicationInfo', async (route) => {
      const response = await route.fetch();
      const info = await response.json();
      await route.fulfill({ response, json: { ...info, modules: info.modules & ~(ELEVATOR_MODULE | PARKING_MODULE) } });
    });
    await page.goto(`${BASE_URL}/devices/board-designer/${emptyBoard.id}`, { waitUntil: 'commit' });
    await openGroups();
    check('neither the doors nor the equipment of a missing module is offered', await isBox(kinds.board, kinds.door, d.doorKinds[1], kinds.lock, relays, d.groups.io, ports, d.groups.device, kinds.reader), (await lines()).join(' | '));
    const enabled = async () => (await palette.locator('button.guardian-palette-item:enabled').allInnerTexts()).map((text) => text.trim());
    check('before the board nothing else can be added, but the groups open and close', JSON.stringify(await enabled()) === JSON.stringify([kinds.board]) && await boxButton(d.groups.io).isEnabled(), (await enabled()).join(' | '));
    await add(kinds.board);
    check('after it everything else can', !(await enabled()).includes(kinds.board) && (await enabled()).length === (await palette.locator('button.guardian-palette-item').count()) - 1);
    await page.keyboard.press('Control+z');
    check('Ctrl+Z takes the board off the canvas again', JSON.stringify(await enabled()) === JSON.stringify([kinds.board]), (await enabled()).join(' | '));
    await page.keyboard.press('Control+y');
    check('and Ctrl+Y puts it back', !(await enabled()).includes(kinds.board));
  });
}

async function doorPart({ page, shot, settings, add, field, inSettings, notes, node, wires, choose }) {
  let doorId;

  await section('a new door with a chosen reader and its lock', async () => {
    await openDesigner(page, boardId, lobby.title);
    await add(d.doorKinds[1]);
    await field(f.title).fill(newDoor);
    check('the new door gets the first free number', (await field(f.doorNumber).locator('span').first().innerText()).trim() === `${d.kinds.door} 3`);
    check('it starts as an entry door for people without a reader', await selectedLabel(settings, inSettings(f.ioType)) === t.buildingDoors.ioTypes[1]
      && await selectedLabel(settings, inSettings(f.usage)) === t.buildingDoors.usages[1] && await pickerText(field(`${f.readerDevice} *`)) === p.reader.none);
    await saveRefused(page, d.readerRequired);
    check('without a reader it is not saved', !(await world.boardDoors()).some(({ deviceId, doorNumber }) => sameIds([deviceId], [boardId]) && doorNumber === 3));

    await choose(`${f.readerDevice} *`, reader.title);
    check('the settings name the reader with its place', await pickerText(field(`${f.readerDevice} *`)) === `${reader.title} ${world.buildingTitle} · ${world.floorTitle}`, await pickerText(field(`${f.readerDevice} *`)));
    check('and it stands on the canvas with a line to the door', await node(reader.title).isVisible() && await wires('reader').count() === 3);

    await add(d.relayKinds[1]);
    await field(f.title).fill(`${prefix} قفل`);
    await choose(`${d.kinds.door} *`, newDoor);
    await chooseOption(settings, field(d.terminal), { value: '1' });
    await shot('board-designer-new-door');
    await saveDesign(page);
    const row = (await world.boardDoors()).find(({ title }) => title === newDoor);
    doorId = row.id;
    const door = await doorOf(doorId);
    const relays = await api(`/api/core/GuardianControllerRelay/GetAll/${boardId}`);
    check('the door is saved with the chosen reader', row.doorNumber === 3 && sameIds([door.readerDeviceId, door.readerDevice.id], [reader.id, reader.id]) && door.readerDevice.title === reader.title, JSON.stringify(door));
    check('the lock is connected to the door added with it', relays.length === 1 && relays[0].doorId === doorId, JSON.stringify(relays));

    // The same page goes on with the id the server gave: the next save is an edit of that door.
    await add(d.kinds.wiegand);
    await field(f.title).fill(`${prefix} ویگند`);
    await choose(`${d.kinds.door} *`, newDoor);
    await chooseOption(settings, field(d.terminal), { value: '1' });
    await saveDesign(page);
    check('a second save in the same page uses the id of the door', (await api(`/api/core/GuardianControllerWiegand/GetAll/${boardId}`))[0]?.doorId === doorId);
  });

  await section('an elevator door', async () => {
    await node(newDoor).click();
    check('a door for people has neither a camera nor an elevator', await field(f.readerCamera).count() + await field(`${f.elevator} *`).count() === 0);
    await chooseOption(settings, field(f.usage), { value: '2' });
    await saveRefused(page, d.elevatorRequired);
    check('it needs its elevator', (await doorOf(doorId)).doorUsage === 1);
    await choose(`${f.elevator} *`, elevator.title);
    await chooseOption(settings, field(f.ioType), { value: '3' });
    await shot('board-designer-elevator');
    await saveDesign(page);
    const door = await doorOf(doorId);
    check('saved with the elevator and the same reader', door.doorUsage === 2 && door.ioType === 3 && sameIds([door.elevatorId, door.readerDeviceId], [elevator.id, reader.id]), JSON.stringify(door));
  });

  await section('a parking door', async () => {
    await openDesigner(page, boardId, lobby.title);
    await node(newDoor).click();
    check('the saved elevator is shown', (await pickerText(field(`${f.elevator} *`))).startsWith(elevator.title));
    check('no hint of a parking door on another door', await settings.getByText(standaloneHint).count() === 0);
    await chooseOption(settings, field(f.usage), { value: '3' });
    check('a reader of a parking door on a standalone board: the hint', await settings.getByText(standaloneHint).isVisible());
    check('the elevator leaves the door and the canvas', await field(`${f.elevator} *`).count() + await node(elevator.title).count() === 0);
    await saveRefused(page, d.parkingRequired);
    await chooseOption(settings, field(`${f.parking} *`), { value: parking.id });
    check('with a reader the camera may stay empty', await field(f.readerCamera).isVisible() && await field(`${f.readerDevice} *`).isVisible());
    await choose(f.readerCamera, camera.title);
    check('and with a camera the reader', await field(f.readerDevice).isVisible());
    await shot('board-designer-parking');
    await clearButton(field(f.readerDevice), t, reader.title).click();
    check('the camera alone needs no hint: it asks the server itself', await settings.getByText(standaloneHint).count() === 0 && await field(`${f.readerCamera} *`).isVisible());
    check('the reader stays on the canvas without a door, and the page says it is not saved', await node(reader.title).isVisible()
      && await notes.getByText(fill(d.looseEquipment, { count: 1 })).isVisible());
    await saveDesign(page);
    let door = await doorOf(doorId);
    check('saved with the camera alone; the reader is free and stays defined', door.doorUsage === 3 && sameIds([door.parkingId, door.readerCameraId], [parking.id, camera.id])
      && door.readerDeviceId === null && door.readerDevice === null && door.elevatorId === null && (await deviceOf(reader.id)).doorId === null, JSON.stringify(door));

    await choose(f.readerDevice, farReader.title);
    await saveRefused(page, fill(d.failedItem, { title: newDoor, detail: t.buildingDoors.errors['readers-not-in-same-place'] }));
    check('a reader in another place than the camera is refused and named on the door', (await doorOf(doorId)).readerDeviceId === null);
    await choose(f.readerDevice, reader.title);
    await saveDesign(page);
    door = await doorOf(doorId);
    check('a reader in the place of the camera is saved beside it', sameIds([door.readerCameraId, door.readerDeviceId], [camera.id, reader.id]), JSON.stringify(door));

    await clearButton(field(f.readerDevice), t, reader.title).click();
    await clearButton(field(`${f.readerCamera} *`), t, camera.title).click();
    await saveRefused(page, d.readerOrCameraRequired);
    door = await doorOf(doorId);
    check('without both it is not saved', sameIds([door.readerCameraId, door.readerDeviceId], [camera.id, reader.id]) && await field(`${f.readerCamera} *`).isVisible() && await field(`${f.readerDevice} *`).isVisible());
    await chooseOption(settings, field(f.usage), { value: '1' });
    await saveRefused(page, d.readerRequired);
    check('back to a door for people it needs a reader', await field(f.readerCamera).count() === 0);
    await choose(`${f.readerDevice} *`, farReader.title);
    await saveDesign(page);
    door = await doorOf(doorId);
    check('and is saved with another one', door.doorUsage === 1 && sameIds([door.readerDeviceId], [farReader.id]) && door.readerCameraId === null && door.parkingId === null, JSON.stringify(door));
  });
}

async function boardPart({ page, shot, settings, add, field, inSettings, saveButton, status, node, choose }) {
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
    await saveButton.click();
    await page.getByRole('dialog').last().getByRole('button', { name: t.buildingDoors.save }).click();
    const refused = fill(d.failedItem, { title: lobby.title, detail: t.buildingDoors.errors['used-in-access-level'] });
    await status.getByText(refused).waitFor();
    check('a door of a level is not deleted', (await world.boardDoors()).some(({ id }) => id === lobby.id));
    await shot('board-designer-refused');
  });

  await section('a new board with its first door', async () => {
    page.once('dialog', (dialog) => dialog.accept()); // the page is left with a change that is not saved
    await page.goto(`${BASE_URL}/devices/board-designer`, { waitUntil: 'commit' });
    await page.getByRole('button', { name: d.addBoard }).click();
    const dialog = page.getByRole('dialog', { name: t.devices.board.addTitle });
    await waitForOptions(dialog, '#deviceType', 1);
    await page.waitForFunction(() => Number(document.querySelector('#deviceNumber')?.value) > 0);
    const board = await deviceOf(boardId);
    await dialog.locator('#deviceTitle').fill(`${prefix} برد طراح`);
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
    await field(f.title).fill(`${prefix} درب اول`);
    for (let count = 0; count < 3; count += 1) await page.keyboard.press('Control+z');
    check('on a board that is not saved yet Ctrl+Z goes back to the board alone', await page.locator('[data-canvas-item]').count() === 1 && await page.locator('.guardian-board').isVisible());
    for (let count = 0; count < 2; count += 1) await page.keyboard.press('Control+y');
    check('and Ctrl+Y gives back the door with its title', await node(`${prefix} درب اول`).isVisible() && await field(f.title).inputValue() === `${prefix} درب اول`);
    await choose(`${f.readerDevice} *`, boardReader.title);
    await saveDesign(page);
    const door = (await world.boardDoors()).find(({ title }) => title === `${prefix} درب اول`);
    const saved = await deviceOf(door.deviceId);
    check('the board and its door are saved together, with the free reader', saved.title === `${prefix} برد طراح` && JSON.parse(saved.deviceSettingInJson).IsAutomaticDataCollectActive === true
      && door.doorNumber === 1 && sameIds([door.readerDeviceId], [boardReader.id]), JSON.stringify(door));
  });
}

const languagePart = (language, locale, colorScheme, width) => designerPart(results, `${language} ${width}`, async ({ page, shot, node, field, openGroups, palette }) => {
  const texts = locales[language].boardDesigner;
  await openDesigner(page, pushBoard.id, gate.title);
  if (width < 640) await page.locator('button[aria-controls=dashboard-side-menu][aria-expanded=true]').click(); // the menu takes half of a phone
  await shot(`board-designer-box-${language}-${colorScheme}-${width}`);
  await openGroups();
  const names = (await palette.getByRole('button').allInnerTexts()).map((text) => text.trim());
  check(`${language} ${width}: the groups and elements of the box`, [texts.doorKinds, texts.relayKinds, texts.groups].flatMap((group) => Object.values(group)).every((name) => names.includes(name))
    && await fitsSideways(palette) && await fitsSideways(page.locator('html')), names.join(' | '));
  await shot(`board-designer-box-open-${language}-${colorScheme}-${width}`);
  await node(gate.title).click();
  check(`${language} ${width}: the settings of a door fit`, await field(locales[language].buildingDoors.fields.readerCamera).isVisible() && await fitsSideways(page.locator('html')));
  await shot(`board-designer-${language}-${colorScheme}-${width}`);
}, { language, locale, colorScheme, width });

try {
  await Promise.all([
    designerPart(results, 'box', boxPart, { width: 1700 }), designerPart(results, 'doors', doorPart), designerPart(results, 'boards', boardPart),
  ]);
  await Promise.all([
    languagePart('en', 'en-US', 'dark', 1700), languagePart('ar', 'ar-SA', 'light', 390), languagePart('fa', 'fa-IR', 'light', 1366),
  ]);
} finally {
  await world.cleanup();
}
finish();
