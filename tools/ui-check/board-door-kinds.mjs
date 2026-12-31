// Live check of the rule «one kind of doors per board»: the active doors of a board are either all elevator doors, or doors for people and parking
// doors. What the server refuses (a new door, another usage, another board, a door that is turned on again) and what it takes (a board whose
// other doors are turned off), the usages that the door form offers with the reason of the others, and the box of the board designer, which
// disables the elements that the board does not take. A board that has both kinds from before the rule cannot be made any more, so the answer of
// the server is changed for it: its doors can still be edited, and it takes no new one.
// Test data: access-world.mjs (made and deleted through the API). The parts run at the same time, each on boards of its own.
// Needs GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD (admin), GUARDIAN_API_URL and GUARDIAN_UI_URL.
// node tools/ui-check/board-door-kinds.mjs
import { BASE_URL, browserPart } from './session.mjs';
import { createResults, createWorld, fill, fitsSideways, formReady, locales, sameIds } from './access-world.mjs';
import { confirmSave, designerPart, openDesigner, saveDesign } from './board-designer-helpers.mjs';
import { chooseRecords } from './equipment-picker-helpers.mjs';
import { chooseOption, isValid, optionValues, selectedValue, validationMessage, waitForOptions } from './searchable-select.mjs';

const [PEOPLE, ELEVATOR, PARKING] = [1, 2, 3];
/** The licence flag of the elevators (types/applicationInfo). */
const ELEVATOR_MODULE = 16;
/** BuildingDoorStatusElevatorDoorNeedsSeparateBoard */
const NEEDS_SEPARATE_BOARD = 36276;

const results = createResults();
const { check, section, finish } = results;
const world = await createWorld('Kinds');
const { api, prefix } = world;
const DOOR_URL = '/api/core/BuildingDoor';
const t = locales.fa;
const d = t.buildingDoors;
const b = t.boardDesigner;
const f = d.fields;

const elevator = await world.addElevator('آسانسور', [1]);
const parking = await world.addParking('پارکینگ');
const lift = { doorUsage: ELEVATOR, elevatorId: elevator.id };
const car = { doorUsage: PARKING, parkingId: parking.id };
const addDoor = (board, number, title, extra) => world.addDoor(number, title, { deviceId: board.id, ...extra });

// Each part changes only boards of its own.
const [walk, cabins, single, apart] = [await world.addBoard('برد اشخاص'), await world.addBoard('برد کابین'), await world.addBoard('برد تک درب'), await world.addBoard('برد جابجایی')];
const entry = await addDoor(walk, 1, 'درب ورودی');
const cabin = await addDoor(cabins, 1, 'درب کابین', lift);
const only = await addDoor(single, 1, 'درب تنها');
const other = await addDoor(apart, 1, 'درب جابجایی');

const [passage, lifts, bare, older] = [await world.addBoard('برد ورودی'), await world.addBoard('برد آسانسورها'), await world.addBoard('برد خالی'), await world.addBoard('برد قدیمی')];
const [front, back] = [await addDoor(passage, 1, 'درب جلو'), await addDoor(passage, 2, 'درب پشت')];
const shaft = await addDoor(lifts, 1, 'درب آسانسور یک', lift);
const [oldFront, oldBack] = [await addDoor(older, 1, 'درب قدیمی یک'), await addDoor(older, 2, 'درب قدیمی دو')];

const canvasBoard = await world.addBoard('برد طراحی');
const [left, right] = [await addDoor(canvasBoard, 1, 'درب چپ'), await addDoor(canvasBoard, 2, 'درب راست')];
const [cabinReader, plainReader] = [await world.addReader('ریدر کابین تازه'), await world.addReader('ریدر آزاد')];

const doorOf = (id) => api(`${DOOR_URL}/GetById/${id}`);
const doorsOf = async (board) => (await world.boardDoors()).filter(({ deviceId }) => sameIds([deviceId], [board.id])).sort((one, two) => one.doorNumber - two.doorNumber);
const isRule = (error) => error.message.includes(String(NEEDS_SEPARATE_BOARD));
/** Whether the server refuses it because of this rule. */
const isRefused = async (work) => {
  try {
    await work();
    return false;
  } catch (error) {
    if (!isRule(error)) throw error;
    return true;
  }
};
/** Saves a door with some of its fields changed. */
const change = async (door, fields) => api(`${DOOR_URL}/Save/1`, { ...await doorOf(door.id), ...fields });

async function serverPart() {
  check('a board with a door for people takes no elevator door', await isRefused(() => addDoor(walk, 2, 'درب رد شده', lift)));
  const gate = await addDoor(walk, 2, 'درب خودرو', car);
  check('but a parking door', gate.doorUsage === PARKING);
  check('and a board with a parking door and a door for people still takes no elevator door', await isRefused(() => addDoor(walk, 3, 'درب رد شده', lift)));

  check('an elevator board takes no door for people', await isRefused(() => addDoor(cabins, 2, 'درب رد شده')));
  check('and no parking door', await isRefused(() => addDoor(cabins, 2, 'درب رد شده', car)));
  check('but another elevator door', (await addDoor(cabins, 2, 'درب کابین دو', lift)).doorUsage === ELEVATOR);

  check('a door does not become an elevator door beside other doors', await isRefused(() => change(entry, lift)) && (await doorOf(entry.id)).doorUsage === PEOPLE);
  check('and an elevator door does not become a door for people beside another one', await isRefused(() => change(cabin, { doorUsage: PEOPLE, elevatorId: null })));
  await change(only, lift);
  const changed = await doorOf(only.id);
  await change(only, { doorUsage: PEOPLE, elevatorId: null });
  check('the only door of a board can have any usage', changed.doorUsage === ELEVATOR && (await doorOf(only.id)).doorUsage === PEOPLE);

  check('a door does not move to a board of the other kind', await isRefused(() => change(other, { deviceId: cabins.id, doorNumber: 3 })) && sameIds([(await doorOf(other.id)).deviceId], [apart.id]));
  await change(other, { deviceId: walk.id, doorNumber: 3 });
  check('but to one of its own kind', sameIds([(await doorOf(other.id)).deviceId], [walk.id]));

  const spare = await addDoor(walk, 4, 'درب خاموش', { ...lift, isActive: false });
  check('an inactive elevator door may be on the board of the others', spare.doorUsage === ELEVATOR && !spare.isActive);
  check('it is not turned on there', await isRefused(() => change(spare, { isActive: true })) && !(await doorOf(spare.id)).isActive);
  await change(entry, { title: `${prefix} درب ورودی تازه` });
  check('it does not hold the other doors back', (await doorOf(entry.id)).title === `${prefix} درب ورودی تازه`);
  for (const door of [entry, gate, other]) await change(door, { isActive: false });
  await change(spare, { isActive: true });
  check('once the other doors are turned off it is', (await doorOf(spare.id)).isActive);
  check('and then none of them is turned on again', await isRefused(() => change(entry, { isActive: true })) && await isRefused(() => change(gate, { isActive: true })));
}

const doorRow = (page, title) => page.locator('tbody tr', { has: page.locator('td', { hasText: new RegExp(`^${title}$`) }) });
async function openBoard(page, board, doorTitle) {
  await page.goto(`${BASE_URL}/devices/${board.id}`, { waitUntil: 'commit' });
  await doorRow(page, doorTitle).waitFor();
}
async function openAdd(page) {
  await page.getByRole('button', { name: d.addButton }).click();
  const dialog = page.getByRole('dialog', { name: d.addTitle });
  await formReady(dialog);
  return dialog;
}
async function openDoor(page, title) {
  await doorRow(page, title).getByRole('button', { name: d.editTitle }).click();
  const dialog = page.getByRole('dialog', { name: `${d.editTitle} - ${title}` });
  await formReady(dialog);
  return dialog;
}
const closeForm = async (page, dialog) => {
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'detached' });
};
const usagesOf = async (dialog) => (await dialog.locator('#doorUsage').getAttribute('data-option-count') === '0' ? '' : (await optionValues(dialog, '#doorUsage')).join());
/** The reasons that are shown in a form or in the box of the designer. */
const reasonsIn = async (scope, texts = d.boardKinds) => (await Promise.all(Object.entries(texts).map(async ([kind, text]) => (await scope.getByText(text, { exact: true }).count() ? kind : null)))).filter(Boolean).join();
/** Runs a step that reads the doors of a board and waits for the answer. */
async function readsDoors(page, step) {
  const read = page.waitForResponse((response) => response.url().includes(`${DOOR_URL}/SearchFullInfo`));
  const result = await step();
  await read;
  await page.waitForTimeout(200);
  return result;
}
/** Changes the doors that the server gives to the page. */
const answerDoors = (page, edit) => page.route(`**${DOOR_URL}/SearchFullInfo`, async (route) => {
  const response = await route.fetch();
  await route.fulfill({ response, json: (await response.json()).map(edit) });
});

async function formPart({ page, shot }) {
  await openBoard(page, passage, front.title);
  let dialog = await readsDoors(page, () => openAdd(page));
  check('form, a board with doors for people: the elevator is not in the list, and the form says why', await usagesOf(dialog) === '1,3' && await reasonsIn(dialog) === 'passage'
    && await selectedValue(dialog, '#doorUsage') === '1', `${await usagesOf(dialog)} / ${await reasonsIn(dialog)}`);
  await shot('board-kinds-form-passage');
  await closeForm(page, dialog);
  dialog = await readsDoors(page, () => openDoor(page, front.title));
  check('a saved door beside another one: the same list', await usagesOf(dialog) === '1,3' && await reasonsIn(dialog) === 'passage');
  await closeForm(page, dialog);
  await change(back, { isActive: false });
  dialog = await readsDoors(page, () => openDoor(page, front.title));
  check('while the other door is turned off every usage can be chosen, without a word', await usagesOf(dialog) === '1,2,3' && await reasonsIn(dialog) === '');
  await closeForm(page, dialog);

  await openBoard(page, lifts, shaft.title);
  dialog = await readsDoors(page, () => openAdd(page));
  check('an elevator board: a new door is an elevator door by itself, without a direction', await usagesOf(dialog) === '2' && await reasonsIn(dialog) === 'elevator'
    && await selectedValue(dialog, '#doorUsage') === '2' && await selectedValue(dialog, '#doorIoType') === '0' && await dialog.locator('#doorElevator').isVisible(), await usagesOf(dialog));
  await shot('board-kinds-form-elevator');
  await dialog.locator('#doorTitle').fill(`${prefix} درب آسانسور دو`);
  await chooseRecords(dialog.locator('#doorReader'), t, f.readerDevice, plainReader.title);
  await chooseRecords(dialog.locator('#doorElevator'), t, f.elevator, elevator.title);
  await dialog.locator('button[type=submit]').click();
  await dialog.waitFor({ state: 'detached' });
  check('and it is saved', (await doorsOf(lifts)).map(({ doorUsage }) => doorUsage).join() === '2,2');

  await page.goto(`${BASE_URL}/doors`, { waitUntil: 'commit' });
  dialog = await openAdd(page);
  check('before a board is chosen every usage can be', await usagesOf(dialog) === '1,2,3' && await reasonsIn(dialog) === '');
  await waitForOptions(dialog, '#doorBoard', 2);
  const chooseBoard = (board) => readsDoors(page, () => chooseOption(dialog, '#doorBoard', { value: board.id }));
  await chooseBoard(lifts);
  check('the page of the doors: an elevator board changes the usage of the new door', await selectedValue(dialog, '#doorUsage') === '2' && await usagesOf(dialog) === '2');
  await chooseBoard(bare);
  check('an empty board takes every usage and leaves the chosen one', await selectedValue(dialog, '#doorUsage') === '2' && await usagesOf(dialog) === '1,2,3' && await reasonsIn(dialog) === '');
  await chooseOption(dialog, '#doorUsage', { value: '3' });
  await chooseBoard(older);
  check('a parking door keeps its usage on a board with doors for people', await selectedValue(dialog, '#doorUsage') === '3' && await usagesOf(dialog) === '1,3');
  await chooseBoard(lifts);
  await chooseBoard(older);
  check('and an elevator door becomes a door for people there, with a direction', await selectedValue(dialog, '#doorUsage') === '1' && await selectedValue(dialog, '#doorIoType') === '1');

  // The doors of the board could not be read: every usage is offered, and the server says what does not fit.
  await page.route(`**${DOOR_URL}/SearchFullInfo`, (route) => route.abort());
  await chooseOption(dialog, '#doorBoard', { value: bare.id });
  await chooseOption(dialog, '#doorBoard', { value: older.id });
  await page.waitForTimeout(300);
  check('while the doors of the board cannot be read nothing is left out', await usagesOf(dialog) === '1,2,3' && await reasonsIn(dialog) === '');
  await page.unroute(`**${DOOR_URL}/SearchFullInfo`);
  await dialog.locator('#doorNumber').fill('3');
  await dialog.locator('#doorTitle').fill(`${prefix} درب رد شده`);
  await chooseOption(dialog, '#doorUsage', { value: '2' });
  await chooseRecords(dialog.locator('#doorReader'), t, f.readerDevice, cabinReader.title);
  await chooseRecords(dialog.locator('#doorElevator'), t, f.elevator, elevator.title);
  await dialog.locator('button[type=submit]').click();
  await dialog.getByText(d.errors['elevator-needs-separate-board'], { exact: true }).waitFor();
  check('and the refusal of the server is told in words', (await doorsOf(older)).length === 2);
  await shot('board-kinds-form-refused');
  await closeForm(page, dialog);
}

async function olderBoardPart({ page, shot }) {
  // One of its doors is shown as an elevator door, like on a board from before the rule.
  await answerDoors(page, (door) => (sameIds([door.id], [oldBack.id]) ? { ...door, doorUsage: ELEVATOR, elevatorId: elevator.id, elevatorTitle: elevator.title } : door));
  await openBoard(page, older, oldFront.title);
  let dialog = await readsDoors(page, () => openAdd(page));
  check('an older board with both kinds: no usage for a new door, and the form says why', await usagesOf(dialog) === '' && await reasonsIn(dialog) === 'mixed', `${await usagesOf(dialog)} / ${await reasonsIn(dialog)}`);
  let isSent = false;
  page.on('request', (request) => { isSent ||= request.url().includes(`${DOOR_URL}/Save/0`); });
  await dialog.locator('#doorTitle').fill(`${prefix} درب رد شده`);
  await dialog.locator('button[type=submit]').click();
  await page.waitForTimeout(300);
  check('it is not sent', !isSent && !await isValid(dialog, '#doorUsage') && await validationMessage(dialog, '#doorUsage') === d.boardKinds.mixed, await validationMessage(dialog, '#doorUsage'));
  await dialog.locator('#doorUsage').click();
  check('the empty list of the usages gives the same reason', await page.locator('p[role=status]').getByText(d.boardKinds.mixed, { exact: true }).isVisible());
  await shot('board-kinds-form-mixed');
  await page.keyboard.press('Escape');
  await closeForm(page, dialog);

  dialog = await readsDoors(page, () => openDoor(page, oldFront.title));
  check('a saved door keeps its usage or becomes one of the others, and the form says that the board has both', await usagesOf(dialog) === '1,2' && await reasonsIn(dialog) === 'mixed',
    `${await usagesOf(dialog)} / ${await reasonsIn(dialog)}`);
  await dialog.locator('#doorHeldTimeout').fill('45');
  await dialog.locator('button[type=submit]').click();
  await dialog.waitFor({ state: 'detached' });
  check('and are edited and saved as before', (await doorOf(oldFront.id)).doorHeldTimeoutInSecond === 45);
}

async function designerRulePart({ page, shot, settings, palette, element, add, node, field, status, choose }) {
  const enabled = async () => (await palette.locator('button:enabled').allInnerTexts()).map((text) => text.trim());
  const is = async (names) => JSON.stringify(await enabled()) === JSON.stringify(names);
  const [walkDoor, liftDoor, carDoor] = [b.doorKinds[PEOPLE], b.doorKinds[ELEVATOR], b.doorKinds[PARKING]];
  const { reader, camera } = b.kinds;

  await section('designer: a board without doors', async () => {
    await page.goto(`${BASE_URL}/devices/board-designer/${bare.id}`, { waitUntil: 'commit' });
    await element(b.kinds.board).click();
    check('designer: a board without doors takes everything', await is([walkDoor, liftDoor, carDoor, reader, camera]) && await reasonsIn(palette) === '', (await enabled()).join(' | '));
    await add(liftDoor);
    check('after an elevator door only elevator doors and readers', await is([liftDoor, reader]) && await reasonsIn(palette) === 'elevator', (await enabled()).join(' | '));
    check('an element that the board does not take cannot be dragged either', await element(walkDoor).getAttribute('draggable') === 'false' && await element(camera).getAttribute('draggable') === 'false');
    await shot('board-kinds-box-elevator');
    await page.keyboard.press('Control+z');
    check('Ctrl+Z takes the door off, and everything can be added again', await is([walkDoor, liftDoor, carDoor, reader, camera]) && await reasonsIn(palette) === '');
    await add(walkDoor);
    await add(carDoor);
    check('a door for people and a parking door are together, and the elevator door waits', await is([walkDoor, carDoor, reader, camera]) && await reasonsIn(palette) === 'passage', (await enabled()).join(' | '));
    await shot('board-kinds-box-passage');
  });

  await section('designer: doors that are turned off make room', async () => {
    page.once('dialog', (dialog) => dialog.accept());
    await openDesigner(page, canvasBoard.id, left.title);
    check('designer: a board with doors for people', await is([walkDoor, carDoor, reader, camera]));
    const title = `${prefix} درب آسانسور تازه`;
    for (const door of [left, right]) {
      await node(door.title).click();
      await settings.getByLabel(f.isActive).uncheck();
    }
    check('turned off they do not count, also before the save', await is([walkDoor, liftDoor, carDoor, reader, camera]) && await reasonsIn(palette) === '');
    await add(liftDoor);
    await field(f.title).fill(title);
    await choose(`${f.readerDevice} *`, cabinReader.title);
    await choose(`${f.elevator} *`, elevator.title);
    const order = [];
    page.on('request', (request) => { if (request.url().includes(`${DOOR_URL}/Save/`)) order.push(request.postDataJSON().isActive); });
    await saveDesign(page);
    check('one save turns the old doors off first and then adds the elevator door', order.join() === 'false,false,true'
      && (await doorsOf(canvasBoard)).map(({ doorUsage, isActive }) => `${doorUsage}${isActive ? '+' : '-'}`).join() === '1-,1-,2+', order.join());

    await node(left.title).click();
    await settings.getByLabel(f.isActive).check();
    check('a door that is turned on again makes it a board with both kinds: it takes no other door', await is([reader, camera]) && await reasonsIn(palette) === 'mixed', (await enabled()).join(' | '));
    await shot('board-kinds-box-mixed');
    await page.getByRole('button', { name: d.save, exact: true }).click();
    await status.getByText(fill(b.failedItem, { title: left.title, detail: d.errors['elevator-needs-separate-board'] })).waitFor();
    check('and the save names the door that the board does not take', !(await doorOf(left.id)).isActive);
    await shot('board-kinds-designer-refused');
    await node(title).click();
    await page.keyboard.press('Delete');
    await confirmSave(page);
    check('without the elevator door it is saved', (await doorOf(left.id)).isActive && (await doorsOf(canvasBoard)).length === 2);
  });

  await section('designer: a licence without elevators', async () => {
    await page.route('**/api/core/GeneralInfo/GetApplicationInfo', async (route) => {
      const response = await route.fetch();
      const info = await response.json();
      await route.fulfill({ response, json: { ...info, modules: info.modules & ~ELEVATOR_MODULE } });
    });
    await openDesigner(page, canvasBoard.id, left.title);
    check('designer: a licence without elevators says nothing about them', await is([walkDoor, carDoor, reader, camera]) && await reasonsIn(palette) === '' && await element(liftDoor).count() === 0);
  });
}

const languagePart = (language, locale, colorScheme, width) => designerPart(results, `${language} ${width}`, async ({ page, shot, palette }) => {
  await openDesigner(page, lifts.id, shaft.title);
  if (width < 640) await page.locator('button[aria-controls=dashboard-side-menu][aria-expanded=true]').click(); // the menu takes half of a phone
  check(`${language} ${width}: the reason stands in the box and fits`, await reasonsIn(palette, locales[language].buildingDoors.boardKinds) === 'elevator' && await fitsSideways(palette)
    && await fitsSideways(page.locator('html')) && await palette.evaluate(({ scrollHeight, clientHeight }) => scrollHeight <= clientHeight + 1));
  await shot(`board-kinds-box-${language}-${colorScheme}-${width}`);
}, { language, locale, colorScheme, width });

try {
  await Promise.all([
    section('the server', serverPart), browserPart(results, 'the door form', formPart), designerPart(results, 'the designer', designerRulePart),
  ]);
  await Promise.all([
    // After the door form, which counts the doors of the same board.
    browserPart(results, 'an older board', olderBoardPart), languagePart('en', 'en-US', 'dark', 1366), languagePart('ar', 'ar-SA', 'light', 390),
  ]);
} finally {
  await world.cleanup();
}
finish();
