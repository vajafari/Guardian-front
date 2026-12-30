// Live check of the keys of the board designer (/devices/board-designer): Delete removes the selected item, Ctrl+Z undoes and Ctrl+Y redoes.
// The items with their lines and places, also with a Persian keyboard and wherever the focus is; the settings, where a typed text is one step;
// the dragged items, where a drag is one step and a click that shakes is none; a new reader and its choice as one step; dialogs and the side
// menu, where the keys do nothing on the canvas; and the save: a refused one can be undone, a finished one cannot.
// Test data: access-world.mjs (made and deleted through the API). The parts run at the same time, and only the last one saves.
// Needs GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD (admin), GUARDIAN_API_URL and GUARDIAN_UI_URL.
// node tools/ui-check/board-designer-undo.mjs
import { createResults, createWorld, fill, fitsSideways, locales } from './access-world.mjs';
import { designerPart, drag, openDesigner, saveDesign, saveRefused } from './board-designer-helpers.mjs';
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

const [DELETE, UNDO, REDO] = ['Delete', 'Control+z', 'Control+y'];
/** Presses a key as many times as given, or several keys one after the other. */
const press = async (page, key, times = 1) => { for (let count = 0; count < times; count += 1) await page.keyboard.press(key); };
/** Presses Ctrl and the key at this place while the keyboard is on Persian: the browser then reports the Persian letter. */
async function pressPersian(page, code, letter) {
  const client = await page.context().newCDPSession(page);
  const event = { modifiers: 2, code, key: letter, windowsVirtualKeyCode: code.charCodeAt(3) };
  await client.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...event });
  await client.send('Input.dispatchKeyEvent', { type: 'keyUp', ...event });
  await client.detach();
}
/** Everything on the canvas: the items with their names and places, and the number of lines. */
const drawing = (canvas) => canvas.evaluate((region) => JSON.stringify([
  [...region.querySelectorAll('[data-canvas-item]')].map((item) => [item.dataset.canvasItem, item.style.left, item.style.top, item.innerText.trim()].join(' ')).sort(),
  region.querySelectorAll('.guardian-wire').length,
]));
const selected = async (canvas) => (await canvas.locator('.guardian-node[data-selected=true]').allInnerTexts()).map((text) => text.trim()).join();
async function itemsPart({ page, shot, settings, canvas, field, status, notes, node, wires, add, choose }) {
  let opened;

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
    check('Delete takes the selected reader off with its line', await node(front.readerDeviceTitle).count() === 0 && await wires('reader').count() === 1 && await selected(canvas) === '');
    await press(page, UNDO);
    check('Ctrl+Z brings it back to its place, with its line and selected', await drawing(canvas) === opened && await selected(canvas) === front.readerDeviceTitle, await selected(canvas));
    await press(page, REDO);
    check('Ctrl+Y takes it off again', await node(front.readerDeviceTitle).count() === 0);
    await pressPersian(page, 'KeyZ', 'ظ');
    check('Ctrl+Z works with a Persian keyboard', await drawing(canvas) === opened);
    await pressPersian(page, 'KeyY', 'غ');
    check('and Ctrl+Y too', await node(front.readerDeviceTitle).count() === 0);
    await press(page, UNDO);

    await page.locator('button.guardian-board-heading').click();
    await press(page, DELETE);
    check('the board itself is not removed', await drawing(canvas) === opened);
  });

  await section('items with lines', async () => {
    await add(d.relayKinds[1]);
    await press(page, DELETE);
    check('a new lock goes with Delete while the focus is still in the box', await drawing(canvas) === opened);
    await press(page, UNDO);
    check('and comes back', await selected(canvas) === d.relayKinds[1]);
    await choose(`${d.kinds.door} *`, front.title);
    await chooseOption(settings, field(d.terminal), { value: '1' });
    const connected = await drawing(canvas);

    await node(front.title).click();
    await press(page, DELETE);
    await status.getByText(d.detachFirst, { exact: true }).waitFor();
    check('a door with a lock stays, as with the button', await drawing(canvas) === connected);
    await wires('relay').click();
    check('a click on a line selects its item', await selected(canvas) === d.relayKinds[1]);
    await press(page, DELETE);
    check('which goes with both of its lines', await drawing(canvas) === opened);
    await node(front.title).click();
    await press(page, DELETE);
    check('then the door goes with its reader, and the page says that it will be deleted', await node(front.title).count() + await node(front.readerDeviceTitle).count() === 0
      && await notes.getByText(fill(d.removalCount_other, { count: 1 })).isVisible());
    await shot('board-designer-undo-removed');
    await press(page, UNDO, 2);
    check('undone twice: the door, the reader, the lock and all lines are back', await drawing(canvas) === connected && await notes.innerText() === '');
    await press(page, UNDO, 4);
    check('undone to the start, and no further', await drawing(canvas) === opened);
    await press(page, REDO, 3);
    check('redone step by step', await drawing(canvas) === connected);
    await press(page, REDO, 3);
    check('up to the last change', await node(front.title).count() + await node(d.relayKinds[1]).count() === 0 && await node(back.title).isVisible());
    await press(page, UNDO, 5);
    await add(d.kinds.wiegand);
    const added = await drawing(canvas);
    await press(page, REDO);
    check('after a new change there is nothing to redo', await drawing(canvas) === added);
    await press(page, UNDO);
    await page.getByRole('button', { name: d.backToBoards }).click();
    await page.getByText(d.chooseBoard).waitFor();
    check('undone completely the page has nothing to save and is left without a question', await page.getByRole('dialog').count() === 0);
  });
}

async function settingsPart({ page, shot, settings, canvas, field, inSettings, saveButton, node, wires, placeOf, add }) {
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
    check('Delete in the box removes a letter, not the door', await title.inputValue() === `${front.title} شمالی`.slice(1) && await wires('reader').count() === 2, await title.inputValue());

    const delay = field(f.openDoorDelay);
    const before = await delay.inputValue();
    await delay.press('End');
    await delay.pressSequentially('25');
    await press(page, UNDO);
    check('two boxes are two steps', await delay.inputValue() === before && await title.inputValue() === `${front.title} شمالی`.slice(1), await delay.inputValue());
    await press(page, UNDO, 2);
    check('all of it is undone', await drawing(canvas) === opened && await isFaded());
  });

  await section('lists, check boxes and the name of a new door', async () => {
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

    await add(d.doorKinds[1]);
    await chooseOption(settings, field(f.usage), { value: '2' });
    check('a new door takes the name of its new usage', await title.inputValue() === d.doorKinds[2]);
    await press(page, UNDO);
    check('one undo gives back the usage with its name', await title.inputValue() === d.doorKinds[1] && await selectedValue(settings, inSettings(f.usage)) === '1');
    await press(page, UNDO);
    check('the next one takes the door off', await drawing(canvas) === opened && await isFaded());
  });

  await section('dragging', async () => {
    const start = await placeOf(back.title);
    const line = () => wires('reader').evaluateAll((items) => items.map((item) => item.getAttribute('style')).sort().join());
    const [box, lines] = [await node(back.title).boundingBox(), await line()];
    await node(front.title).click();
    await drag(page, node(back.title), -90, 30);
    const moved = await node(back.title).boundingBox();
    check('while it is dragged the door follows the pointer, and its line too', Math.abs(moved.x - box.x + 90) < 2 && Math.abs(moved.y - box.y - 30) < 2 && await line() !== lines, JSON.stringify({ box, moved }));
    await page.mouse.up();
    const first = await placeOf(back.title);
    await drag(page, node(back.title), 40, 40);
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

    await drag(page, node(back.title), -60, 20);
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

async function savePart({ page, shot, settings, canvas, field, saveButton, status, notes, node, socket, placeOf, add, choose }) {
  let opened;
  const question = page.getByRole('dialog').last();
  /** Answers the question of the save. It fades out for a moment, and until it is gone the keys do nothing on the canvas. */
  const confirmSave = async () => {
    await question.getByRole('button', { name: t.buildingDoors.save }).click();
    await question.waitFor({ state: 'detached' });
  };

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

    await socket('reader', spare.title, 'right').click();
    await socket('door', lobby.title, 'left').click();
    check('connected: the old reader of the door waits without a door', await notes.getByText(fill(d.looseEquipment, { count: 1 })).isVisible() && await node(lobby.readerDeviceTitle).isVisible());
    await press(page, UNDO);
    check('undone: the door has its old reader again', await drawing(canvas) === chosen);
    await socket('reader', spare.title, 'right').click();
    await page.getByText(d.chooseSocket).waitFor();
    await press(page, UNDO);
    check('an undo also ends a connection that is only half made', await page.getByText(d.chooseSocket).count() === 0 && await drawing(canvas) === opened);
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
    await confirmSave();
    await status.getByText(fill(d.failedItem, { title: lobby.title, detail: t.buildingDoors.errors['used-in-access-level'] })).waitFor();
    await press(page, UNDO);
    check('a door that the server does not delete comes back with one undo', await drawing(canvas) === opened && await notes.innerText() === '' && await status.innerText() === '');
    await shot('board-designer-undo-refused');
  });

  await section('a save that is finished', async () => {
    await add(d.relayKinds[1]);
    await choose(`${d.kinds.door} *`, yard.title);
    await chooseOption(settings, field(d.terminal), { value: '1' });
    await saveDesign(page);
    const saved = await drawing(canvas);
    await press(page, UNDO);
    check('what is on the server is not undone', await drawing(canvas) === saved && (await relays()).length === 1);
    await node(d.relayKinds[1]).click();
    await press(page, DELETE);
    await press(page, UNDO);
    check('a change after the save is', await drawing(canvas) === saved);
    await press(page, REDO);
    await saveButton.click();
    await confirmSave();
    await status.getByText(d.saved).waitFor();
    check('an item that was removed with Delete is deleted by the save', (await relays()).length === 0 && await drawing(canvas) === opened);
    await press(page, UNDO);
    check('and does not come back as another one', await drawing(canvas) === opened);

    const place = await placeOf(yard.title);
    await drag(page, node(yard.title), -70, 25);
    await page.mouse.up();
    await saveDesign(page);
    await press(page, UNDO);
    check('places are only in the browser: a drag is undone after a save too', await placeOf(yard.title) === place);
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
