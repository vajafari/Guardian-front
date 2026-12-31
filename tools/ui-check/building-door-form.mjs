// Live check of the door form (components/BuildingDoorFormDialog): a door chooses its reader, elevator and plate camera on a grid from the
// ones that are already defined, each by the usage of the door; what is taken off a door stays defined; the direction of a door, which may be
// none for every door but a parking door; the hint on a board that does not ask the server, the special feature, the read-only levels, lists
// that fail and what the server refuses.
// The parts run at the same time, each on doors of its own. Test data: access-world.mjs (made and deleted through the API).
// Needs GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD (admin), GUARDIAN_API_URL and GUARDIAN_UI_URL.
// node tools/ui-check/building-door-form.mjs
import { BASE_URL, browserPart } from './session.mjs';
import { createResults, createWorld, fill, fitsSideways, formReady, locales, openTab, sameIds, selectedTab } from './access-world.mjs';
import {
  chooseRecords, clearButton, confirmPicker, findRecord, openPicker, pickerMessage, pickerText, refusal, selectableOnly,
} from './equipment-picker-helpers.mjs';
import { chooseOption, isValid, openSelect, optionTexts, optionValues, selectedLabel, waitForOptions } from './searchable-select.mjs';

const results = createResults();
const { check, finish } = results;
const world = await createWorld('Door');
const { api, prefix, boardId, lobby, yard } = world;
const DOOR_URL = '/api/core/BuildingDoor';
const t = locales.fa;
const d = t.buildingDoors;
const f = d.fields;
const p = t.equipmentPicker;
const place = `${world.buildingTitle} · ${world.floorTitle}`;
const standaloneHint = fill(d.standaloneBoardHint, { standalone: t.devices.connectionModes[1], push: t.devices.connectionModes[2] });
const doorOf = (id) => api(`${DOOR_URL}/GetById/${id}`);
const doorByNumber = async (board, number) => (await world.boardDoors()).find((door) => sameIds([door.deviceId], [board]) && door.doorNumber === number);
const deviceOf = async (id) => (await api('/api/core/Device/GetFullInfoByIds', { ids: [id] }))[0];
/** A reader that is still defined and that no door has. */
const isFree = async (id) => (await deviceOf(id))?.doorId === null;

// ---------- what a door can choose, and the boards of the parts ----------
const otherBuilding = await world.addBuilding('برج دو');
const farPlace = { buildingId: otherBuilding.id, buildingFloorId: null };
const elevator = await world.addElevator('آسانسور', [1, 2]);
const parking = await world.addParking('پارکینگ');
const cameras = {
  gate: await world.addCamera('پلاک خوان ورودی'), exit: await world.addCamera('پلاک خوان خروجی'), watch: await world.addCamera('نظارتی', { cameraTask: 1 }),
};
const readers = {
  store: await world.addReader('ریدر انبار'), spare: await world.addReader('ریدر یدکی'), far: await world.addReader('ریدر دور', farPlace),
  shared: await world.addReader('ریدر مشترک'), gone: await world.addReader('ریدر حذفی'),
};
const people = await world.addBoard('برد اشخاص');
const first = await world.addDoor(1, 'درب یک', { deviceId: people.id });
const gateBoard = await world.addBoard('برد راهبند');
const gate = await world.addDoor(1, 'درب راهبند', { deviceId: gateBoard.id, doorUsage: 2, elevatorId: elevator.id });
const cabin = await world.addDoor(1, 'درب کابین', { doorUsage: 2, elevatorId: elevator.id });
const gates = await world.addBoard('برد پارکینگ');
const exit = await world.addDoor(1, 'درب خروجی', { deviceId: gates.id, doorUsage: 3, parkingId: parking.id, readerCameraId: cameras.exit.id });
const push = await world.addBoard('برد پوش', { connectionMode: 2, ...farPlace });
const strict = await world.addBoard('برد شلوغ');
const busy = await world.addDoor(1, 'درب شلوغ', { deviceId: strict.id });
const spareDoor = await world.addDoor(3, 'درب موقت');
const inactive = await world.addLevel('خاموش', [lobby], { isActive: false });
const group = await world.addGroup('مدیران', [world.residents]);

// ---------- the page of a board and the form ----------
const doorRow = (page, title) => page.locator('tbody tr', { has: page.locator('td', { hasText: new RegExp(`^${title}$`) }) });
async function openBoard(page, id, doorTitle) {
  await page.goto(`${BASE_URL}/devices/${id}`, { waitUntil: 'commit' });
  await doorRow(page, doorTitle).waitFor();
}
async function openAdd(page) {
  await page.getByRole('button', { name: d.addButton }).click();
  const dialog = page.getByRole('dialog', { name: d.addTitle });
  await formReady(dialog);
  return dialog;
}
async function openDoor(page, title, texts = t) {
  await doorRow(page, title).getByRole('button', { name: texts.buildingDoors.editTitle }).click();
  const dialog = page.getByRole('dialog', { name: `${texts.buildingDoors.editTitle} - ${title}` });
  await formReady(dialog);
  return dialog;
}
const submit = (dialog) => dialog.locator('button[type=submit]').click();
/** Saves; the form closes when the answer is good. */
async function save(page, dialog) {
  const answered = page.waitForResponse((response) => response.url().includes(`${DOOR_URL}/Save/`));
  await submit(dialog);
  const response = await answered;
  if (response.status() === 200) await dialog.waitFor({ state: 'detached' });
  return { status: response.status(), body: response.request().postDataJSON() };
}
/** Saves something that the server refuses: the reason stands above the buttons and the open tab is `tab`. */
async function isRefused(page, dialog, reason, tab = d.tabs.details) {
  const { status } = await save(page, dialog);
  await dialog.getByText(d.errors[reason], { exact: true }).waitFor();
  return status === 500 && await selectedTab(dialog) === tab;
}
/** The directions that the form offers, in their order. */
const directions = async (dialog) => (await optionValues(dialog, '#doorIoType')).join();
const closeForm = async (page, dialog) => {
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'detached' });
};
/** The picker fields of the form. */
const fieldsOf = (dialog) => {
  const field = (id) => dialog.locator(`#${id}`);
  return { reader: field('doorReader'), camera: field('doorReaderCamera'), elevator: field('doorElevator') };
};

async function peoplePart({ page, shot }) {
  await openBoard(page, people.id, first.title);
  let dialog = await openAdd(page);
  let { reader, camera, elevator: elevatorField } = fieldsOf(dialog);
  check('three tabs', JSON.stringify(await dialog.getByRole('tab').allInnerTexts()) === JSON.stringify([d.tabs.details, d.tabs.accessFeature, d.tabs.accessLevels]));
  check('the board is the one of the page and cannot change', await dialog.locator('#doorBoard').isDisabled() && await selectedLabel(dialog, '#doorBoard') === people.title);
  await page.waitForFunction(() => document.querySelector('#doorNumber')?.value === '2');
  check('it gets the first free number and starts as an entry door for people', await selectedLabel(dialog, '#doorIoType') === d.ioTypes[1] && await selectedLabel(dialog, '#doorUsage') === d.usages[1]
    && await dialog.locator('#doorElevator, #doorParking, #doorReaderCamera').count() === 0);
  check('the directions and the usages', JSON.stringify(await optionTexts(dialog, '#doorIoType')) === JSON.stringify([d.ioTypes[1], d.ioTypes[2], d.ioTypes[3], d.ioTypes[0]])
    && JSON.stringify(await optionTexts(dialog, '#doorUsage')) === JSON.stringify([d.usages[1], d.usages[3]]), await optionTexts(dialog, '#doorUsage'));
  await shot('building-door-add');
  await openTab(dialog, d.tabs.accessLevels);
  check('a new door is in no level yet', await dialog.getByText(d.accessLevels.empty).isVisible());
  await submit(dialog);
  check('a missing title brings the details forward', await selectedTab(dialog) === d.tabs.details);

  const title = `${prefix} درب انبار`;
  await dialog.locator('#doorTitle').fill(title);
  let isSent = false;
  page.on('request', (request) => { isSent ||= request.url().includes(`${DOOR_URL}/Save/`); });
  await submit(dialog);
  await page.waitForTimeout(300);
  check('its reader is required: nothing is sent', !isSent && await pickerText(reader) === p.reader.none && await pickerMessage(reader) === p.reader.required);
  const picker = await openPicker(reader, f.readerDevice);
  check('only the readers that can be chosen are listed', await selectableOnly(picker, t).isChecked() && await picker.locator('input.grid-view-checkbox:disabled').count() === 0);
  await selectableOnly(picker, t).uncheck();
  check('in the list of all readers those without a door come first', !await picker.locator('tr.grid-view-row').first().locator('input.grid-view-checkbox').isDisabled());
  const taken = await findRecord(picker, t, first.readerDeviceTitle);
  await taken.locator('td').nth(2).click();
  check('a reader of another door names that door, cannot be chosen and says why', (await taken.innerText()).includes(first.title) && await taken.locator('input.grid-view-checkbox').isDisabled()
    && await refusal(picker).innerText() === fill(p.reader.taken, { title: first.readerDeviceTitle, door: first.title }), await refusal(picker).innerText());
  const titleFilter = picker.getByLabel(fill(t.gridView.filterColumn, { column: t.devices.fields.title }), { exact: true });
  await titleFilter.fill(people.title);
  await titleFilter.press('Enter');
  await picker.getByText(p.reader.empty).waitFor();
  check('a board is not offered as a reader', await picker.locator('tr.grid-view-row').count() === 0);
  await (await findRecord(picker, t, readers.store.title)).locator('input.grid-view-checkbox').check();
  check('the choice is named before it is confirmed', await picker.getByText(fill(t.picker.chosen, { name: readers.store.title })).isVisible());
  await shot('building-door-reader-picker');
  await confirmPicker(picker, t);
  check('the field shows the reader and where it is', await pickerText(reader) === `${readers.store.title} ${place}`, await pickerText(reader));
  const added = await save(page, dialog);
  let door = await doorOf((await doorByNumber(people.id, 2)).id);
  check('saved: the door names its reader, which stays as it was', added.status === 200 && door.title === title && door.ioType === 1 && door.doorUsage === 1
    && sameIds([added.body.readerDeviceId, door.readerDeviceId], [readers.store.id, readers.store.id]) && added.body.readerCameraId === null && added.body.elevatorId === null
    && !('readerDevice' in added.body) && (await deviceOf(readers.store.id)).title === readers.store.title, JSON.stringify(added.body));
  // The table reads the doors again after the save, so the new row may come a moment later.
  await doorRow(page, title).waitFor();
  const row = await doorRow(page, title).locator('td').allInnerTexts();
  check('and the table of the board shows it', JSON.stringify(row.slice(0, 7)) === JSON.stringify(['2', title, d.ioTypes[1], d.usages[1], readers.store.title, '—', t.common.yes]), row.join(' | '));

  dialog = await openDoor(page, title);
  ({ reader } = fieldsOf(dialog));
  check('the number of a saved door cannot change', await dialog.locator('#doorNumber').isDisabled());
  await chooseOption(dialog, '#doorIoType', { value: '3' });
  await dialog.locator('#doorHeldTimeout').fill('40');
  let again = await openPicker(reader, f.readerDevice);
  await selectableOnly(again, t).uncheck();
  const screen = page.viewportSize();
  await page.setViewportSize({ width: 1366, height: 650 });
  const confirm = await again.getByRole('button', { name: t.common.confirmTitle, exact: true }).boundingBox();
  const rows = again.locator('.grid-view-scroll');
  check('on a laptop only the rows of the picker scroll: its confirm button is in view', confirm.y + confirm.height <= 650
    && await rows.evaluate((element) => element.scrollHeight > element.clientHeight), JSON.stringify(confirm));
  await shot('building-door-reader-picker-laptop');
  await page.setViewportSize(screen);
  check('the picker opens with the reader of the door ticked', await (await findRecord(again, t, readers.store.title)).locator('input.grid-view-checkbox').isChecked());
  await page.keyboard.press('Escape');
  await again.waitFor({ state: 'detached' });
  check('Escape closes the picker alone', await dialog.isVisible() && (await pickerText(reader)).startsWith(readers.store.title));
  again = await openPicker(reader, f.readerDevice);
  await (await findRecord(again, t, readers.spare.title)).locator('td').nth(2).dblclick();
  await again.waitFor({ state: 'detached' });
  check('a double click chooses another reader', (await pickerText(reader)).startsWith(readers.spare.title));
  await save(page, dialog);
  door = await doorOf(door.id);
  check('the door has the other reader; the first one is free and stays defined', door.ioType === 3 && door.doorHeldTimeoutInSecond === 40
    && sameIds([door.readerDeviceId], [readers.spare.id]) && await isFree(readers.store.id), JSON.stringify(door));

  // An elevator door is not on one board with an active door for people, so the other door of the board is turned off first.
  await api(`${DOOR_URL}/Save/1`, { ...await doorOf(first.id), isActive: false });
  dialog = await openDoor(page, title);
  ({ reader, camera, elevator: elevatorField } = fieldsOf(dialog));
  await chooseOption(dialog, '#doorUsage', { value: '2' });
  check('an elevator door asks for its elevator and keeps its reader', await pickerMessage(elevatorField) === p.elevator.required && await dialog.getByText(d.elevatorHint).isVisible()
    && (await pickerText(reader)).startsWith(readers.spare.title) && await camera.count() === 0);
  check('and is neither an entry nor an exit, until another direction is chosen', await selectedLabel(dialog, '#doorIoType') === d.ioTypes[0] && await directions(dialog) === '1,2,3,0', await selectedLabel(dialog, '#doorIoType'));
  await chooseRecords(elevatorField, t, f.elevator, elevator.title);
  check('the field shows the elevator and its building', await pickerText(elevatorField) === `${elevator.title} ${world.buildingTitle}`, await pickerText(elevatorField));
  await shot('building-door-elevator');
  await save(page, dialog);
  door = await doorOf(door.id);
  check('saved with the elevator and without a direction', door.doorUsage === 2 && door.ioType === 0 && sameIds([door.elevatorId, door.readerDeviceId], [elevator.id, readers.spare.id]) && door.parkingId === null, JSON.stringify(door));
  await doorRow(page, title).filter({ hasText: elevator.title }).waitFor();
  const cells = await doorRow(page, title).locator('td').allInnerTexts();
  check('the table names the elevator and says that there is no direction', cells[2] === d.ioTypes[0] && cells[3] === `${d.usages[2]} — ${elevator.title}`, cells.join(' | '));

  dialog = await openDoor(page, title);
  check('the form shows the saved «هیچ‌کدام»', await selectedLabel(dialog, '#doorIoType') === d.ioTypes[0]);
  await chooseOption(dialog, '#doorUsage', { value: '3' });
  check('as a parking door it is an entry door again, and «هیچ‌کدام» cannot be chosen', await selectedLabel(dialog, '#doorIoType') === d.ioTypes[1] && await directions(dialog) === '1,2,3', await selectedLabel(dialog, '#doorIoType'));
  await chooseOption(dialog, '#doorUsage', { value: '1' });
  check('and as a door for people too', await selectedLabel(dialog, '#doorIoType') === d.ioTypes[1]);
  await chooseOption(dialog, '#doorIoType', { value: '0' });
  await shot('building-door-no-direction');
  const none = await save(page, dialog);
  door = await doorOf(door.id);
  check('a door for people can have no direction either', none.status === 200 && none.body.ioType === 0 && door.ioType === 0 && door.doorUsage === 1 && door.elevatorId === null, JSON.stringify(door));
}

async function parkingPart({ page, shot }) {
  const oldReader = gate.readerDeviceId;
  await openBoard(page, gateBoard.id, gate.title);
  let dialog = await openDoor(page, gate.title);
  let { reader, camera, elevator: elevatorField } = fieldsOf(dialog);
  check('the saved elevator and reader are shown', await pickerText(elevatorField) === `${elevator.title} ${world.buildingTitle}` && await pickerText(reader) === `${gate.readerDeviceTitle} ${place}`,
    `${await pickerText(elevatorField)} / ${await pickerText(reader)}`);
  check('only a parking door has a camera', await camera.count() === 0);
  const direction = await selectedLabel(dialog, '#doorIoType');
  await chooseOption(dialog, '#doorUsage', { value: '3' });
  check('the elevator goes, the parking comes', await elevatorField.count() === 0 && !await isValid(dialog, '#doorParking'));
  check('a direction that was saved with an elevator door stays, and a parking door cannot be without one', direction === d.ioTypes[1] && await selectedLabel(dialog, '#doorIoType') === direction
    && await directions(dialog) === '1,2,3', direction);
  check('a reader on a standalone board: a warning that the board does not ask the server', await dialog.getByText(standaloneHint).isVisible() && await dialog.getByText(d.parkingHint).count() === 0);
  const list = await openSelect(dialog, '#doorParking');
  check('the parking is listed with its building', (await list.locator(`[role=option][data-value="${parking.id}"]`).innerText()).includes(world.buildingTitle));
  await page.keyboard.press('Escape');
  await chooseOption(dialog, '#doorParking', { value: parking.id });

  const picker = await openPicker(camera, f.readerCamera);
  await selectableOnly(picker, t).uncheck();
  const taken = await findRecord(picker, t, cameras.exit.title);
  await taken.locator('td').nth(2).click();
  check('a camera of another door names that door, cannot be chosen and says why', (await taken.innerText()).includes(exit.title) && await taken.locator('input.grid-view-checkbox').isDisabled()
    && await refusal(picker).innerText() === fill(p.camera.taken, { title: cameras.exit.title, door: exit.title }), await refusal(picker).innerText());
  const titleFilter = picker.getByLabel(fill(t.gridView.filterColumn, { column: t.devices.fields.title }), { exact: true });
  await titleFilter.fill(cameras.watch.title);
  await titleFilter.press('Enter');
  await picker.getByText(p.camera.empty).waitFor();
  check('a camera that only watches is not offered', await picker.locator('tr.grid-view-row').count() === 0);
  await (await findRecord(picker, t, cameras.gate.title)).locator('input.grid-view-checkbox').check();
  await confirmPicker(picker, t);
  check('the camera stands beside the reader, with its place', await pickerText(camera) === `${cameras.gate.title} ${place}` && await dialog.getByText(d.parkingReadersHint).isVisible(), await pickerText(camera));
  await shot('building-door-parking');
  await save(page, dialog);
  let door = await doorOf(gate.id);
  check('saved with both', door.doorUsage === 3 && sameIds([door.parkingId, door.readerCameraId, door.readerDeviceId], [parking.id, cameras.gate.id, oldReader]) && door.elevatorId === null);

  dialog = await openDoor(page, gate.title);
  ({ reader, camera } = fieldsOf(dialog));
  // The form does not offer it, so the check changes what is sent.
  await page.route(`**${DOOR_URL}/Save/**`, (route) => route.continue({ postData: JSON.stringify({ ...route.request().postDataJSON(), ioType: 0 }) }));
  check('the server refuses a parking door without a direction, and the form says so', await isRefused(page, dialog, 'io-type-invalid') && (await doorOf(gate.id)).ioType === 1);
  await shot('building-door-parking-no-direction');
  await page.unroute(`**${DOOR_URL}/Save/**`);
  await chooseRecords(reader, t, f.readerDevice, readers.far.title);
  check('a reader in another place than the camera is refused', await isRefused(page, dialog, 'readers-not-in-same-place') && sameIds([(await doorOf(gate.id)).readerDeviceId], [oldReader]));
  await shot('building-door-readers-apart');
  await clearButton(reader, t, readers.far.title).click();
  check('without the reader the camera is enough, and it asks the server itself: no warning', await pickerMessage(reader) === '' && await dialog.getByText(d.parkingHint).isVisible() && await dialog.getByText(standaloneHint).count() === 0
    && await clearButton(camera, t, cameras.gate.title).count() === 0);
  await shot('building-door-camera-only');
  const alone = await save(page, dialog);
  door = await doorOf(gate.id);
  check('saved with the camera alone; the reader is free and stays defined', alone.body.readerDeviceId === null && door.readerDeviceId === null && sameIds([door.readerCameraId], [cameras.gate.id]) && await isFree(oldReader));

  dialog = await openDoor(page, gate.title);
  ({ reader, camera } = fieldsOf(dialog));
  check('it opens without a reader', await pickerText(reader) === p.reader.none && (await pickerText(camera)).startsWith(cameras.gate.title));
  await chooseRecords(reader, t, f.readerDevice, gate.readerDeviceTitle);
  await clearButton(camera, t, cameras.gate.title).click();
  check('and the other way round', await pickerMessage(camera) === '' && await clearButton(reader, t, gate.readerDeviceTitle).count() === 0);
  await save(page, dialog);
  door = await doorOf(gate.id);
  check('saved with the reader alone', door.readerCameraId === null && sameIds([door.readerDeviceId], [oldReader]));

  await openBoard(page, gates.id, exit.title);
  dialog = await openDoor(page, exit.title);
  ({ reader, camera } = fieldsOf(dialog));
  await chooseOption(dialog, '#doorUsage', { value: '1' });
  check('back to a door for people the camera and the parking go', await camera.count() + await dialog.locator('#doorParking').count() === 0);
  await save(page, dialog);
  door = await doorOf(exit.id);
  check('and leave the door', door.doorUsage === 1 && door.readerCameraId === null && door.parkingId === null && sameIds([door.readerDeviceId], [exit.readerDeviceId]));
}

async function boardPart({ page, shot }) {
  await page.goto(`${BASE_URL}/doors`, { waitUntil: 'commit' });
  const dialog = await openAdd(page);
  const { reader, camera } = fieldsOf(dialog);
  await waitForOptions(dialog, '#doorBoard', 2);
  await chooseOption(dialog, '#doorBoard', { value: gates.id });
  await dialog.locator('#doorTitle').fill(`${prefix} درب تازه`);
  await chooseOption(dialog, '#doorUsage', { value: '3' });
  await chooseOption(dialog, '#doorParking', { value: parking.id });
  await submit(dialog);
  check('a parking door asks for a reader or a camera', await pickerMessage(reader) === d.readerOrCameraRequired && await pickerMessage(camera) === d.readerOrCameraRequired);
  await shot('building-door-nothing-chosen');
  check('without a reader the plain hint', await dialog.getByText(d.parkingHint).isVisible() && await dialog.getByText(standaloneHint).count() === 0);
  await chooseRecords(reader, t, f.readerDevice, readers.shared.title);
  check('with a reader on a standalone board: the warning', await dialog.getByText(standaloneHint).isVisible() && await dialog.getByText(d.parkingHint).count() === 0);
  await chooseOption(dialog, '#doorBoard', { value: push.id });
  check('on a push board: the plain hint, and the reader stays', await dialog.getByText(d.parkingHint).isVisible() && await dialog.getByText(standaloneHint).count() === 0
    && (await pickerText(reader)).startsWith(readers.shared.title));

  await chooseOption(dialog, '#doorBoard', { value: strict.id });
  await page.waitForFunction(() => document.querySelector('#doorNumber')?.value === '2');
  await chooseOption(dialog, '#doorUsage', { value: '1' });
  await dialog.locator('#doorNumber').fill('1');
  check('a used door number is refused', await isRefused(page, dialog, 'door-number-duplicate'));
  await dialog.locator('#doorNumber').fill('9');
  check('and a number outside the model of the board', await isRefused(page, dialog, 'door-number-out-of-board-model'));
  await dialog.locator('#doorNumber').fill('2');
  await api(`${DOOR_URL}/Save/1`, { ...await doorOf(busy.id), readerDeviceId: readers.shared.id });
  check('a reader that another door took in the meantime is refused', await isRefused(page, dialog, 'reader-used-by-another-door'));
  await chooseRecords(reader, t, f.readerDevice, readers.gone.title);
  await api(`/api/core/Device/Delete/${readers.gone.id}`, {});
  check('and a reader that was deleted in the meantime', await isRefused(page, dialog, 'board-or-reader-not-found'));
  await closeForm(page, dialog);
  check('nothing was saved', !await doorByNumber(strict.id, 2));
}

async function restPart({ page, shot }) {
  await openBoard(page, boardId, lobby.title);
  const levels = await openDoor(page, lobby.title);
  await openTab(levels, d.tabs.accessLevels);
  const texts = await levels.locator('[role=tabpanel]:not([hidden]) tbody tr').allInnerTexts();
  check('exactly the levels of the door', texts.length === 3 && [world.residents.title, world.wholeSite.title, inactive.title].every((title) => texts.some((text) => text.includes(title))), texts.join(' | '));
  check('an inactive level is marked', texts.find((text) => text.includes(inactive.title))?.trim().endsWith(t.common.no));
  check('nothing can be changed there', await levels.locator('[role=tabpanel]:not([hidden])').locator('input, button, select').count() === 0);
  await shot('building-door-levels');
  await closeForm(page, levels);

  const calendar = await openDoor(page, yard.title);
  await openTab(calendar, d.tabs.accessFeature);
  check('no special feature by default', await selectedLabel(calendar, '#doorAccessFeature') === d.accessFeatures.none);
  await chooseOption(calendar, '#doorAccessFeature', { value: 'calendar' });
  await calendar.locator('#doorOpenCalendars').click();
  await page.locator('label', { hasText: world.calendar.title }).locator('input').check();
  await calendar.getByText(d.accessFeatureHint).click();
  await shot('building-door-feature');
  const { status } = await save(page, calendar);
  const full = await doorOf(yard.id);
  check('an open calendar is saved', status === 200 && full.calendarCodesFullInfo.length === 1 && sameIds([full.calendarCodesFullInfo[0].calendarId], [world.calendar.id]));

  const closed = await openDoor(page, yard.title);
  await openTab(closed, d.tabs.accessFeature);
  await chooseOption(closed, closed.getByLabel(d.fields.calendar, { exact: true }), { value: world.calendar.id });
  await submit(closed);
  check('a close calendar needs its group', !await isValid(closed, page.getByLabel(d.fields.accessGroup, { exact: true })) && await selectedTab(closed) === d.tabs.accessFeature);
  await chooseOption(closed, closed.getByLabel(d.fields.accessGroup, { exact: true }), { value: group.id });
  await closed.locator('#doorOpenCalendars').click();
  await page.locator('label', { hasText: world.calendar.title }).locator('input').uncheck();
  await closed.getByText(d.accessFeatureHint).click();
  await save(page, closed);
  const [closeRow, ...others] = (await doorOf(yard.id)).calendarCodesFullInfo;
  check('and is saved with it', others.length === 0 && closeRow.calendarMode === 2 && sameIds([closeRow.calendarId, closeRow.accessGroupId], [world.calendar.id, group.id]), JSON.stringify(closeRow));

  const primer = await openDoor(page, yard.title);
  await openTab(primer, d.tabs.accessFeature);
  check('the saved row is shown', await selectedLabel(primer, '#doorAccessFeature') === d.accessFeatures.calendar
    && (await primer.locator('[role=tabpanel]:not([hidden]) tbody').innerText()).includes(group.title));
  await chooseOption(primer, '#doorAccessFeature', { value: 'masterAccessPrimer' });
  await primer.locator('#doorMasterGroups').click();
  await page.locator('label', { hasText: group.title }).locator('input').check();
  await primer.getByText(d.accessFeatureHint).click();
  await chooseOption(primer, '#doorResetPeriod', { value: '2' });
  await primer.locator('#doorResetTime').fill('2');
  await primer.getByLabel(d.fields.minutes, { exact: true }).fill('30');
  await primer.locator('label', { hasText: d.fields.masterAccessPrimerToggleMode }).locator('input').check();
  await shot('building-door-primer');
  await save(page, primer);
  const manager = await doorOf(yard.id);
  check('the master groups replace the calendars', manager.calendarCodesFullInfo.length === 0 && sameIds(manager.masterAccessPrimerGroupsFullInfo.map((row) => row.accessGroupId), [group.id])
    && manager.masterAccessPrimerResetPeriod === 2 && manager.masterAccessPrimerResetTime === 230 && manager.masterAccessPrimerToggleMode && manager.masterAccessPrimerApplyToEnterOnly, JSON.stringify(manager));

  const off = await openDoor(page, yard.title);
  await openTab(off, d.tabs.accessFeature);
  check('they come back', await selectedLabel(off, '#doorAccessFeature') === d.accessFeatures.masterAccessPrimer && (await off.locator('#doorMasterGroups').innerText()).includes(group.title)
    && await off.locator('#doorResetTime').inputValue() === '2' && await off.getByLabel(d.fields.minutes, { exact: true }).inputValue() === '30',
    `${await selectedLabel(off, '#doorAccessFeature')} / ${await off.locator('#doorMasterGroups').innerText()}`);
  await chooseOption(off, '#doorAccessFeature', { value: 'none' });
  await save(page, off);
  const plain = await doorOf(yard.id);
  check('taken off again', plain.calendarCodesFullInfo.length + plain.masterAccessPrimerGroupsFullInfo.length === 0);

  await doorRow(page, lobby.title).getByRole('button', { name: t.common.delete }).click();
  let confirm = page.getByRole('dialog').last();
  await confirm.getByText(fill(d.deleteConfirm, { title: lobby.title })).waitFor();
  await confirm.getByRole('button', { name: t.common.delete }).click();
  await confirm.getByText(d.errors['used-in-access-level']).waitFor();
  check('a door of a level is not deleted and the dialog says why', (await world.boardDoors()).some(({ id }) => id === lobby.id));
  await shot('building-door-delete-refused');
  await confirm.getByRole('button', { name: t.common.cancel }).click();
  await doorRow(page, spareDoor.title).getByRole('button', { name: t.common.delete }).click();
  confirm = page.getByRole('dialog').last();
  await confirm.getByRole('button', { name: t.common.delete }).click();
  await doorRow(page, spareDoor.title).waitFor({ state: 'detached' });
  check('a free door is deleted; its reader is free and stays defined', !await doorByNumber(boardId, 3) && await isFree(spareDoor.readerDeviceId));

  await openBoard(page, cabin.deviceId, cabin.title);
  await page.route('**/api/core/Elevator/GetAll', (route) => route.abort());
  await page.getByRole('button', { name: d.addButton }).click();
  const dialog = page.getByRole('dialog', { name: d.addTitle });
  await dialog.getByText(d.listsError).waitFor();
  await shot('building-door-lists-error');
  await page.unroute('**/api/core/Elevator/GetAll');
  await dialog.getByRole('button', { name: t.devices.retry }).click();
  await dialog.getByText(d.listsError).waitFor({ state: 'detached' });
  await formReady(dialog);
  await chooseRecords(fieldsOf(dialog).elevator, t, f.elevator, elevator.title);
  check('the retry reads the lists', (await pickerText(fieldsOf(dialog).elevator)).startsWith(elevator.title));
}

const languagePart = (language, locale, colorScheme, width) => browserPart(results, `${language} ${colorScheme} ${width}`, async ({ page, shot }) => {
  const texts = locales[language];
  await openBoard(page, boardId, lobby.title);
  const dialog = await openDoor(page, lobby.title, texts);
  for (const tab of ['details', 'accessFeature', 'accessLevels']) {
    await openTab(dialog, texts.buildingDoors.tabs[tab]);
    check(`${language} ${width}: the tab ${tab} fits`, await fitsSideways(dialog) && await fitsSideways(dialog.locator('[role=tabpanel]:not([hidden])')));
    await shot(`building-door-${language}-${colorScheme}-${width}-${tab}`);
  }
  await openTab(dialog, texts.buildingDoors.tabs.details);
  const picker = await openPicker(fieldsOf(dialog).reader, texts.buildingDoors.fields.readerDevice);
  check(`${language} ${width}: the picker fits`, await fitsSideways(picker) && await picker.getByText(texts.equipmentPicker.reader.hint).isVisible());
}, { language, locale, colorScheme, width });

try {
  await Promise.all([
    browserPart(results, 'doors for people', peoplePart), browserPart(results, 'parking doors', parkingPart),
    browserPart(results, 'boards and refusals', boardPart), browserPart(results, 'levels, feature, delete, lists', restPart),
  ]);
  await Promise.all([languagePart('en', 'en-US', 'dark', 1440), languagePart('ar', 'ar-SA', 'light', 390)]);
} finally {
  await world.cleanup();
}
finish();
