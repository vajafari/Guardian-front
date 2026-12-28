// Live check of the board designer (/devices/board-designer, components/GuardianBoardDesigner): a door with its reader, its usage and
// its ports on the canvas. A port is connected to a door added with it (the server gives a new door its own id, so the page reads the id
// back), the reader is defined in the device form (it starts at its board or camera) and saved with the door, an elevator or a parking door needs its elevator or parking,
// a parking door with a reader on a board that does not ask the server says so, and a whole new board is made with its first door. Test data: access-world.mjs (made and deleted through the API).
// Needs GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD (admin), GUARDIAN_API_URL and GUARDIAN_UI_URL.
// node tools/ui-check/board-designer.mjs
import { BASE_URL, openSession } from './session.mjs';
import { createResults, createWorld, fill, fitsSideways, locales, openTab, sameIds } from './access-world.mjs';
import { chooseOption, openSelect, optionTexts, selectedLabel, selectedValue, waitForOptions } from './searchable-select.mjs';

const { check, section, finish } = createResults();
const world = await createWorld('Designer');
const { api, prefix, boardId, lobby, yard } = world;
const t = locales.fa;
const d = t.boardDesigner;
const f = t.buildingDoors.fields;
const newDoor = `${prefix} درب طراح`;
const doorOf = async (id) => api(`/api/core/BuildingDoor/GetById/${id}`);
const standaloneHint = fill(t.buildingDoors.standaloneBoardHint, { standalone: t.devices.connectionModes[1], push: t.devices.connectionModes[2] });
const deviceOf = async (id) => (await api('/api/core/Device/GetFullInfoByIds', { ids: [id] }))[0];

const elevator = await world.addElevator('آسانسور', [1]);
const parking = await world.addParking('پارکینگ');
const camera = await world.addCamera('پلاک خوان');

const parts = (page, texts = t) => {
  const settings = page.getByLabel(texts.boardDesigner.settings, { exact: true });
  return {
    settings,
    palette: page.getByLabel(texts.boardDesigner.equipment, { exact: true }),
    saveButton: page.getByRole('button', { name: texts.buildingDoors.save, exact: true }),
    field: (label) => settings.getByLabel(label, { exact: true }),
    /** The same field for the helpers that look inside `settings` themselves. */
    inSettings: (label) => page.getByLabel(label, { exact: true }),
    status: page.locator('.guardian-designer-status'),
    node: (title) => page.locator(`button.guardian-node-title[title="${title}"]`),
  };
};
async function openDesigner(page, id = boardId, title = lobby.title) {
  await page.goto(`${BASE_URL}/devices/board-designer/${id}`, { waitUntil: 'commit' });
  await parts(page).node(title).waitFor();
}
/** Saves and waits for the answer of the page. */
async function save(page, texts = t) {
  await parts(page, texts).saveButton.click();
  await parts(page, texts).status.getByText(texts.boardDesigner.saved).waitFor();
}
/**
 * Fills in the reader form that is open and puts the reader into the design. A new reader starts at the place of its camera or board, the
 * saved reader of the door at its own: `[building id, floor id]`.
 */
async function useReader(page, ip, place = [world.buildingId, '']) {
  const dialog = page.getByRole('dialog').last();
  await waitForOptions(dialog, '#deviceBuilding', 1);
  const shown = [await selectedValue(dialog, '#deviceBuilding'), await selectedValue(dialog, '#deviceFloor')];
  check(`the form of the reader ${ip} starts at the right place`, JSON.stringify(shown) === JSON.stringify(place), shown.join());
  await waitForOptions(dialog, '#deviceType', 1);
  await chooseOption(dialog, '#deviceType', { value: world.readerType.id });
  await openTab(dialog, t.devices.sections.connection);
  await dialog.locator('#deviceIp').fill(ip);
  await dialog.locator('button[type=submit]').click();
  await dialog.waitFor({ state: 'detached' });
}

try {
  const { page, shot, close } = await openSession();
  page.setDefaultTimeout(8000);
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  const { settings, palette, saveButton, field, inSettings, status, node } = parts(page);
  let doorId;
  let readerId;

  await section('a new door with its reader and its lock', async () => {
    await openDesigner(page);
    await palette.locator('[data-kind=door]').click();
    await field(f.title).fill(newDoor);
    check('the new door gets the first free number', (await field(f.doorNumber).locator('span').first().innerText()).trim() === `${d.kinds.door} 3`);
    check('it starts as an entry door for people without a reader', await selectedLabel(settings, inSettings(f.ioType)) === t.buildingDoors.ioTypes[1]
      && await selectedLabel(settings, inSettings(f.usage)) === t.buildingDoors.usages[1] && await settings.getByText(d.noReader).isVisible());
    await saveButton.click();
    await status.getByText(d.readerRequired).waitFor();
    check('without a reader it is not saved', !(await world.boardDoors()).some(({ doorNumber }) => doorNumber === 3));

    await settings.getByRole('button', { name: d.addReader }).click();
    const dialog = page.getByRole('dialog', { name: t.devices.reader.addTitle });
    await waitForOptions(dialog, '#deviceType', 1);
    await page.waitForFunction(() => Number(document.querySelector('#deviceNumber')?.value) > 0);
    check('the reader is named after the door, and a board is not offered', await dialog.locator('#deviceTitle').inputValue() === newDoor
      && (await optionTexts(dialog, '#deviceType')).every((title) => !title.includes('Guardian')));
    await shot('board-designer-reader');
    await useReader(page, '10.94.0.1');
    check('the design names the reader', (await settings.innerText()).includes(newDoor) && await settings.getByRole('button', { name: d.editReader }).isVisible()
      && await settings.getByRole('button', { name: d.removeReader }).count() === 0);

    await palette.getByRole('button', { name: d.kinds.lock, exact: true }).click();
    await field(f.title).fill(`${prefix} قفل`);
    await chooseOption(settings, settings.getByLabel(new RegExp(`^${d.kinds.door}`)), { label: newDoor });
    await chooseOption(settings, field(d.terminal), { value: '1' });
    await shot('board-designer-new-door');
    await save(page);
    const row = (await world.boardDoors()).find(({ doorNumber }) => doorNumber === 3);
    doorId = row.id;
    const door = await doorOf(doorId);
    readerId = door.readerDevice.id;
    const relays = await api(`/api/core/GuardianControllerRelay/GetAll/${boardId}`);
    check('the door and its reader are saved', door.title === newDoor && door.readerDevice.deviceIp === '10.94.0.1' && door.readerDevice.title === newDoor, JSON.stringify(door));
    check('the lock is connected to the door added with it', relays.length === 1 && relays[0].doorId === doorId, JSON.stringify(relays));

    // The same page goes on with the id the server gave: the next save is an edit of that door.
    await palette.locator('[data-kind=wiegand]').click();
    await field(f.title).fill(`${prefix} ویگند`);
    await chooseOption(settings, settings.getByLabel(new RegExp(`^${d.kinds.door}`)), { label: newDoor });
    await chooseOption(settings, field(d.terminal), { value: '1' });
    await save(page);
    check('a second save in the same page uses the id of the door', (await api(`/api/core/GuardianControllerWiegand/GetAll/${boardId}`))[0]?.doorId === doorId);
  });

  await section('its reader and its usage are edited', async () => {
    await node(newDoor).click();
    await settings.getByRole('button', { name: d.editReader }).click();
    const dialog = page.getByRole('dialog').last();
    await waitForOptions(dialog, '#deviceType', 1);
    await openTab(dialog, t.devices.sections.connection);
    await dialog.locator('#deviceIp').fill('10.94.0.2');
    await dialog.locator('button[type=submit]').click();
    await dialog.waitFor({ state: 'detached' });
    await chooseOption(settings, field(f.usage), { value: '2' });
    await saveButton.click();
    await status.getByText(d.elevatorRequired).waitFor();
    check('an elevator door needs its elevator', (await doorOf(doorId)).doorUsage === 1);
    await chooseOption(settings, field(`${f.elevator} *`), { value: elevator.id });
    await chooseOption(settings, field(f.ioType), { value: '3' });
    await save(page);
    const door = await doorOf(doorId);
    check('saved with the elevator and the change of the same reader', door.doorUsage === 2 && door.ioType === 3 && sameIds([door.elevatorId, door.readerDevice.id], [elevator.id, readerId])
      && door.readerDevice.deviceIp === '10.94.0.2', JSON.stringify(door));
  });

  await section('a parking door with a camera', async () => {
    await openDesigner(page);
    await node(newDoor).click();
    check('the saved elevator is shown', await selectedValue(settings, inSettings(`${f.elevator} *`)) === elevator.id);
    check('no hint of a parking door on another door', await settings.getByText(standaloneHint).count() === 0);
    await chooseOption(settings, field(f.usage), { value: '3' });
    check('a reader of a parking door on a standalone board: the hint', await settings.getByText(standaloneHint).isVisible());
    await saveButton.click();
    await status.getByText(d.parkingRequired).waitFor();
    check('a parking door needs its parking', await field(`${f.elevator} *`).count() === 0);
    await chooseOption(settings, field(`${f.parking} *`), { value: parking.id });
    await chooseOption(settings, field(f.readerCamera), { value: camera.id });
    await shot('board-designer-parking');

    // The camera is taken on the canvas before anything is saved.
    await node(yard.title).click();
    await chooseOption(settings, field(f.usage), { value: '3' });
    const list = await openSelect(settings, field(f.readerCamera));
    check('a camera chosen for one door is closed for the others', await list.locator(`[role=option][data-value="${camera.id}"]`).getAttribute('aria-disabled') === 'true');
    await page.keyboard.press('Escape');
    await chooseOption(settings, field(f.usage), { value: '1' });

    await node(newDoor).click();
    await settings.getByRole('button', { name: d.removeReader }).click();
    check('a parking door may go without the device', await settings.getByText(d.noReader).isVisible() && await settings.getByRole('button', { name: d.addReader }).isVisible());
    check('the camera alone needs no hint: it asks the server itself', await settings.getByText(standaloneHint).count() === 0);
    await save(page);
    let door = await doorOf(doorId);
    check('saved with the camera alone; the device is deleted', door.doorUsage === 3 && sameIds([door.parkingId, door.readerCameraId], [parking.id, camera.id]) && door.readerDevice === null
      && door.elevatorId === null && !await deviceOf(readerId), JSON.stringify(door));

    await settings.getByRole('button', { name: d.addReader }).click();
    await useReader(page, '10.94.0.4', [world.buildingId, world.floorId]);
    await save(page);
    door = await doorOf(doorId);
    check('a reader next to the camera is saved in the place of the camera', sameIds([door.readerCameraId, door.readerDevice?.buildingId, door.readerDevice?.buildingFloorId], [camera.id, world.buildingId, world.floorId]), JSON.stringify(door));
    await settings.getByRole('button', { name: d.editReader }).click();
    const editor = page.getByRole('dialog').last();
    await waitForOptions(editor, '#deviceBuilding', 1);
    await waitForOptions(editor, '#deviceType', 1);
    await chooseOption(editor, '#deviceFloor', { value: '' });
    await editor.locator('button[type=submit]').click();
    await editor.waitFor({ state: 'detached' });
    await saveButton.click();
    await status.getByText(fill(d.failedItem, { title: newDoor, detail: t.buildingDoors.errors['readers-not-in-same-place'] })).waitFor();
    check('apart from the camera it is refused and named on the door', sameIds([(await doorOf(doorId)).readerDevice.buildingFloorId], [world.floorId]));
    await settings.getByRole('button', { name: d.removeReader }).click();

    await chooseOption(settings, field(f.usage), { value: '1' });
    await saveButton.click();
    await status.getByText(d.readerRequired).waitFor();
    check('back to a door for people it needs a reader again', true);
    await settings.getByRole('button', { name: d.addReader }).click();
    await useReader(page, '10.94.0.3', [world.buildingId, world.floorId]); // the saved reader of the door comes back
    await save(page);
    door = await doorOf(doorId);
    check('and is saved with it', door.doorUsage === 1 && door.readerDevice.deviceIp === '10.94.0.3' && door.readerCameraId === null && door.parkingId === null, JSON.stringify(door));
  });

  await section('a parking door of a push board', async () => {
    const pushBoard = await world.addBoard('برد پوش', { connectionMode: 2 });
    const gate = await world.addDoor(1, 'درب راهبند', { deviceId: pushBoard.id, doorUsage: 3, parkingId: parking.id });
    await openDesigner(page, pushBoard.id, gate.title);
    await node(gate.title).click();
    check('its parking is shown, without the hint', await selectedValue(settings, inSettings(`${f.parking} *`)) === parking.id && await settings.getByRole('button', { name: d.editReader }).isVisible()
      && await settings.getByText(standaloneHint).count() === 0);
    const list = await openSelect(settings, inSettings(`${f.parking} *`));
    check('the parking is listed with its building', (await list.locator(`[role=option][data-value="${parking.id}"]`).innerText()).includes(world.buildingTitle));
    await page.keyboard.press('Escape');
  });

  await section('what the server refuses is named on its item', async () => {
    await openDesigner(page);
    await node(lobby.title).click();
    await settings.getByRole('button', { name: t.common.delete }).click();
    await saveButton.click();
    await page.getByRole('dialog').last().getByRole('button', { name: t.buildingDoors.save }).click();
    const refused = fill(d.failedItem, { title: lobby.title, detail: t.buildingDoors.errors['used-in-access-level'] });
    await status.getByText(refused).waitFor();
    check('a door of a level is not deleted', (await world.boardDoors()).some(({ id }) => id === lobby.id));
    await shot('board-designer-refused');
  });

  await section('a new board with its first door', async () => {
    await page.goto(`${BASE_URL}/devices/board-designer`, { waitUntil: 'commit' });
    page.once('dialog', (dialog) => dialog.accept());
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
    await palette.locator('[data-kind=door]').click();
    await field(f.title).fill(`${prefix} درب اول`);
    await settings.getByRole('button', { name: d.addReader }).click();
    const reader = page.getByRole('dialog', { name: t.devices.reader.addTitle });
    await page.waitForFunction(() => Number(document.querySelector('#deviceNumber')?.value) > 0);
    const readerNumber = Number(await reader.locator('#deviceNumber').inputValue());
    await useReader(page, '10.94.0.10');
    await save(page);
    const door = (await world.boardDoors()).find(({ title }) => title === `${prefix} درب اول`);
    const saved = await deviceOf(door.deviceId);
    check('the board, its door and the reader are saved together', saved.title === `${prefix} برد طراح` && JSON.parse(saved.deviceSettingInJson).IsAutomaticDataCollectActive === true
      && door.doorNumber === 1 && door.readerDeviceTitle === `${prefix} درب اول`, JSON.stringify(door));
    check('the reader is not given the number of the unsaved board', readerNumber !== saved.deviceNumber && (await deviceOf(door.readerDeviceId)).deviceNumber === readerNumber, `${readerNumber} / ${saved.deviceNumber}`);
  });
  check('no page error', pageErrors.length === 0, pageErrors.join(' | '));
  await close();

  await Promise.all([['en', 'en-US', 'dark', 1440], ['ar', 'ar-SA', 'light', 390]].map(([language, locale, colorScheme, width]) =>
    section(`${language} ${width}`, async () => {
      const session = await openSession({ locale, colorScheme });
      session.page.setDefaultTimeout(15000);
      await session.page.evaluate((code) => localStorage.setItem('guardian.language', code), language);
      await session.page.setViewportSize({ width, height: 900 });
      await openDesigner(session.page);
      const own = parts(session.page, locales[language]);
      await own.node(yard.title).click();
      await chooseOption(own.settings, own.field(locales[language].buildingDoors.fields.usage), { value: '3' });
      check(`${language} ${width}: the settings of a door fit`, await own.field(locales[language].buildingDoors.fields.readerCamera).isVisible() && await fitsSideways(session.page.locator('html')));
      await session.shot(`board-designer-${language}-${colorScheme}-${width}`);
      await session.close();
    })));
} finally {
  await world.cleanup();
}
finish();
