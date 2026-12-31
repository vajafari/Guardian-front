// Live check of the readers and plate cameras of the board designer (/devices/board-designer): elements of the box that are dropped on the canvas, linked
// to a defined record in a grid and then connected with a line to a door that fits; one record moves between doors, a line can be cut without
// losing its reader, what no door has is not saved, places are kept, and lists that fail or hide a record. An elevator is not an element: it is
// chosen in the settings of its door, and several doors may have the same one.
// The picker lists only what can be chosen: a record of a door on this canvas can (it moves), one of a door of another board cannot, and a click
// on it says why. A door that is taken off the canvas gives its reader, its ports and its number to other doors in the same save.
// The doors and boards themselves: board-designer.mjs, the ends of the lines: board-designer-points.mjs. Test data: access-world.mjs (made
// and deleted through the API).
// Needs GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD (admin), GUARDIAN_API_URL and GUARDIAN_UI_URL.
// node tools/ui-check/board-designer-equipment.mjs
import { createResults, createWorld, fill, fitsSideways, locales, sameIds } from './access-world.mjs';
import { confirmSave, designerPart, drag, dragTo, openDesigner, saveDesign, saveRefused } from './board-designer-helpers.mjs';
import { confirmPicker, findRecord, openPicker, pickerText, refusal, selectableOnly } from './equipment-picker-helpers.mjs';
import { pickerDialog } from './person-picker-helpers.mjs';
import { selectedValue } from './searchable-select.mjs';

const results = createResults();
const { check, finish } = results;
const world = await createWorld('Equipment');
const { api, boardId, lobby, yard } = world;
const t = locales.fa;
const d = t.boardDesigner;
const p = t.equipmentPicker;
const f = t.buildingDoors.fields;
const usages = t.buildingDoors.usages;
const place = `${world.buildingTitle} · ${world.floorTitle}`;
const doorOf = (id) => api(`/api/core/BuildingDoor/GetById/${id}`);
const readerOf = async (door) => (await doorOf(door.id)).readerDeviceId;
const deviceOf = async (id) => (await api('/api/core/Device/GetFullInfoByIds', { ids: [id] }))[0];
/** The producer number of a Guardian board; every other device is a reader. */
const GUARDIAN = 16;
const loose = (notes, count) => notes.getByText(fill(d.looseEquipment, { count }), { exact: true });
const doorText = (door, usage = 1) => `${door.title} ${usages[usage]}`;

const elevator = await world.addElevator('آسانسور', [1]);
const parking = await world.addParking('پارکینگ');
const [spare, cabin] = [await world.addReader('ریدر آزاد'), await world.addReader('ریدر کابین')];
const [gateCamera, exitCamera, freeCamera, watchCamera] = [
  await world.addCamera('پلاک خوان ورودی'), await world.addCamera('پلاک خوان خروجی'), await world.addCamera('پلاک خوان آزاد'),
  await world.addCamera('نظارتی', { cameraTask: 1 }),
];
const gates = await world.addBoard('برد پارکینگ', { connectionMode: 2 });
const gate = await world.addDoor(1, 'درب راهبند', { deviceId: gates.id, doorUsage: 3, parkingId: parking.id });
const walk = await world.addDoor(2, 'درب پیاده', { deviceId: gates.id });
const lifts = await world.addBoard('برد آسانسور');
const [liftOne, old] = [
  await world.addDoor(1, 'درب آسانسور یک', { deviceId: lifts.id, doorUsage: 2, elevatorId: elevator.id }),
  await world.addDoor(2, 'درب قدیمی', { deviceId: lifts.id, doorUsage: 2, elevatorId: elevator.id }),
];
const plain = await world.addBoard('برد ساده');
const front = await world.addDoor(1, 'درب جلو', { deviceId: plain.id, doorUsage: 2, elevatorId: elevator.id });
const twins = await world.addBoard('برد دو درب');
const east = await world.addDoor(1, 'درب شرقی', { deviceId: twins.id });
const west = await world.addDoor(2, 'درب غربی', { deviceId: twins.id });
const cleared = await world.addBoard('برد حذف درب');
const staying = await world.addDoor(1, 'درب ماندنی', { deviceId: cleared.id });
const leaving = await world.addDoor(2, 'درب رفتنی', { deviceId: cleared.id });
const portsOf = (kind) => api(`/api/core/GuardianController${kind}/GetAll/${cleared.id}`);
const port = { deviceId: cleared.id, doorId: leaving.id, description: null, isActive: true };
await api('/api/core/GuardianControllerRelay/Save/0', {
  ...port, id: crypto.randomUUID(), relayNumber: 1, title: `${world.prefix} رله قفل`, relayType: 1, contactType: 1, activationDuration: null,
});
await api('/api/core/GuardianControllerWiegand/Save/0', { ...port, id: crypto.randomUUID(), wiegandNumber: 1, title: `${world.prefix} ویگند`, wiegandDataType: 1 });

/** Types a title that no listed row has into the filter of the open picker and waits for the text of an empty list. */
async function findsNothing(picker, title, emptyText) {
  const titleFilter = picker.getByLabel(fill(t.gridView.filterColumn, { column: t.devices.fields.title }), { exact: true });
  await titleFilter.fill(title);
  await titleFilter.press('Enter');
  await picker.getByText(emptyText, { exact: true }).waitFor();
}

/** Double clicks a record of the open picker, which chooses and confirms. */
async function doubleClick(picker, title) {
  await (await findRecord(picker, t, title)).locator('td').nth(2).dblclick();
  await picker.waitFor({ state: 'detached' });
}

async function readerPart({ page, shot, settings, element, canvas, field, notes, node, item, point, lines, lineEnd, placeOf, choose }) {
  await openDesigner(page, boardId, lobby.title);
  check('the saved readers stand on the canvas, each with a line to its door', await node(lobby.readerDeviceTitle).isVisible() && await node(yard.readerDeviceTitle).isVisible()
    && await lines('reader').count() === 2 && await notes.innerText() === '');

  await element(d.kinds.reader).dragTo(canvas, { targetPosition: { x: 420, y: 480 } });
  const picker = pickerDialog(page, d.kinds.reader);
  await picker.locator('tr.grid-view-row').first().waitFor();
  const [box, area, dropped] = [await item(p.reader.none).boundingBox(), await canvas.boundingBox(), await placeOf(p.reader.none)];
  check('a reader dropped on the canvas stands there and asks which one it is', Math.abs(box.x - area.x - 396) < 4 && Math.abs(box.y - area.y - 460) < 4, JSON.stringify({ box, area }));
  const own = await findRecord(picker, t, lobby.readerDeviceTitle);
  check('a reader of this board is listed with its door and can be chosen', (await own.innerText()).includes(lobby.title) && await own.locator('input.grid-view-checkbox').isEnabled());
  await findsNothing(picker, front.readerDeviceTitle, p.reader.empty);
  check('one of another board is not in the list', await selectableOnly(picker, t).isChecked());
  await selectableOnly(picker, t).uncheck();
  const taken = await findRecord(picker, t, front.readerDeviceTitle);
  check('it is shown, faded and with its door, when the user asks for all of them', (await taken.innerText()).includes(front.title) && await taken.locator('input.grid-view-checkbox').isDisabled());
  const reason = fill(p.reader.taken, { title: front.readerDeviceTitle, door: front.title });
  const top = (await taken.boundingBox()).y;
  await taken.locator('td').nth(2).dblclick();
  check('a click on it says why it cannot be chosen, and the rows stay where they are', await refusal(picker).innerText() === reason && (await taken.boundingBox()).y === top, await refusal(picker).innerText());
  await shot('board-designer-equipment-picker');
  await (await findRecord(picker, t, yard.readerDeviceTitle)).locator('input.grid-view-checkbox').check();
  check('the message goes with the next choice', await refusal(picker).count() === 0 && await picker.getByText(fill(t.picker.chosen, { name: yard.readerDeviceTitle })).isVisible());
  await (await findRecord(picker, t, front.readerDeviceTitle)).locator('.grid-view-checkbox-cell').click();
  check('a click on its radio says it too, and the choice stays', await refusal(picker).innerText() === reason && await picker.getByText(fill(t.picker.chosen, { name: yard.readerDeviceTitle })).isVisible());
  await selectableOnly(picker, t).check();
  await taken.waitFor({ state: 'detached' });
  check('with the tick back both are gone', await refusal(picker).count() === 0);
  await doubleClick(picker, spare.title);
  check('a double click chooses it, and it keeps its place', await placeOf(spare.title) === dropped);
  check('its settings: the record, no door yet, and what it can be connected to', await pickerText(field(`${d.kinds.reader} *`)) === `${spare.title} ${place}` && await pickerText(field(d.kinds.door)) === p.door.none
    && await settings.getByText(d.equipmentHints.reader).isVisible(), await pickerText(field(`${d.kinds.reader} *`)));
  check('the page says that it is not saved', await loose(notes, 1).isVisible());
  await shot('board-designer-equipment-loose');

  await dragTo(page, point(item(spare.title), 'right'), node(lobby.title));
  check('a line from it to a door connects it; the reader that the door had waits without a door', await pickerText(field(d.kinds.door)) === doorText(lobby)
    && await lines('reader').count() === 2 && await node(lobby.readerDeviceTitle).isVisible() && await loose(notes, 1).isVisible(), await pickerText(field(d.kinds.door)));
  await saveDesign(page);
  check('saved: the door has it, the other one is free and stays defined', sameIds([await readerOf(lobby)], [spare.id]) && (await deviceOf(lobby.readerDeviceId)).doorId === null);

  await dragTo(page, lineEnd(`reader:${yard.readerDeviceId}`, 'door'), node(lobby.title));
  check('the end of a line that is put on another door takes the reader there', await pickerText(field(d.kinds.door)) === doorText(lobby) && await lines('reader').count() === 1 && await loose(notes, 2).isVisible());
  await saveRefused(page, d.readerRequired);
  check('the door that lost its reader is opened', await field(f.title).inputValue() === yard.title);
  await choose(`${f.readerDevice} *`, spare.title);
  await saveRefused(page, d.readersSwapped);
  check('two doors that swapped their readers: nothing is saved', sameIds([await readerOf(lobby), await readerOf(yard)], [spare.id, yard.readerDeviceId]));
  await choose(`${f.readerDevice} *`, lobby.readerDeviceTitle);
  const order = [];
  page.on('request', (request) => { if (request.url().includes('/BuildingDoor/Save/')) order.push(request.postDataJSON().id); });
  await saveDesign(page);
  check('with a third reader the door that gives its reader up is saved first', JSON.stringify(order) === JSON.stringify([yard.id, lobby.id])
    && sameIds([await readerOf(lobby)], [yard.readerDeviceId]) && sameIds([await readerOf(yard)], [lobby.readerDeviceId]) && (await deviceOf(spare.id)).doorId === null, order.join());

  await node(yard.readerDeviceTitle).click();
  await settings.getByRole('button', { name: d.removeFromPage }).click();
  check('taken off the canvas with its line', await node(yard.readerDeviceTitle).count() === 0 && await lines('reader').count() === 1);
  await saveRefused(page, d.readerRequired);
  check('its door cannot be without one', await field(f.title).inputValue() === lobby.title && await pickerText(field(`${f.readerDevice} *`)) === p.reader.none);
  await shot('board-designer-equipment-reader-required');
}

/** A reader that a door on the same canvas already has, a line that is cut, and lists in which nothing can be chosen. */
async function movePart({ page, shot, canvas, element, add, field, notes, node, item, point, lines, lineEnd, placeOf, settings }) {
  await openDesigner(page, twins.id, east.title);
  const before = await placeOf(east.readerDeviceTitle);
  await element(d.kinds.reader).dragTo(canvas, { targetPosition: { x: 420, y: 480 } });
  const dropped = await placeOf(p.reader.none);
  await doubleClick(pickerDialog(page, d.kinds.reader), east.readerDeviceTitle);
  check('a new element that gets the reader of a door on the canvas: the reader moves to it and keeps its door', await placeOf(east.readerDeviceTitle) === dropped && dropped !== before
    && await node(p.reader.none).count() === 0 && await lines('reader').count() === 2 && await pickerText(field(d.kinds.door)) === doorText(east) && await notes.innerText() === '');
  await shot('board-designer-equipment-moved');
  await page.keyboard.press('Control+z');
  check('one undo puts it back and takes the element away', await placeOf(east.readerDeviceTitle) === before && await node(p.reader.none).count() === 0);

  await node(west.title).click();
  const readers = await openPicker(field(`${f.readerDevice} *`), f.readerDevice);
  await doubleClick(readers, east.readerDeviceTitle);
  check('in the settings of a door too: it takes the reader of the other door', await pickerText(field(`${f.readerDevice} *`)) === `${east.readerDeviceTitle} ${place}` && await lines('reader').count() === 1);
  await saveRefused(page, d.readerRequired);
  check('the other door then needs a reader', await field(f.title).inputValue() === east.title && sameIds([await readerOf(west)], [west.readerDeviceId]));
  await page.keyboard.press('Control+z');

  const west1 = `reader:${west.readerDeviceId}`;
  await lineEnd(west1, 'item').click();
  check('a click on a line opens its reader, with a button for the line alone', await settings.getByRole('button', { name: d.disconnect }).isVisible() && await settings.getByRole('button', { name: d.removeFromPage }).count() === 0
    && await pickerText(field(d.kinds.door)) === doorText(west));
  await settings.getByRole('button', { name: d.disconnect }).click();
  check('the line goes and the reader stays on the canvas', await lines('reader').count() === 1 && await node(west.readerDeviceTitle).isVisible() && await loose(notes, 1).isVisible()
    && await pickerText(field(d.kinds.door)) === p.door.none && await settings.getByRole('button', { name: d.removeFromPage }).isVisible());
  await dragTo(page, point(item(west.title), 'bottom'), node(west.readerDeviceTitle));
  check('a line from the door connects it again', await lines('reader').count() === 2 && await notes.innerText() === '' && await pickerText(field(d.kinds.door)) === doorText(west));

  const isOnCanvas = ({ Id }) => [east, west].some(({ readerDeviceId }) => sameIds([readerDeviceId], [Id]));
  await page.route('**/api/core/Device/GridViewData*', async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    // Of the readers only those with a door on another board are left. The boards stay, because the page finds its own board among them.
    await route.fulfill({ response, json: { ...body, rows: body.rows.filter((row) => row.ProducerNumber === GUARDIAN || (row.DoorId && !isOnCanvas(row))) } });
  });
  page.once('dialog', (dialog) => dialog.accept());
  await openDesigner(page, twins.id, east.title);
  await add(d.kinds.reader);
  const picker = pickerDialog(page, d.kinds.reader);
  await picker.getByText(p.reader.noneSelectable, { exact: true }).waitFor();
  check('when every reader has a door on another board the picker says what to do', await picker.locator('tr.grid-view-row').count() === 0 && await selectableOnly(picker, t).isChecked());
  await shot('board-designer-equipment-none-selectable');
  await selectableOnly(picker, t).uncheck();
  check('and shows them when it is asked', await picker.locator('tr.grid-view-row.opacity-60').count() === await picker.locator('tr.grid-view-row').count() && await picker.locator('tr.grid-view-row').count() > 0);
  await findsNothing(picker, 'هیچ ریدری این نام را ندارد', p.reader.empty);
  await page.unroute('**/api/core/Device/GridViewData*');
  await picker.getByRole('button', { name: t.gridView.refresh, exact: true }).click();
  await findRecord(picker, t, spare.title);
  check('the reload button of the grid reads a new reader', await selectableOnly(picker, t).count() === 1);
  await picker.getByRole('button', { name: t.common.cancel, exact: true }).click();
  await page.keyboard.press('Control+z');

  await add(d.kinds.camera);
  await doubleClick(pickerDialog(page, d.kinds.camera), freeCamera.title);
  await field(d.kinds.door).click();
  const doors = pickerDialog(page, d.kinds.door);
  await doors.getByText(p.door.noneSelectable, { exact: true }).waitFor();
  await selectableOnly(doors, t).uncheck();
  await (await findRecord(doors, t, west.title)).locator('td').nth(2).click();
  check('a camera on a board without a parking door: the door says why', await refusal(doors).innerText() === fill(d.cameraOnlyForParking, { door: west.title }), await refusal(doors).innerText());
  await shot('board-designer-equipment-door-refused');
  await doors.getByRole('button', { name: t.common.cancel, exact: true }).click();
  check('nothing is connected', await lines('camera').count() === 0 && await settings.getByText(d.equipmentHints.camera).isVisible());
}

async function cameraPart({ page, shot, settings, add, field, status, notes, node, item, point, lines, placeOf, choose }) {
  await openDesigner(page, gates.id, gate.title);
  await add(d.kinds.camera);
  let picker = pickerDialog(page, d.kinds.camera);
  await findRecord(picker, t, gateCamera.title);
  await findsNothing(picker, watchCamera.title, p.camera.empty);
  check('a camera that only watches is not offered', await picker.getByText(p.camera.hint).isVisible());
  await picker.getByRole('button', { name: t.common.cancel, exact: true }).click();
  await field(d.kinds.door).press('Enter');
  check('cancelled: the element stays empty and its door waits for it', await node(p.camera.none).isVisible() && await pickerText(field(d.kinds.door)) === p.camera.chooseFirst
    && await page.getByRole('dialog').count() === 0 && await loose(notes, 1).isVisible(), await pickerText(field(d.kinds.door)));
  await shot('board-designer-equipment-empty');

  await dragTo(page, point(item(p.camera.none), 'bottom'), node(walk.title));
  await status.getByText(fill(d.cameraOnlyForParking, { door: walk.title })).waitFor();
  check('a camera is not connected to a door for people', await lines('camera').count() === 0);
  await dragTo(page, point(item(p.camera.none), 'left'), node(gate.title));
  picker = pickerDialog(page, d.kinds.camera);
  await (await findRecord(picker, t, gateCamera.title)).locator('input.grid-view-checkbox').check();
  await confirmPicker(picker, t);
  check('connected to a parking door while empty, it asks which camera it is', await pickerText(field(d.kinds.door)) === doorText(gate, 3) && await lines('camera').count() === 1
    && await notes.innerText() === '', await pickerText(field(d.kinds.door)));
  check('the door has both its reader and the camera', await lines('reader').count() === 2);

  const first = await placeOf(gateCamera.title);
  await drag(page, node(gateCamera.title), -110, -40);
  await page.mouse.up();
  const moved = await placeOf(gateCamera.title);
  await shot('board-designer-equipment-camera');
  await saveDesign(page);
  await openDesigner(page, gates.id, gate.title);
  check('saved with its door, and it stands where it was put', moved !== first && await placeOf(gateCamera.title) === moved && sameIds([(await doorOf(gate.id)).readerCameraId], [gateCamera.id]), `${first} → ${moved}`);

  await node(gateCamera.title).click();
  await choose(`${d.kinds.camera} *`, exitCamera.title);
  check('another camera in its settings takes its place and its door', await placeOf(exitCamera.title) === moved && await node(gateCamera.title).count() === 0
    && await pickerText(field(d.kinds.door)) === doorText(gate, 3));
  await saveDesign(page);
  check('and is saved', sameIds([(await doorOf(gate.id)).readerCameraId], [exitCamera.id]));
  await settings.getByRole('button', { name: d.removeFromPage }).click();
  await saveDesign(page);
  const door = await doorOf(gate.id);
  check('taken off the canvas the door keeps its reader alone, and the camera stays defined', door.readerCameraId === null && sameIds([door.readerDeviceId], [gate.readerDeviceId])
    && (await api('/api/core/Camera/GetAllCameras')).some(({ id }) => id === exitCamera.id));

  await add(d.kinds.reader);
  await doubleClick(pickerDialog(page, d.kinds.reader), spare.title);
  await page.getByRole('button', { name: d.backToBoards }).click();
  const question = page.getByRole('dialog').last();
  await question.getByText(d.discard).waitFor();
  await question.getByRole('button', { name: t.common.cancel }).click();
  check('leaving with an element that is not saved asks first', await node(spare.title).isVisible());
}

async function elevatorPart({ page, shot, settings, add, field, node, canvas, lines, choose }) {
  const second = `${world.prefix} درب آسانسور دو`;
  await openDesigner(page, lifts.id, liftOne.title);
  check('an elevator does not stand on the canvas: its door names it', await canvas.locator('.guardian-node').count() === 4 && (await node(liftOne.title).innerText()).includes(elevator.title));
  await add(d.doorKinds[2]);
  await field(f.title).fill(second);
  await choose(`${f.readerDevice} *`, cabin.title);
  const elevators = await openPicker(field(`${f.elevator} *`), f.elevator);
  check('an elevator that another door has can be chosen again', await (await findRecord(elevators, t, elevator.title)).locator('input.grid-view-checkbox').isEnabled() && await selectableOnly(elevators, t).count() === 0);
  await doubleClick(elevators, elevator.title);
  await shot('board-designer-equipment-elevator');
  await saveDesign(page);
  const saved = (await world.boardDoors()).find(({ title }) => title === second);
  check('both doors have the same elevator', sameIds([(await doorOf(liftOne.id)).elevatorId, (await doorOf(saved.id)).elevatorId], [elevator.id, elevator.id]));

  await node(old.title).click();
  await settings.getByRole('button', { name: t.common.delete, exact: true }).click();
  check('the reader of a removed door leaves the canvas too', await node(old.readerDeviceTitle).count() === 0 && await lines('reader').count() === 2);
  await node(liftOne.title).click();
  await choose(`${f.readerDevice} *`, old.readerDeviceTitle);
  await confirmSave(page);
  check('another door takes it in the same save', !(await world.boardDoors()).some(({ id }) => id === old.id) && sameIds([await readerOf(liftOne)], [old.readerDeviceId])
    && (await deviceOf(liftOne.readerDeviceId)).doorId === null);
}

/** A door that is removed after its reader and one of its ports went to another door, while a new door takes its number. */
async function removedDoorPart({ page, shot, add, field, inSettings, settings, node, item, terminal, point, lines, lineEnd, notes }) {
  await openDesigner(page, cleared.id, staying.title);
  const readerLine = `reader:${leaving.readerDeviceId}`;
  await dragTo(page, lineEnd('relay:1', 'door'), node(staying.title));
  await dragTo(page, lineEnd(readerLine, 'door'), node(staying.title));
  await node(leaving.title).click();
  await settings.getByRole('button', { name: t.common.delete, exact: true }).click();
  check('the door goes with the port that it still has', await node(leaving.title).count() === 0 && await lines('relay').count() === 1 && await lines('wiegand').count() === 0
    && await terminal('wiegand', 1).getAttribute('data-used') !== 'true');

  const fresh = `${world.prefix} درب تازه`;
  await add(d.doorKinds[1]);
  await field(f.title).fill(fresh);
  check('a new door takes its number', await selectedValue(settings, inSettings(f.doorNumber)) === '2');
  await dragTo(page, lineEnd(readerLine, 'door'), node(fresh));
  check('its reader can still be moved from door to door', await pickerText(field(d.kinds.door)) === doorText({ title: fresh }), await pickerText(field(d.kinds.door)));
  await page.keyboard.press('Control+z');
  await dragTo(page, point(item(staying.readerDeviceTitle), 'right'), node(fresh));
  await shot('board-designer-equipment-removed-door');

  const requests = [];
  page.on('request', (request) => {
    const change = /\/(BuildingDoor|GuardianController\w+)\/(Save|Delete)\//.exec(request.url());
    if (change) requests.push(`${change[2]} ${change[1].replace('GuardianController', '')}`);
  });
  await confirmSave(page);
  const [doors, relays] = [(await world.boardDoors()).filter(({ deviceId }) => sameIds([deviceId], [cleared.id])), await portsOf('Relay')];
  const [first, second] = doors.sort((one, other) => one.doorNumber - other.doorNumber);
  check('one save: the door is gone, its reader is at the other door and its number at the new one', doors.length === 2 && first.id === staying.id && second.title === fresh && second.doorNumber === 2
    && sameIds([first.readerDeviceId, second.readerDeviceId], [leaving.readerDeviceId, staying.readerDeviceId]) && first.readerDeviceId === leaving.readerDeviceId, JSON.stringify(doors));
  check('the port that moved belongs to the other door, the one that stayed is deleted', relays.length === 1 && relays[0].doorId === staying.id && relays[0].relayNumber === 1
    && (await portsOf('Wiegand')).length === 0, JSON.stringify(relays));
  check('what is removed goes first', requests.join() === 'Delete Wiegand,Delete Relay,Delete BuildingDoor,Save BuildingDoor,Save BuildingDoor,Save Relay', requests.join());
  check('the page is as saved', await notes.innerText() === '' && await lines('reader').count() === 2 && await lines('relay').count() === 1);
  await page.reload({ waitUntil: 'commit' });
  await node(fresh).waitFor();
  check('and so it is after a reload', await lines('reader').count() === 2 && await lines('relay').count() === 1 && await node(leaving.title).count() === 0);
}

async function listPart({ page, shot, field, settings, node }) {
  await page.route('**/api/core/Elevator/GetAll', (route) => route.abort());
  await openDesigner(page, plain.id, front.title);
  check('without the lists a saved door still names its reader and elevator', await node(front.readerDeviceTitle).isVisible() && (await node(front.title).innerText()).includes(elevator.title));
  await node(front.title).click();
  await settings.getByText(t.buildingDoors.listsError).waitFor();
  await field(`${f.elevator} *`).click();
  const picker = pickerDialog(page, f.elevator);
  await picker.getByText(p.elevator.loadError).waitFor();
  await shot('board-designer-equipment-list-error');
  await page.unroute('**/api/core/Elevator/GetAll');
  await picker.getByRole('button', { name: t.persons.retry }).click();
  check('the retry reads the elevators', await (await findRecord(picker, t, elevator.title)).locator('input.grid-view-checkbox').isChecked());
  await picker.getByRole('button', { name: t.common.cancel, exact: true }).click();

  await page.route('**/api/core/Device/GridViewData*', async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    await route.fulfill({ response, json: { ...body, rows: body.rows.filter((row) => row.Id !== front.readerDeviceId) } });
  });
  await openDesigner(page, plain.id, front.title);
  await node(front.title).click();
  check('a reader that is not in the list of the user keeps its name', await pickerText(field(`${f.readerDevice} *`)) === front.readerDeviceTitle && await node(front.readerDeviceTitle).isVisible(),
    await pickerText(field(`${f.readerDevice} *`)));
}

const languagePart = (language, locale, colorScheme, width) => designerPart(results, `${language} ${colorScheme} ${width}`, async ({ page, shot, field, settings, node }) => {
  const texts = locales[language].boardDesigner;
  await openDesigner(page, plain.id, front.title);
  await node(front.readerDeviceTitle).click();
  check(`${language} ${width}: the settings of a reader`, await settings.getByText(texts.equipmentHints.reader).isVisible() && await fitsSideways(page.locator('html')));
  await shot(`board-designer-equipment-${language}-${colorScheme}-${width}`);
  const picker = await openPicker(field(`${texts.kinds.reader} *`), texts.kinds.reader);
  check(`${language} ${width}: the picker fits`, await picker.getByText(locales[language].equipmentPicker.reader.hint).isVisible() && await fitsSideways(picker));
  await shot(`equipment-picker-${language}-${colorScheme}-${width}`);
}, { language, locale, colorScheme, width });

try {
  await Promise.all([designerPart(results, 'readers', readerPart, { width: 1700 }), designerPart(results, 'moves', movePart, { width: 1700 }), designerPart(results, 'lists', listPart)]);
  await Promise.all([
    designerPart(results, 'cameras', cameraPart), designerPart(results, 'elevators', elevatorPart), designerPart(results, 'removed door', removedDoorPart),
    languagePart('en', 'en-US', 'dark', 1440), languagePart('ar', 'ar-SA', 'light', 390),
  ]);
} finally {
  await world.cleanup();
}
finish();
