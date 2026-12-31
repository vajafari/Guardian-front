// Live check of the ends of the lines in the board designer (/devices/board-designer). The points where a line can start are hidden until the pointer is on
// their item (on a touch screen: until it is selected), and a connected line shows its two ends. A line is drawn from each side to each side,
// and its ends are moved along the edge of their items, for a terminal from one side of the board to the other. What the user has chosen stays:
// after a move, a save, a reload and an undo, also for a door and ports that get their ids from the server. An end that the user has not chosen
// goes to the side that faces the other item, and several ends on one side stand apart. A place kept by an older version is not used.
// Where the lines end is measured on the screen. What cannot be connected: board-designer-terminals.mjs.
// Test data: access-world.mjs (made and deleted through the API).
// Needs GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD (admin), GUARDIAN_API_URL and GUARDIAN_UI_URL.
// node tools/ui-check/board-designer-points.mjs
import { join } from 'node:path';
import { OUT_DIR } from './session.mjs';
import { createResults, createWorld, fill, fitsSideways, locales } from './access-world.mjs';
import { designerPart, designerParts, drag, dragTo, endPlace, openDesigner, saveDesign } from './board-designer-helpers.mjs';
import { pickerText } from './equipment-picker-helpers.mjs';

const results = createResults();
const { check, section, finish } = results;
const world = await createWorld('Points');
const { api, prefix, boardId, lobby, yard } = world;
const t = locales.fa;
const d = t.boardDesigner;
const f = t.buildingDoors.fields;

const portBoard = await world.addBoard('برد پورت ها');
const gate = await world.addDoor(1, 'درب جلو', { deviceId: portBoard.id });
const newReader = await world.addReader('ریدر تازه');
const mixed = await world.addBoard('برد ساده');
const front = await world.addDoor(1, 'درب یک', { deviceId: mixed.id });
const back = await world.addDoor(2, 'درب دو', { deviceId: mixed.id });

const readerLine = (door) => `reader:${door.readerDeviceId}`;
/** Moves the pointer away from every item. */
const leave = (page) => page.mouse.move(4, 4);
/** The points that can be seen, each as «item:side». */
const shownPoints = (canvas) => canvas.locator('.guardian-point').evaluateAll((points) => points.filter((point) => getComputedStyle(point).opacity !== '0')
  .map((point) => `${point.closest('[data-end]').dataset.end}:${point.dataset.side}`));
/** How far, in pixels of the canvas, the lines are from the dots at their ends. */
const largestGap = (canvas) => canvas.evaluate((region) => {
  const dots = [...region.querySelectorAll('.guardian-wire-end')].map(({ style }) => [parseFloat(style.left), parseFloat(style.top)]);
  return Math.max(0, ...[...region.querySelectorAll('button.guardian-wire')].flatMap(({ style }) => {
    const [x, y, length] = [style.left, style.top, style.width].map(parseFloat);
    const angle = parseFloat(style.transform.replace('rotate(', ''));
    return [[x, y], [x + Math.cos(angle) * length, y + Math.sin(angle) * length]].map(([endX, endY]) => Math.min(...dots.map((dot) => Math.hypot(dot[0] - endX, dot[1] - endY))));
  }));
});
/** Both ends of a line, for example `right 50 → left 33`: first the end at the terminal or the reader, then the one at the door. */
const endsOf = async ({ lineEnd, item, terminal }, id, door, owner) =>
  `${await endPlace(lineEnd(id, 'item'), owner ? item(owner) : terminal(...id.split(':')))} → ${await endPlace(lineEnd(id, 'door'), item(door))}`;
/** A place of an item for `dragTo`, in parts of its width and its height. */
const within = (of, x, y) => ({ of, x, y });

async function sidesPart(session) {
  const { page, shot, canvas, node, item, terminal, point, lines, lineEnd, notes, field, saveButton, placeOf, status } = session;
  const [door, reader, line] = [lobby.title, lobby.readerDeviceTitle, readerLine(lobby)];
  const ends = () => endsOf(session, line, door, reader);
  const isFaded = () => saveButton.evaluate((button) => button.className.includes('cursor-not-allowed'));

  await section('the points show only when they are needed', async () => {
    await openDesigner(page, boardId, door);
    await leave(page);
    check('at first no point is shown, only the ends of the two lines', (await shownPoints(canvas)).length === 0 && await lines('reader').count() === 2 && await canvas.locator('.guardian-wire-end').count() === 4, (await shownPoints(canvas)).join());
    await shot('board-designer-points-hidden');
    await item(reader).hover();
    check('with the pointer on a reader its four points are', (await shownPoints(canvas)).join() === ['top', 'right', 'bottom', 'left'].map((side) => `${line}:${side}`).join(), (await shownPoints(canvas)).join());
    await shot('board-designer-points-hover');
    await terminal('relay', 2).hover();
    check('a terminal has one on each side of the board', (await shownPoints(canvas)).sort().join() === 'relay:2:left,relay:2:right', (await shownPoints(canvas)).join());
    await node(door).click();
    await leave(page);
    check('a selected item does not show them either', (await shownPoints(canvas)).length === 0);
    check('the lines end exactly at their dots', await largestGap(canvas) < 0.5, String(await largestGap(canvas)));
  });

  await section('a line from side to side', async () => {
    check('without a choice the line goes from the reader up to its door', await ends() === 'top 50 → bottom 50' && await isFaded(), await ends());
    for (const [readerSide, doorSide] of [['right', 'right'], ['bottom', 'left'], ['left', 'top'], ['top', 'bottom']]) {
      await dragTo(page, point(item(reader), readerSide), point(item(door), doorSide));
      check(`from the ${readerSide} of the reader to the ${doorSide} of the door`, await ends() === `${readerSide} 50 → ${doorSide} 50`, await ends());
    }
    await dragTo(page, point(item(door), 'left'), point(item(reader), 'left'));
    check('and from the door to the reader', await ends() === 'left 50 → left 50', await ends());
    check('the connection itself is the same all the time', await lines('reader').count() === 2 && await notes.innerText() === '' && await pickerText(field(d.kinds.door)) === `${door} ${t.buildingDoors.usages[1]}`);
    await page.keyboard.press('Control+z');
    check('one undo puts the line back', await ends() === 'top 50 → bottom 50', await ends());
    await page.keyboard.press('Control+y');
    check('and a redo does it again', await ends() === 'left 50 → left 50', await ends());
  });

  await section('an end that is moved along the edge', async () => {
    await dragTo(page, lineEnd(line, 'door'), within(item(door), 0.25, 0));
    check('the end at the door goes to another place of another side, and the other end stays', await ends() === 'left 50 → top 25', await ends());
    await dragTo(page, lineEnd(line, 'door'), within(item(door), 0.8, 0));
    check('along the same side', await ends() === 'left 50 → top 80', await ends());
    await dragTo(page, lineEnd(line, 'door'), within(item(door), 1.4, 0.7));
    check('a pointer beside the door puts it at the nearest place of the edge', await ends() === 'left 50 → right 70', await ends());
    await dragTo(page, lineEnd(line, 'item'), within(item(reader), 0.3, 1));
    check('the end at the reader is moved in the same way', await ends() === 'bottom 30 → right 70', await ends());
    check('the line follows its ends, and nothing is connected anew', await largestGap(canvas) < 0.5 && await notes.innerText() === '' && await lines('reader').count() === 2);
    await shot('board-designer-points-moved');
    await page.keyboard.press('Control+z');
    check('each move is one undo', await ends() === 'left 50 → right 70', await ends());
    await page.keyboard.press('Control+y');
  });

  await section('it stays there', async () => {
    const before = await placeOf(reader);
    await drag(page, node(reader), -160, 40);
    check('while the reader is dragged', await ends() === 'bottom 30 → right 70', await ends());
    await page.mouse.up();
    const place = await placeOf(reader);
    check('and when it is put down', place !== before && await ends() === 'bottom 30 → right 70', await ends());
    const sent = [];
    page.on('request', (request) => { if (request.method() === 'POST' && /\/(Save|Delete)\//.test(request.url())) sent.push(request.url()); });
    await saveDesign(page);
    check('a save of moved items and lines asks the server for nothing', sent.length === 0 && await isFaded(), sent.join());
    await openDesigner(page, boardId, door);
    check('after a reload the line and the reader are where they were', await ends() === 'bottom 30 → right 70' && await placeOf(reader) === place, await ends());
  });

  await section('a line that is dropped on an item', async () => {
    await dragTo(page, point(item(reader), 'left'), node(door));
    check('starts at the chosen point, and the page finds the side that faces the reader', await ends() === 'left 50 → bottom 50', await ends());
    await drag(page, node(reader), -150, -200);
    await page.mouse.up();
    check('when the reader is moved beside the door only that end changes', await ends() === 'left 50 → left 50', await ends());
    await dragTo(page, point(item(reader), 'top'), node(yard.title), { release: false });
    const preview = canvas.locator('.guardian-wire[data-kind=preview]');
    check('while a line is drawn it is shown, and the door that takes it is marked', await preview.count() === 1 && await item(yard.title).getAttribute('data-target') === 'true' && await canvas.locator('[data-target=true]').count() === 1);
    await shot('board-designer-points-preview');
    const { x, y } = await item(yard.title).boundingBox();
    await page.mouse.move(x + 80, y - 60, { steps: 3 });
    check('beside the door it is not', await preview.count() === 1 && await canvas.locator('[data-target=true]').count() === 0);
    await page.mouse.up();
    check('and let go there nothing happens', await preview.count() === 0 && await ends() === 'left 50 → left 50' && await status.innerText() === '', await ends());
    await dragTo(page, point(item(reader), 'top'), point(item(reader), 'bottom'));
    check('nor when it comes back to its own item', await ends() === 'left 50 → left 50' && await status.innerText() === '', await ends());
    await dragTo(page, lineEnd(line, 'door'), node(yard.title));
    check('the end of a line on another door: the reader goes there with its own end where it was', (await endsOf(session, line, yard.title, reader)).startsWith('left 50 → ') && await lines('reader').count() === 1
      && await notes.getByText(fill(d.looseEquipment, { count: 1 })).isVisible(), await endsOf(session, line, yard.title, reader));
  });
}

async function portsPart(session) {
  const { page, shot, canvas, field, add, choose, node, item, terminal, point, lines, lineEnd, settings, placeOf } = session;
  const newDoor = `${prefix} درب تازه`;
  const ends = (id, door) => endsOf(session, id, door);

  await section('both sides of the board', async () => {
    await openDesigner(page, portBoard.id, gate.title);
    await dragTo(page, terminal('relay', 3), node(gate.title));
    check('a line that starts anywhere on a terminal leaves it on the side of the door', await ends('relay:3', gate.title) === 'right 50 → left 50', await ends('relay:3', gate.title));
    await dragTo(page, lineEnd('relay:3', 'item'), point(terminal('relay', 3), 'left'));
    check('its end can be put on the other side of the board', (await ends('relay:3', gate.title)).startsWith('left 50'), await ends('relay:3', gate.title));
    await dragTo(page, point(terminal('gpio', 1), 'left'), node(gate.title));
    check('and a line can start there', (await ends('gpio:1', gate.title)).startsWith('left 50'), await ends('gpio:1', gate.title));
    for (const title of [gate.readerDeviceTitle, gate.title]) {
      await drag(page, node(title), -640, 0);
      await page.mouse.up();
    }
    await dragTo(page, terminal('wiegand', 2), node(gate.title));
    check('for a door on the left of the board the page chooses the left side by itself', await ends('wiegand:2', gate.title) === 'left 50 → right 25', await ends('wiegand:2', gate.title));
  });

  await section('several ends on one side', async () => {
    const places = await Promise.all(['wiegand:2', 'relay:3', 'gpio:1'].map((id) => endPlace(lineEnd(id, 'door'), item(gate.title))));
    check('they are spread over the side, in the order of the terminals', places.join() === 'right 25,right 50,right 75', places.join());
    const heights = [];
    for (const id of ['wiegand:2', 'relay:3', 'gpio:1']) heights.push((await lineEnd(id, 'door').boundingBox()).y);
    check('and far enough from each other to be taken with the mouse', heights[1] - heights[0] >= 8 && heights[2] - heights[1] >= 8, heights.join());
    await shot('board-designer-points-ports');
  });

  await section('ids from the server', async () => {
    await add(d.doorKinds[1]);
    await field(f.title).fill(newDoor);
    await choose(`${f.readerDevice} *`, newReader.title);
    const readerId = `reader:${newReader.id}`;
    await dragTo(page, point(item(newReader.title), 'right'), within(item(newDoor), 0.7, 1));
    await dragTo(page, lineEnd('gpio:1', 'door'), within(item(newDoor), 0, 0.3));
    check('the end of a line on a new door: its port goes there, and the end at the board stays', await ends('gpio:1', newDoor) === 'left 50 → left 30', await ends('gpio:1', newDoor));
    await dragTo(page, lineEnd('relay:3', 'door'), within(item(gate.title), 0.4, 0));
    const [expected, places] = [
      [await ends('relay:3', gate.title), await ends('gpio:1', newDoor), await endsOf(session, readerId, newDoor, newReader.title)],
      [await placeOf(newDoor), await placeOf(gate.title)],
    ];
    check('the chosen places before the save', expected.join(' | ') === 'left 50 → top 40 | left 50 → left 30 | right 50 → bottom 70', expected.join(' | '));
    await saveDesign(page);
    const door = (await world.boardDoors()).find(({ title }) => title === newDoor);
    const [port] = await api(`/api/core/GuardianControllerIoPort/GetAll/${portBoard.id}`);
    check('saved: the IO port belongs to the door that was added with it', port.doorId === door.id && port.ioNumber === 1, JSON.stringify(port));
    await openDesigner(page, portBoard.id, newDoor);
    const after = [await ends('relay:3', gate.title), await ends('gpio:1', newDoor), await endsOf(session, readerId, newDoor, newReader.title)];
    check('after a reload every line is at its places, also at a door that got its id from the server', after.join(' | ') === expected.join(' | ') && [await placeOf(newDoor), await placeOf(gate.title)].join() === places.join(), after.join(' | '));

    await terminal('relay', 3).click();
    await settings.getByRole('button', { name: d.freeTerminal }).click();
    check('a terminal that is freed has no line', await lines('relay').count() === 0);
    await page.keyboard.press('Control+z');
    check('and the undo brings it back with its places', await ends('relay:3', gate.title) === 'left 50 → top 40', await ends('relay:3', gate.title));
    await choose(d.kinds.door, newDoor);
    check('with another door in the settings the page chooses both ends', await lines('relay').count() === 1 && await ends('relay:3', newDoor) !== 'left 50 → top 40', await ends('relay:3', newDoor));
    check('all lines still end at their dots', await largestGap(canvas) < 0.5);
  });
}

async function otherPart(session) {
  const { browser, context, page, shot, canvas, item, point } = session;
  const line = readerLine(front);
  const ends = () => endsOf(session, line, front.title, front.readerDeviceTitle);
  const keep = (value) => page.evaluate(([id, text]) => localStorage.setItem(`guardian:board-layout:${id}`, text), [mixed.id, value]);

  await section('what this browser has kept', async () => {
    await openDesigner(page, mixed.id, front.title);
    const places = async () => Promise.all([front, back].flatMap((door) => [door.title, door.readerDeviceTitle]).map(session.placeOf));
    const own = (await places()).join();
    // An older version of the page has kept the places of its items, without a name for them.
    await keep(JSON.stringify({ board: { x: 34, y: 82 }, [back.id]: { x: 420, y: 330 } }));
    await openDesigner(page, mixed.id, front.title);
    check('the places of an older version are not used', (await places()).join() === own && await ends() === 'top 50 → bottom 50', (await places()).join());
    await keep('{ not json');
    await openDesigner(page, mixed.id, front.title);
    check('and neither is a text that cannot be read', (await places()).join() === own);
  });

  await section('another size of the canvas', async () => {
    for (const [button, times] of [[d.zoomIn, 2], [d.zoomOut, 4]]) {
      for (let count = 0; count < times; count += 1) await page.getByRole('button', { name: button, exact: true }).click();
      const [from, to] = button === d.zoomIn ? ['right', 'right'] : ['left', 'top'];
      await dragTo(page, point(item(front.readerDeviceTitle), from), point(item(front.title), to));
      check(`${button}: a line is drawn to the same places`, await ends() === `${from} 50 → ${to} 50` && await largestGap(canvas) < 0.5, await ends());
      await shot(`board-designer-points-${button === d.zoomIn ? 'large' : 'small'}`);
    }
  });

  await section('a touch screen', async () => {
    const tablet = await browser.newContext({ ignoreHTTPSErrors: true, locale: 'fa-IR', viewport: { width: 900, height: 900 }, isMobile: true, hasTouch: true, storageState: await context.storageState() });
    const touched = await tablet.newPage();
    const parts = designerParts(touched);
    await openDesigner(touched, mixed.id, back.title);
    await parts.node(back.title).tap();
    const points = await shownPoints(parts.canvas);
    check('there only the selected item shows its points', points.join() === ['top', 'right', 'bottom', 'left'].map((side) => `${back.id}:${side}`).join(), points.join());

    const client = await tablet.newCDPSession(touched);
    const middle = async (locator) => { const box = await locator.boundingBox(); return { x: box.x + box.width / 2, y: box.y + box.height / 2 }; };
    const [start, end] = [await middle(parts.point(parts.item(back.title), 'right')), await middle(parts.point(parts.item(back.readerDeviceTitle), 'right'))];
    await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
    for (const part of [0.3, 0.7, 1]) {
      await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: start.x + (end.x - start.x) * part, y: start.y + (end.y - start.y) * part }] });
    }
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    const drawn = await endsOf(parts, readerLine(back), back.title, back.readerDeviceTitle);
    check('and a line is drawn with a finger', drawn === 'right 50 → right 50', drawn);
    await touched.screenshot({ path: join(OUT_DIR, 'board-designer-points-touch.png') });
    await tablet.close();
  });
}

const languagePart = (language, locale, colorScheme, width) => designerPart(results, `${language} ${colorScheme} ${width}`, async (session) => {
  const { page, shot, canvas, item, point } = session;
  const texts = locales[language].boardDesigner;
  await openDesigner(page, mixed.id, front.title);
  if (width < 640) await page.locator('button[aria-controls=dashboard-side-menu][aria-expanded=true]').click(); // the menu takes half of a phone
  await dragTo(page, point(item(front.readerDeviceTitle), 'left'), point(item(front.title), 'left'));
  const ends = await endsOf(session, readerLine(front), front.title, front.readerDeviceTitle);
  check(`${language} ${width}: left is left, and the page says how lines are drawn`, ends === 'left 50 → left 50' && await page.getByText(texts.connectHint).isVisible() && await fitsSideways(page.locator('html'))
    && await largestGap(canvas) < 0.5, ends);
  await shot(`board-designer-points-${language}-${colorScheme}-${width}`);
}, { language, locale, colorScheme, width });

try {
  await Promise.all([designerPart(results, 'sides', sidesPart), designerPart(results, 'ports', portsPart), designerPart(results, 'other', otherPart)]);
  await Promise.all([languagePart('en', 'en-US', 'dark', 1440), languagePart('ar', 'ar-SA', 'light', 390), languagePart('fa', 'fa-IR', 'dark', 1440)]);
} finally {
  await world.cleanup();
}
finish();
