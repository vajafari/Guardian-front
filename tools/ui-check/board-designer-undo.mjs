// Live check of the keys of the board designer (/devices/board-designer): Delete removes the selected item, Ctrl+Z undoes and Ctrl+Y redoes.
// The items with their lines and places, also with a Persian keyboard and wherever the focus is: a reader, the line of a reader, a terminal of the
// board (it becomes free), a door with everything that belongs to it; the settings, where a typed text is one step; the dragged items, where a
// drag is one step and a click that shakes is none; a new reader and its choice as one step; dialogs and the side menu, where the keys do
// nothing on the canvas; and the save: a refused one can be undone, a finished one cannot.
// Test data: access-world.mjs (made and deleted through the API). The parts run at the same time, and only the last one saves.
// Needs GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD (admin), GUARDIAN_API_URL and GUARDIAN_UI_URL.
// node tools/ui-check/board-designer-undo.mjs
import { createResults, createWorld, fill, fitsSideways, locales } from './access-world.mjs';
import { confirmSave, designerPart, drag, dragTo, openDesigner, saveDesign, saveRefused } from './board-designer-helpers.mjs';
import { confirmPicker, findRecord } from './equipment-picker-helpers.mjs';
import { pickerDialog } from './person-picker-helpers.mjs';
import { chooseOption, selectedValue } from './searchable-select.mjs';

const results = createResults();
const { check, section, finish } = results;
const world = await createWorld('Undo');
const { api, boardId, lobby, yard } = world;
const t = locales.fa;
const d = t.boardDesigner;
const f = t.buildingDoors.fields;

const spare = await world.addReader('ریدر آزاد');
const plain = await world.addBoard('برد ساده');
const front = await world.addDoor(1, 'درب جلو', { deviceId: plain.id });
const back = await world.addDoor(2, 'درب پشت', { deviceId: plain.id });
const relays = () => api(`/api/core/GuardianControllerRelay/GetAll/${boardId}`);
/** The relays and Wiegand ports of the board without their ids, because a port that was deleted and added again has another id. */
const savedPorts = async () => JSON.stringify([...await relays(), ...await api(`/api/core/GuardianControllerWiegand/GetAll/${boardId}`)]
  .map(({ doorId, title, relayNumber, relayType, wiegandNumber }) => [doorId, title, relayNumber, relayType, wiegandNumber]));

const [DELETE, UNDO, REDO] = ['Delete', 'Control+z', 'Control+y'];
/** Presses a key as many times as given. */
const press = async (page, key, times = 1) => { for (let count = 0; count < times; count += 1) await page.keyboard.press(key); };
/** Presses Ctrl and the key at this place while the keyboard is on Persian: the browser then reports the Persian letter. */
async function pressPersian(page, code, letter) {
  const client = await page.context().newCDPSession(page);
  const event = { modifiers: 2, code, key: letter, windowsVirtualKeyCode: code.charCodeAt(3) };
  await client.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...event });
  await client.send('Input.dispatchKeyEvent', { type: 'keyUp', ...event });
  await client.detach();
}
/** Everything on the canvas: the items with their names and places, the terminals in use, the arrows and the ends of the lines. */
const drawing = (canvas) => canvas.evaluate((region) => JSON.stringify([
  [...region.querySelectorAll('[data-canvas-item]')].map((item) => [item.dataset.canvasItem, item.style.left, item.style.top, item.innerText.trim()].join(' ')).sort(),
  [...region.querySelectorAll('.guardian-wire-end, .guardian-arrow')].map(({ dataset, style }) => [dataset.wire, dataset.wireEnd, style.left, style.top].join(' ')).sort(),
]));
/** The names of the selected items, or of the terminal that is selected. */
const selected = async (canvas) => (await canvas.locator('.guardian-node[data-selected=true] strong, .guardian-terminal[data-selected=true] > span:first-of-type').allInnerTexts()).map((text) => text.trim()).join();

async function itemsPart({ page, shot, settings, canvas, node, item, terminal, point, lines, lineEnd, arrows, notes }) {
  let opened;
  const isUsed = async (kind, number) => await terminal(kind, number).getAttribute('data-used') === 'true';

  await section('Delete, undo and redo of an item', async () => {
    await openDesigner(page, plain.id, front.title);
    opened = await drawing(canvas);
    check('the settings name the keys while nothing is selected', await settings.getByText(d.shortcuts, { exact: true }).isVisible());
    await press(page, DELETE);
    await press(page, UNDO);
    check('with nothing selected and nothing changed the keys do nothing', await drawing(canvas) === opened);
    await shot('board-designer-undo-hint');

    await node(front.readerDeviceTitle).click();
    check('the button names its key', await settings.getByRole('button', { name: d.removeFromPage }).getAttribute('aria-keyshortcuts') === 'Delete');
    await press(page, DELETE);
    check('Delete takes the selected reader off with its line', await node(front.readerDeviceTitle).count() === 0 && await lines('reader').count() === 1 && await selected(canvas) === '');
    await press(page, UNDO);
    check('Ctrl+Z brings it back to its place, with its line and selected', await drawing(canvas) === opened && await selected(canvas) === front.readerDeviceTitle, await selected(canvas));
    await press(page, REDO);
    check('Ctrl+Y takes it off again', await node(front.readerDeviceTitle).count() === 0);
    await pressPersian(page, 'KeyZ', 'ظ');
    check('Ctrl+Z works with a Persian keyboard', await drawing(canvas) === opened);
    await pressPersian(page, 'KeyY', 'غ');
    check('and Ctrl+Y too', await node(front.readerDeviceTitle).count() === 0);
    await press(page, UNDO);

    await lineEnd(`reader:${front.readerDeviceId}`, 'door').click();
    await press(page, DELETE);
    check('on a selected line Delete removes only the line', await node(front.readerDeviceTitle).isVisible() && await lines('reader').count() === 1 && await notes.getByText(fill(d.looseEquipment, { count: 1 })).isVisible());
    await press(page, UNDO);
    check('and one undo connects the reader again', await drawing(canvas) === opened && await notes.innerText() === '');

    await page.locator('button.guardian-board-heading').click();
    await press(page, DELETE);
    await terminal('relay', 1).click();
    await press(page, DELETE);
    check('the board itself and a free terminal are not removed', await drawing(canvas) === opened && await terminal('relay', 1).isVisible());
  });

  await section('terminals and doors', async () => {
    await dragTo(page, terminal('relay', 1), node(front.title));
    const connected = await drawing(canvas);
    check('a line from the board selects its terminal', await selected(canvas) === `${d.kinds.relay} ۱` && connected !== opened, await selected(canvas));
    await press(page, DELETE);
    check('Delete frees the terminal, and it stays selected', !await isUsed('relay', 1) && await lines('relay').count() === 0 && await selected(canvas) === `${d.kinds.relay} ۱` && await drawing(canvas) === opened);
    await press(page, UNDO);
    check('undone it is connected again', await drawing(canvas) === connected);
    await node(back.title).click();
    await lines('relay').click();
    check('a click on a line selects its terminal', await selected(canvas) === `${d.kinds.relay} ۱`);
    await settings.getByRole('button', { name: d.freeTerminal }).click();
    check('the button does the same as the key', await drawing(canvas) === opened);
    await press(page, UNDO);

    await dragTo(page, lineEnd('relay:1', 'door'), { of: item(front.title), x: 0.3, y: 0 });
    const moved = await drawing(canvas);
    await terminal('gpio', 2).click();
    await chooseOption(settings, settings.getByLabel(t.ioPorts.fields.gpioType, { exact: true }), { value: '6' });
    check('an IO port without a door has its arrow', await arrows.count() === 1);
    const complete = await drawing(canvas);
    await node(front.title).click();
    await press(page, DELETE);
    check('the door goes with its relay and its reader, and the page says that it will be deleted', await node(front.title).count() + await node(front.readerDeviceTitle).count() === 0 && !await isUsed('relay', 1)
      && await arrows.count() === 1 && await notes.getByText(fill(d.removalCount_other, { count: 1 })).isVisible(), await notes.innerText());
    await shot('board-designer-undo-removed');
    await press(page, UNDO);
    check('one undo brings all of it back, with the places of the lines', await drawing(canvas) === complete && await notes.innerText() === '');
    await press(page, UNDO);
    check('then the arrow goes', await drawing(canvas) === moved);
    await press(page, UNDO);
    check('then the end of the line goes back', await drawing(canvas) === connected);
    await press(page, UNDO, 4);
    check('undone to the start, and no further', await drawing(canvas) === opened);
    await press(page, REDO, 3);
    check('redone step by step', await drawing(canvas) === complete);
    await press(page, REDO, 3);
    check('up to the last change', await node(front.title).count() === 0 && await node(back.title).isVisible());
    await press(page, UNDO, 4);
    await dragTo(page, point(item(back.title), 'right'), terminal('wiegand', 1));
    const added = await drawing(canvas);
    await press(page, REDO);
    check('after a new change there is nothing to redo', await drawing(canvas) === added && await isUsed('wiegand', 1));
    await press(page, UNDO);
    await page.getByRole('button', { name: d.backToBoards }).click();
    await page.getByText(d.chooseBoard).waitFor();
    check('undone completely the page has nothing to save and is left without a question', await page.getByRole('dialog').count() === 0);
  });
}

async function settingsPart({ page, shot, settings, canvas, field, inSettings, saveButton, node, terminal, lines, placeOf, add }) {
  let opened;
  const title = field(f.title);
  const isFaded = () => saveButton.evaluate((button) => button.className.includes('cursor-not-allowed'));

  await section('what is typed', async () => {
    await openDesigner(page, plain.id, front.title);
    opened = await drawing(canvas);
    check('at first there is nothing to save', await isFaded());
    await node(front.title).click();
    await title.press('End');
    await title.pressSequentially(' شمالی');
    check('the canvas follows the typing', await node(`${front.title} شمالی`).isVisible() && !await isFaded());
    await press(page, UNDO);
    check('one Ctrl+Z in the box takes back the whole text', await title.inputValue() === front.title && await drawing(canvas) === opened && await isFaded(), await title.inputValue());
    await press(page, REDO);
    check('and Ctrl+Y gives it back', await title.inputValue() === `${front.title} شمالی`);
    await title.press('Home');
    await press(page, DELETE);
    check('Delete in the box removes a letter, not the door', await title.inputValue() === `${front.title} شمالی`.slice(1) && await lines('reader').count() === 2, await title.inputValue());

    const duration = field(f.doorUnlockDuration);
    const before = await duration.inputValue();
    await duration.press('End');
    await duration.pressSequentially('25');
    await press(page, UNDO);
    check('two boxes are two steps', await duration.inputValue() === before && await title.inputValue() === `${front.title} شمالی`.slice(1), await duration.inputValue());
    await press(page, UNDO, 2);
    check('all of it is undone', await drawing(canvas) === opened && await isFaded());

    await dragTo(page, terminal('relay', 1), node(front.title));
    const connected = await drawing(canvas);
    const seconds = field(t.relays.fields.activationDuration);
    await seconds.pressSequentially('45');
    await field(t.relays.fields.description).pressSequentially('قفل برقی');
    await press(page, UNDO);
    check('the time of a relay is typed in one step too', await seconds.inputValue() === '45' && await field(t.relays.fields.description).inputValue() === '');
    await press(page, UNDO);
    check('and is empty again after the next one', await seconds.inputValue() === '' && await drawing(canvas) === connected);
    await press(page, UNDO);
    check('then the relay is free', await drawing(canvas) === opened && await isFaded());
  });

  await section('lists, check boxes and a new door', async () => {
    await node(front.title).click();
    const direction = () => selectedValue(settings, inSettings(f.ioType));
    const first = await direction();
    for (const value of ['3', '2']) await chooseOption(settings, field(f.ioType), { value });
    await press(page, UNDO);
    check('each choice in a list is a step', await direction() === '3');
    await press(page, UNDO);
    check('until the saved one', await direction() === first && await isFaded(), await direction());
    const active = settings.getByLabel(f.isActive);
    await active.click();
    await active.click();
    await press(page, UNDO);
    check('each click on a check box is a step', !await active.isChecked());
    await press(page, UNDO);
    check('the check box is as before', await active.isChecked() && await isFaded());
    await active.focus();
    await press(page, DELETE);
    check('on a check box Delete removes the door', await node(front.title).count() === 0);
    await press(page, UNDO);

    await add(d.doorKinds[3]);
    await press(page, DELETE);
    check('a new door goes with Delete while the focus is still in the box', await drawing(canvas) === opened);
    await press(page, UNDO);
    check('and comes back selected', await selected(canvas) === d.doorKinds[3], await selected(canvas));
    await chooseOption(settings, field(f.doorNumber), { value: '4' });
    await press(page, UNDO);
    check('its number is a step', await selectedValue(settings, inSettings(f.doorNumber)) === '3');
    await press(page, UNDO);
    check('the next one takes the door off', await drawing(canvas) === opened && await isFaded());
  });

  await section('dragging', async () => {
    const start = await placeOf(back.title);
    const line = () => lines('reader').evaluateAll((items) => items.map((item) => item.getAttribute('style')).sort().join());
    const [box, before] = [await node(back.title).boundingBox(), await line()];
    await node(front.title).click();
    await drag(page, node(back.title), 90, 30);
    const moved = await node(back.title).boundingBox();
    check('while it is dragged the door follows the pointer, and its line too', Math.abs(moved.x - box.x - 90) < 2 && Math.abs(moved.y - box.y - 30) < 2 && await line() !== before, JSON.stringify({ box, moved }));
    await page.mouse.up();
    const first = await placeOf(back.title);
    await drag(page, node(back.title), -40, 40);
    await page.mouse.up();
    const second = await placeOf(back.title);
    check('it stays where it is put, and is selected', new Set([start, first, second]).size === 3 && await selected(canvas) === back.title && !await isFaded(), [start, first, second].join(' | '));
    await press(page, UNDO);
    check('one undo takes back one drag', await placeOf(back.title) === first && await selected(canvas) === back.title);
    await press(page, UNDO);
    check('and one more the other', await drawing(canvas) === opened && await isFaded());
    await press(page, REDO, 2);
    check('redone', await placeOf(back.title) === second);
    await press(page, UNDO, 2);

    await node(front.title).click();
    await drag(page, node(back.title), 2, 1);
    await page.mouse.up();
    check('a click that shakes a little selects and moves nothing', await selected(canvas) === back.title && await drawing(canvas) === opened && await isFaded());

    await drag(page, node(back.title), 60, 20);
    await press(page, DELETE);
    check('Delete works while the door is dragged', await node(back.title).count() === 0);
    await page.mouse.up();
    await page.mouse.move(700, 500, { steps: 4 });
    await press(page, UNDO);
    await page.mouse.move(760, 420, { steps: 4 });
    check('after an undo it stands still again', await drawing(canvas) === opened);
    await shot('board-designer-undo-dragged');
  });
}

async function savePart({ page, shot, canvas, field, saveButton, status, notes, node, item, terminal, point, placeOf, add }) {
  let opened;
  const question = page.getByRole('dialog').last();

  await section('a reader and its choice', async () => {
    await openDesigner(page, boardId, lobby.title);
    opened = await drawing(canvas);
    await add(d.kinds.reader);
    const picker = pickerDialog(page, d.kinds.reader);
    const row = await findRecord(picker, t, spare.title);
    const empty = await drawing(canvas);
    await press(page, UNDO);
    await row.locator('input.grid-view-checkbox').check();
    await press(page, DELETE);
    await press(page, UNDO);
    check('in an open picker the keys do nothing on the canvas', await drawing(canvas) === empty && empty !== opened);
    await confirmPicker(picker, t);
    const chosen = await drawing(canvas);
    check('the reader stands on the canvas', await selected(canvas) === spare.title);
    await press(page, UNDO);
    check('adding it and choosing which one is one step', await drawing(canvas) === opened);
    await press(page, REDO);
    check('redone with its choice', await drawing(canvas) === chosen);

    await dragTo(page, point(item(spare.title), 'right'), node(lobby.title));
    check('connected: the old reader of the door waits without a door', await notes.getByText(fill(d.looseEquipment, { count: 1 })).isVisible() && await node(lobby.readerDeviceTitle).isVisible());
    await press(page, UNDO);
    check('undone: the door has its old reader again', await drawing(canvas) === chosen);
    await dragTo(page, point(item(spare.title), 'right'), node(lobby.title), { release: false });
    await press(page, UNDO);
    await page.mouse.up();
    check('an undo while a line is drawn takes the reader off, and the line connects nothing', await drawing(canvas) === opened && await canvas.locator('.guardian-wire[data-kind=preview]').count() === 0 && await notes.innerText() === '');
  });

  await section('outside the page', async () => {
    await node(lobby.title).click();
    const search = page.getByRole('searchbox', { name: t.menu.search });
    await search.fill('درب');
    await search.press('Home');
    await press(page, DELETE);
    await press(page, UNDO);
    check('in the search box of the menu the keys are for its text', await search.inputValue() !== 'رب' && await drawing(canvas) === opened, await search.inputValue());
    await search.fill('درب');
    await page.locator('#side-menu-search-results button').first().focus();
    await press(page, DELETE);
    check('and with the focus in the menu nothing is removed', await drawing(canvas) === opened && await selected(canvas) === lobby.title);
    await search.fill('');
  });

  await section('a save that is refused', async () => {
    await node(lobby.readerDeviceTitle).click();
    await press(page, DELETE);
    await saveRefused(page, d.readerRequired);
    await press(page, UNDO);
    check('a door without a reader: undone, and the message is gone', await drawing(canvas) === opened && await status.innerText() === '');
    await node(lobby.title).click();
    await press(page, DELETE);
    await saveButton.click();
    await question.getByRole('button', { name: t.buildingDoors.save }).waitFor();
    const removed = await drawing(canvas);
    await press(page, UNDO);
    await press(page, DELETE);
    check('while the page asks a question the keys do nothing', await drawing(canvas) === removed && removed !== opened);
    await question.getByRole('button', { name: t.common.cancel }).click();
    await question.waitFor({ state: 'detached' });
    await confirmSave(page, fill(d.failedItem, { title: lobby.title, detail: t.buildingDoors.errors['used-in-access-level'] }));
    await press(page, UNDO);
    check('a door that the server does not delete comes back with one undo', await drawing(canvas) === opened && await notes.innerText() === '' && await status.innerText() === '');
    await shot('board-designer-undo-refused');
  });

  await section('a save that is finished', async () => {
    await dragTo(page, terminal('relay', 1), node(yard.title));
    await saveDesign(page);
    const saved = await drawing(canvas);
    await press(page, UNDO);
    check('what is on the server is not undone', await drawing(canvas) === saved && (await relays()).length === 1);
    await terminal('relay', 1).click();
    await press(page, DELETE);
    await press(page, UNDO);
    check('a change after the save is', await drawing(canvas) === saved);
    await press(page, REDO);
    await confirmSave(page);
    check('a terminal that was freed with Delete is deleted by the save', (await relays()).length === 0 && await drawing(canvas) === opened);
    await press(page, UNDO);
    check('and its relay does not come back as another one', await drawing(canvas) === opened);

    const place = await placeOf(yard.title);
    await drag(page, node(yard.title), 70, 25);
    await page.mouse.up();
    await saveDesign(page);
    await press(page, UNDO);
    check('places are only in the browser: a drag is undone after a save too', await placeOf(yard.title) === place);
  });

  await section('a door with ports that the server does not delete', async () => {
    await dragTo(page, terminal('relay', 1), node(lobby.title));
    await dragTo(page, terminal('wiegand', 1), node(lobby.title));
    await saveDesign(page);
    const [saved, ports] = [await drawing(canvas), await savedPorts()];
    await node(lobby.title).click();
    await press(page, DELETE);
    check('its ports leave the canvas with it', await terminal('relay', 1).getAttribute('data-used') !== 'true' && await terminal('wiegand', 1).getAttribute('data-used') !== 'true');
    await confirmSave(page, fill(d.failedItem, { title: lobby.title, detail: t.buildingDoors.errors['used-in-access-level'] }));
    check('it keeps its ports on the server', await savedPorts() === ports && JSON.parse(ports).length === 2, await savedPorts());
    await press(page, UNDO);
    check('one undo brings it back with them, and nothing is left to save', await drawing(canvas) === saved && await notes.innerText() === '' && await status.innerText() === '');
    await shot('board-designer-undo-refused-ports');
    await terminal('relay', 1).click();
    await field(f.title).fill('رله لابی');
    await saveDesign(page);
    check('a port that was added again can be changed', (await relays()).map(({ title, doorId }) => title + doorId).join() === `رله لابی${lobby.id}`, await savedPorts());
  });
}

const languagePart = (language, locale, colorScheme, width) => designerPart(results, `${language} ${width}`, async ({ page, shot, settings }) => {
  await openDesigner(page, plain.id, front.title);
  const hint = settings.getByText(locales[language].boardDesigner.shortcuts, { exact: true });
  await hint.scrollIntoViewIfNeeded();
  check(`${language} ${width}: the keys are named and fit`, await hint.isVisible() && await fitsSideways(page.locator('html')) && await fitsSideways(settings));
  await shot(`board-designer-undo-${language}-${colorScheme}-${width}`);
}, { language, locale, colorScheme, width });

try {
  await Promise.all([designerPart(results, 'items', itemsPart), designerPart(results, 'settings', settingsPart), designerPart(results, 'save', savePart)]);
  await Promise.all([languagePart('en', 'en-US', 'dark', 1440), languagePart('ar', 'ar-SA', 'light', 390)]);
} finally {
  await world.cleanup();
}
finish();
