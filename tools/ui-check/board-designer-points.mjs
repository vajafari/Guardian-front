// Live check of the connection points of the board designer (/devices/board-designer): every item has four of them, one in the middle of each
// side, and a line is drawn from each and to each, with the mouse, with two clicks or with the keyboard. A line stays at the points that the user has
// chosen: after a move, a save, a reload and an undo, also for a door and a relay that get their ids from the server. A line that is dropped on
// the item itself, and a line that was never drawn by hand, goes to the side that faces the other item. Drawing the same line again only
// moves it. What cannot be connected says so.
// Where the lines end is measured on the screen. Test data: access-world.mjs (made and deleted through the API).
// Needs GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD (admin), GUARDIAN_API_URL and GUARDIAN_UI_URL.
// node tools/ui-check/board-designer-points.mjs
import { createResults, createWorld, fill, fitsSideways, locales } from './access-world.mjs';
import { designerPart, drag, openDesigner, saveDesign } from './board-designer-helpers.mjs';
import { pickerText } from './equipment-picker-helpers.mjs';

const results = createResults();
const { check, section, finish } = results;
const world = await createWorld('Points');
const { api, prefix, boardId, lobby, yard } = world;
const t = locales.fa;
const d = t.boardDesigner;
const p = t.equipmentPicker;
const f = t.buildingDoors.fields;
const SIDES = ['top', 'right', 'bottom', 'left'];

const portBoard = await world.addBoard('برد پورت ها');
const gate = await world.addDoor(1, 'درب جلو', { deviceId: portBoard.id });
const newReader = await world.addReader('ریدر تازه');
const mixed = await world.addBoard('برد ساده');
const front = await world.addDoor(1, 'درب یک', { deviceId: mixed.id });
const back = await world.addDoor(2, 'درب دو', { deviceId: mixed.id });

/**
 * Where the lines of a kind really end, measured on the screen: `[start, end]` for each line, as «title:side» or «relay:2» for a terminal of
 * the board. An end that is on no point gives its coordinates.
 */
const lineEnds = (canvas, kind) => canvas.evaluate((region, wanted) => {
  const stage = region.querySelector('.guardian-canvas').getBoundingClientRect();
  const points = [...region.querySelectorAll('.guardian-node-socket, [data-terminal-key]')].map((point) => {
    const { left, top, width, height } = point.getBoundingClientRect();
    return {
      name: point.dataset.terminalKey ?? `${point.closest('.guardian-node').innerText.trim()}:${point.dataset.side}`,
      x: left + width / 2 - stage.left, y: top + height / 2 - stage.top,
    };
  });
  return [...region.querySelectorAll(`.guardian-wire[data-kind="${wanted}"]`)].map(({ style }) => {
    const [x, y, length] = [style.left, style.top, style.width].map(parseFloat);
    const angle = parseFloat(style.transform.replace('rotate(', ''));
    return [[x, y], [x + Math.cos(angle) * length, y + Math.sin(angle) * length]].map(([endX, endY]) =>
      points.find((point) => Math.hypot(point.x - endX, point.y - endY) < 2)?.name ?? `${Math.round(endX)},${Math.round(endY)}`);
  });
}, kind);
/** Whether exactly one line of the kind goes from this point to that one. */
const isAttached = async (canvas, kind, start, end) => (await lineEnds(canvas, kind)).filter((line) => line.join() === [start, end].join()).length === 1;
const endsText = async (canvas, kind) => (await lineEnds(canvas, kind)).map((line) => line.join(' → ')).join(' | ');

async function sidesPart({ page, shot, canvas, node, socket, drawLine, wires, notes, field, saveButton, placeOf, status }) {
  const [door, reader] = [lobby.title, lobby.readerDeviceTitle];
  const attached = (readerSide, doorSide) => isAttached(canvas, 'reader', `${reader}:${readerSide}`, `${door}:${doorSide}`);
  const isFaded = () => saveButton.evaluate((button) => button.className.includes('cursor-not-allowed'));

  await section('a line at the points that the user chooses', async () => {
    await openDesigner(page, boardId, door);
    check('without a choice the line goes from the door down to its reader', await attached('top', 'bottom') && await isFaded(), await endsText(canvas, 'reader'));
    for (const [readerSide, doorSide] of [['right', 'right'], ['bottom', 'left'], ['left', 'top'], ['top', 'bottom']]) {
      await socket('reader', reader, readerSide).click();
      await socket('door', door, doorSide).click();
      check(`two clicks: from the ${readerSide} of the reader to the ${doorSide} of the door`, await attached(readerSide, doorSide), await endsText(canvas, 'reader'));
    }
    check('the connection itself is the same all the time', await wires('reader').count() === 2 && await notes.innerText() === '' && await pickerText(field(d.kinds.door)) === `${door} ${t.buildingDoors.usages[1]}`);
    await drawLine(socket('door', door, 'left'), socket('reader', reader, 'left'));
    check('with the mouse, from the door to the reader', await attached('left', 'left'), await endsText(canvas, 'reader'));
    await socket('reader', reader, 'right').focus();
    await page.keyboard.press('Enter');
    await socket('door', door, 'top').focus();
    await page.keyboard.press('Enter');
    check('with the keyboard', await attached('right', 'top'), await endsText(canvas, 'reader'));
    await shot('board-designer-points');
    await page.keyboard.press('Control+z');
    check('one undo puts the line back to the points before', await attached('left', 'left'), await endsText(canvas, 'reader'));
    await page.keyboard.press('Control+y');
    check('and a redo to the new ones', await attached('right', 'top'), await endsText(canvas, 'reader'));
  });

  await section('it stays there', async () => {
    const before = await placeOf(reader);
    await drag(page, node(reader), -180, -30);
    check('while the reader is dragged', await attached('right', 'top'), await endsText(canvas, 'reader'));
    await page.mouse.up();
    const place = await placeOf(reader);
    check('and when it is put down', place !== before && await attached('right', 'top'), await endsText(canvas, 'reader'));
    const sent = [];
    page.on('request', (request) => { if (request.method() === 'POST' && /\/(Save|Delete)\//.test(request.url())) sent.push(request.url()); });
    await saveDesign(page);
    check('a save of moved items and lines asks the server for nothing', sent.length === 0 && await isFaded(), sent.join());
    await openDesigner(page, boardId, door);
    check('after a reload the line and the reader are where they were', await attached('right', 'top') && await placeOf(reader) === place, await endsText(canvas, 'reader'));
  });

  await section('a line that is dropped on an item', async () => {
    await drawLine(socket('reader', reader, 'bottom'), node(door));
    check('starts at the chosen point and ends at the side that faces the reader', await attached('bottom', 'left'), await endsText(canvas, 'reader'));
    await drag(page, node(reader), 170, 90);
    await page.mouse.up();
    check('when the reader is moved, only that side changes', await attached('bottom', 'bottom'), await endsText(canvas, 'reader'));

    // While the line is still under the mouse it already shows where it will be attached.
    const [from, over] = [await socket('reader', reader, 'left').boundingBox(), await node(yard.title).boundingBox()];
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(over.x + 30, over.y + 12, { steps: 8 });
    await page.mouse.move(over.x + 34, over.y + 14, { steps: 2 });
    await canvas.locator('.guardian-wire[data-kind=preview]').waitFor();
    const [preview] = await lineEnds(canvas, 'preview');
    check('a dragged line jumps to the point of the item under it', preview[0] === `${reader}:left` && SIDES.some((side) => preview[1] === `${yard.title}:${side}`), preview.join(' → '));
    await shot('board-designer-points-preview');
    await page.mouse.up();
    const [, side] = preview[1].split(':');
    check('and is attached there: the reader leaves its old door', await isAttached(canvas, 'reader', `${reader}:left`, `${yard.title}:${side}`) && await wires('reader').count() === 1
      && await notes.getByText(fill(d.looseEquipment, { count: 1 })).isVisible(), await endsText(canvas, 'reader'));
    await drawLine(socket('door', door, 'right'), node(reader));
    check('back at its door the line has only the points of the last drawing', (await lineEnds(canvas, 'reader')).some(([start, end]) => start.startsWith(`${reader}:`) && end === `${door}:right`), await endsText(canvas, 'reader'));
  });

  await section('what does not connect', async () => {
    const drawn = await endsText(canvas, 'reader');
    await socket('reader', reader, 'left').click();
    await socket('reader', reader, 'top').click();
    check('a second point of the same item: the line starts there instead', await page.getByText(d.chooseSocket).isVisible() && await socket('reader', reader, 'top').getAttribute('aria-pressed') === 'true'
      && await socket('reader', reader, 'left').getAttribute('aria-pressed') === 'false');
    await page.keyboard.press('Escape');
    check('Escape ends it', await page.getByText(d.chooseSocket).count() === 0 && await page.getByText(d.connectHint).isVisible());
    await drawLine(socket('reader', reader, 'left'), node(reader));
    await drawLine(socket('reader', reader, 'left'), socket('reader', reader, 'right'));
    check('a line that comes back to its own item does nothing', await endsText(canvas, 'reader') === drawn && await status.innerText() === '' && await page.getByText(d.connectHint).isVisible());
    await drawLine(socket('door', door, 'bottom'), socket('door', yard.title, 'top'));
    await status.getByText(d.incompatible, { exact: true }).waitFor();
    check('two doors: the page says what connects to what', await endsText(canvas, 'reader') === drawn);
    await shot('board-designer-points-incompatible');
    await socket('reader', reader, 'left').click();
    await canvas.locator('button.guardian-terminal[data-kind=relay]').first().click();
    await status.getByText(d.incompatible, { exact: true }).waitFor();
    check('a reader and a terminal of the board do not connect either', await endsText(canvas, 'reader') === drawn);
  });
}

async function portsPart({ page, shot, settings, canvas, field, add, choose, node, socket, drawLine, wires, status }) {
  const [newDoor, lock, button] = [`${prefix} درب تازه`, `${prefix} قفل`, `${prefix} شستی`];
  const terminal = (kind, number) => canvas.locator(`button.guardian-terminal[data-kind=${kind}]`).nth(number - 1);

  await section('ports, their doors and the terminals of the board', async () => {
    await openDesigner(page, portBoard.id, gate.title);
    await add(d.doorKinds[1]);
    await field(f.title).fill(newDoor);
    await choose(`${f.readerDevice} *`, newReader.title);
    await add(d.relayKinds[1]);
    await field(f.title).fill(lock);
    await add(t.ioPorts.gpioTypes[4]);
    await field(f.title).fill(button);

    await drawLine(socket('relay', lock, 'right'), terminal('relay', 3));
    check('a lock goes from its right side to a terminal', await isAttached(canvas, 'relay', `${lock}:right`, 'relay:3'), await endsText(canvas, 'relay'));
    await drawLine(terminal('relay', 2), socket('relay', lock, 'bottom'));
    check('drawn from another terminal it goes there', await isAttached(canvas, 'relay', `${lock}:bottom`, 'relay:2') && await wires('relay').count() === 1, await endsText(canvas, 'relay'));
    await drawLine(socket('gpio', button, 'top'), canvas.locator('button.guardian-board-heading'));
    check('dropped on the board it takes the nearest terminal of its kind', await isAttached(canvas, 'gpio', `${button}:top`, 'gpio:1'), await endsText(canvas, 'gpio'));
    await terminal('gpio', 1).click();
    await socket('gpio', button, 'left').click();
    check('the same terminal again only moves the line', await isAttached(canvas, 'gpio', `${button}:left`, 'gpio:1') && await status.innerText() === '', await endsText(canvas, 'gpio'));
    await drawLine(socket('relay', lock, 'left'), terminal('gpio', 2));
    await status.getByText(d.incompatible, { exact: true }).waitFor();
    check('a lock does not go to a GPIO terminal', await isAttached(canvas, 'relay', `${lock}:bottom`, 'relay:2'));

    await socket('relay', lock, 'top').click();
    await socket('door', newDoor, 'left').click();
    await socket('door', gate.title, 'top').click();
    await socket('gpio', button, 'right').click();
    const doorLines = async () => await isAttached(canvas, 'door', `${lock}:top`, `${newDoor}:left`) && await isAttached(canvas, 'door', `${button}:right`, `${gate.title}:top`);
    check('and both go to their doors, whichever end was chosen first', await doorLines(), await endsText(canvas, 'door'));
    await socket('reader', newReader.title, 'right').click();
    await socket('door', newDoor, 'right').click();
    await shot('board-designer-points-ports');
    await saveDesign(page);
    const [relay] = await api(`/api/core/GuardianControllerRelay/GetAll/${portBoard.id}`);
    const door = (await world.boardDoors()).find(({ title }) => title === newDoor);
    check('saved: the lock belongs to the door that was added with it', relay.doorId === door.id && relay.relayNumber === 2, JSON.stringify(relay));
    await openDesigner(page, portBoard.id, newDoor);
    check('after a reload every line is at its points, also at items that got their ids from the server', await doorLines() && await isAttached(canvas, 'relay', `${lock}:bottom`, 'relay:2')
      && await isAttached(canvas, 'gpio', `${button}:left`, 'gpio:1') && await isAttached(canvas, 'reader', `${newReader.title}:right`, `${newDoor}:right`),
      [await endsText(canvas, 'door'), await endsText(canvas, 'relay'), await endsText(canvas, 'gpio'), await endsText(canvas, 'reader')].join(' || '));

    await node(lock).click();
    await choose(`${d.kinds.door} *`, gate.title);
    check('another door in the settings: the line to it has no chosen points', (await lineEnds(canvas, 'door')).some(([start, end]) => start.startsWith(`${lock}:`) && end.startsWith(`${gate.title}:`)), await endsText(canvas, 'door'));
    await settings.getByRole('button', { name: t.common.delete, exact: true }).click();
    await page.keyboard.press('Control+z');
    check('a removed lock comes back with its lines', await isAttached(canvas, 'relay', `${lock}:bottom`, 'relay:2'), await endsText(canvas, 'relay'));
  });
}

async function itemsPart({ page, shot, canvas, add }) {
  await section('every item has four points', async () => {
    // An older version of the page has kept only the places.
    await page.evaluate(([id, itemId]) => localStorage.setItem(`guardian:board-layout:${id}`, JSON.stringify({ board: { x: 34, y: 82 }, [itemId]: { x: 420, y: 330 } })), [mixed.id, back.id]);
    await openDesigner(page, mixed.id, front.title);
    const place = await canvas.locator(`[data-canvas-item="${back.id}"]`).evaluate(({ style }) => [style.left, style.top].map(parseFloat));
    check('a layout without chosen points is still read', place.join() === '1270,940' && await isAttached(canvas, 'reader', `${front.readerDeviceTitle}:top`, `${front.title}:bottom`), `${place.join()} ${await endsText(canvas, 'reader')}`);
    for (const label of [...Object.values(d.doorKinds), d.relayKinds[1], t.ioPorts.gpioTypes[4], d.kinds.wiegand]) await add(label);
    for (const kind of ['reader', 'camera', 'elevator']) {
      await add(d.kinds[kind]);
      const picker = page.getByRole('dialog', { name: d.kinds[kind] });
      await picker.getByRole('button', { name: t.common.cancel, exact: true }).click();
      await picker.waitFor({ state: 'detached' });
    }
    const items = await canvas.locator('.guardian-node').evaluateAll((nodes) => nodes.map((node) => {
      const box = node.getBoundingClientRect();
      const middles = { top: [box.width / 2, 0], right: [box.width, box.height / 2], bottom: [box.width / 2, box.height], left: [0, box.height / 2] };
      const points = [...node.querySelectorAll('.guardian-node-socket')].map((point) => {
        const { left, top, width, height } = point.getBoundingClientRect();
        const [x, y] = middles[point.dataset.side];
        return { side: point.dataset.side, label: point.getAttribute('aria-label'), isInPlace: Math.hypot(left + width / 2 - box.left - x, top + height / 2 - box.top - y) < 2 };
      });
      return { kind: node.dataset.kind, title: node.innerText.trim(), points };
    }));
    const kinds = new Set(items.map(({ kind }) => kind));
    check('doors, readers, a camera, an elevator, a lock, an IO port and a Wiegand port', kinds.size === 7 && items.length === 13, `${items.length}: ${[...kinds].join()}`);
    check('each with a point in the middle of each of its four sides', items.every(({ points }) => points.map(({ side }) => side).join() === SIDES.join() && points.every(({ isInPlace }) => isInPlace)), JSON.stringify(items));
    check('and each point has a name of its own', items.every(({ kind, title, points }) => points.every(({ side, label }) => label === fill(d.socket, { kind: d.kinds[kind], title, side: d.sides[side] }))), JSON.stringify(items[0]));
    await shot('board-designer-points-items');
  });
}

const languagePart = (language, locale, colorScheme, width) => designerPart(results, `${language} ${colorScheme} ${width}`, async ({ page, shot, canvas, socket, drawLine }) => {
  const texts = locales[language].boardDesigner;
  await openDesigner(page, mixed.id, front.title);
  if (width < 640) await page.locator('button[aria-controls=dashboard-side-menu][aria-expanded=true]').click(); // the menu takes half of a phone
  await drawLine(socket('reader', front.readerDeviceTitle, 'left'), socket('door', front.title, 'left'));
  check(`${language} ${width}: the points have names, and left is left`, await isAttached(canvas, 'reader', `${front.readerDeviceTitle}:left`, `${front.title}:left`)
    && await page.getByText(texts.connectHint).isVisible() && await fitsSideways(page.locator('html')), await endsText(canvas, 'reader'));
  await shot(`board-designer-points-${language}-${colorScheme}-${width}`);
}, { language, locale, colorScheme, width });

try {
  await Promise.all([designerPart(results, 'sides', sidesPart), designerPart(results, 'ports', portsPart), designerPart(results, 'items', itemsPart)]);
  await Promise.all([languagePart('en', 'en-US', 'dark', 1440), languagePart('ar', 'ar-SA', 'light', 390), languagePart('fa', 'fa-IR', 'dark', 1440)]);
} finally {
  await world.cleanup();
}
finish();
