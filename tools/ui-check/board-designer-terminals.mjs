// Live check of the terminals of the board in the board designer (/devices/board-designer): a Wiegand port, a relay and an IO port are not elements
// of the box. A line is drawn from their terminal on the board to a door, and a click on the terminal opens its settings. The icon and the title
// follow the type; a relay may have a time of its own; an IO port with a door is its contact or its exit button, and one without a door is a
// detector (an arrow into the board) or the auxiliary output (an arrow out of it). What a door cannot take says why. A terminal that is freed is
// deleted with the save, and a door takes its ports with it. Everything that is saved is read back through the API, and the server itself refuses the
// ports that the page never sends.
// Where the lines end: board-designer-points.mjs. Test data: access-world.mjs (made and deleted through the API).
// Needs GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD (admin), GUARDIAN_API_URL and GUARDIAN_UI_URL.
// node tools/ui-check/board-designer-terminals.mjs
import { createResults, createWorld, fill, fitsSideways, locales, sameIds } from './access-world.mjs';
import { channelName, confirmSave, designerPart, dragTo, endPlace, openDesigner, saveDesign, saveRefused } from './board-designer-helpers.mjs';
import { clearButton, openPicker, pickerText, findRecord, refusal, selectableOnly } from './equipment-picker-helpers.mjs';
import { chooseOption, optionValues, selectedLabel, selectedValue } from './searchable-select.mjs';

const results = createResults();
const { check, section, finish } = results;
const world = await createWorld('Terminals');
const { api, prefix } = world;
const t = locales.fa;
const d = t.boardDesigner;
const [relayTexts, ioTexts, wiegandTexts] = [t.relays, t.ioPorts, t.wiegands];

const board = async (title) => {
  const { id } = await world.addBoard(title);
  const [right, left] = [await world.addDoor(1, `${title} راست`, { deviceId: id }), await world.addDoor(2, `${title} چپ`, { deviceId: id })];
  const rows = (kind) => api(`/api/core/GuardianController${kind}/GetAll/${id}`);
  return { id, right, left, relays: () => rows('Relay'), wiegands: () => rows('Wiegand'), gpios: () => rows('IoPort') };
};
const [locks, inputs, moves, texts] = [await board('قفل'), await board('ورودی'), await board('جابه جا'), await board('زبان')];
const byNumber = (rows, name) => Object.fromEntries(rows.map((row) => [row[name], row]));

/** The drawn icon of a terminal, to tell one from another. */
const iconOf = (terminal) => terminal.locator('svg').first().evaluate((svg) => svg.innerHTML);
const isUsed = async (terminal) => await terminal.getAttribute('data-used') === 'true';
const isSelected = async (terminal) => await terminal.getAttribute('data-selected') === 'true';
const nameOf = async (terminal) => (await terminal.innerText()).replace(/\s+/gu, ' ').trim();
async function lockPart({ page, shot, settings, canvas, palette, field, inSettings, node, terminal, lines, status, notes, choose }) {
  const [door, other] = [locks.right.title, locks.left.title];

  await section('the terminals of the board', async () => {
    await openDesigner(page, locks.id, door);
    const names = await Promise.all((await canvas.locator('.guardian-terminal').all()).map(nameOf));
    const expected = ['wiegand', 'relay', 'gpio'].flatMap((kind) => [1, 2, 3, 4].map((number) => channelName(kind, number)));
    check('four of each kind, all free and only with their names', JSON.stringify(names) === JSON.stringify(expected) && await canvas.locator('.guardian-terminal[data-used=true]').count() === 0, names.join(' | '));
    const box = (await palette.getByRole('button').allInnerTexts()).map((text) => text.trim());
    check('and none of them is in the box', JSON.stringify(box) === JSON.stringify([d.kinds.board, ...Object.values(d.doorKinds), d.kinds.reader, d.kinds.camera]), box.join(' | '));
    await terminal('wiegand', 1).click();
    check('a click on a free one says how it is connected', await isSelected(terminal('wiegand', 1)) && (await settings.locator('h5').innerText()).trim() === channelName('wiegand', 1)
      && await settings.getByText(d.terminalHints.wiegand, { exact: true }).isVisible() && await field(wiegandTexts.fields.title).count() === 0);
    await shot('board-designer-terminals-free');
  });

  await section('a Wiegand port', async () => {
    await dragTo(page, terminal('wiegand', 1), node(door));
    check('a line from the board to the door connects it and opens its settings', await isUsed(terminal('wiegand', 1)) && await isSelected(terminal('wiegand', 1)) && await lines('wiegand').count() === 1
      && await pickerText(field(d.kinds.door)) === `${door} ${t.buildingDoors.usages[1]}` && await status.innerText() === '', await pickerText(field(d.kinds.door)));
    check('it has a title, and the terminal says what it sends', await field(wiegandTexts.fields.title).inputValue() === d.kinds.wiegand
      && await nameOf(terminal('wiegand', 1)) === `${channelName('wiegand', 1)} ${wiegandTexts.dataTypes[1]}`, await nameOf(terminal('wiegand', 1)));
    await chooseOption(settings, field(wiegandTexts.fields.wiegandDataType), { value: '2' });
    await field(wiegandTexts.fields.title).fill(`${prefix} ویگند`);
    await dragTo(page, terminal('wiegand', 2), node(door));
    await status.getByText(fill(d.doorFull.wiegand, { door }), { exact: true }).waitFor();
    check('the door does not take a second one', !await isUsed(terminal('wiegand', 2)) && await lines('wiegand').count() === 1);
  });

  await section('relays', async () => {
    const free = await iconOf(terminal('relay', 1));
    const title = field(relayTexts.fields.title);
    await dragTo(page, terminal('relay', 1), node(door));
    check('the first relay of a door is its lock', await selectedValue(settings, inSettings(relayTexts.fields.relayType)) === '1' && await title.inputValue() === relayTexts.relayTypes[1]);
    const icons = [free, await iconOf(terminal('relay', 1))];
    for (const type of ['2', '3']) {
      await chooseOption(settings, field(relayTexts.fields.relayType), { value: type });
      check(`${relayTexts.relayTypes[type]}: the terminal and the title follow the type`, await title.inputValue() === relayTexts.relayTypes[type]
        && await nameOf(terminal('relay', 1)) === `${channelName('relay', 1)} ${relayTexts.relayTypes[type]}`, await nameOf(terminal('relay', 1)));
      icons.push(await iconOf(terminal('relay', 1)));
    }
    check('and every type has an icon of its own on the board', new Set(icons).size === 4);
    await title.fill(`${prefix} قفل`);
    await chooseOption(settings, field(relayTexts.fields.relayType), { value: '1' });
    check('a typed title stays', await title.inputValue() === `${prefix} قفل`);

    await dragTo(page, terminal('relay', 2), node(door));
    await dragTo(page, node(door).locator('xpath=..').locator('.guardian-point[data-side=top]'), terminal('relay', 3));
    check('two more relays of the same door, also with a line from the door to the board', await lines('relay').count() === 3
      && await selectedLabel(settings, inSettings(relayTexts.fields.relayType)) === relayTexts.relayTypes[3]
      && (await nameOf(terminal('relay', 2))).endsWith(relayTexts.relayTypes[2]), await nameOf(terminal('relay', 2)));
    await shot('board-designer-terminals-relays');
    await dragTo(page, terminal('relay', 4), node(door));
    await status.getByText(fill(d.doorFull.relay, { door }), { exact: true }).waitFor();
    check('with one of every type the door is full', !await isUsed(terminal('relay', 4)) && await lines('relay').count() === 3);
    const doors = await openPicker(field(d.kinds.door), d.kinds.door);
    await selectableOnly(doors, t).uncheck();
    await (await findRecord(doors, t, door)).locator('td').nth(2).click();
    check('the door picker of the free relay says the same', await refusal(doors).innerText() === fill(d.doorFull.relay, { door }), await refusal(doors).innerText());
    await (await findRecord(doors, t, other)).locator('td').nth(2).dblclick();
    await doors.waitFor({ state: 'detached' });
    check('and connects it to the other door', await isUsed(terminal('relay', 4)) && await lines('relay').count() === 4 && await pickerText(field(d.kinds.door)) === `${other} ${t.buildingDoors.usages[1]}`);
  });

  await section('the time of a relay', async () => {
    await terminal('relay', 1).click();
    const [time, asDoor] = [field(relayTexts.fields.activationDuration), (seconds) => fill(relayTexts.sameAsDoorTime, { seconds })];
    check('empty it is the time of the door', await time.inputValue() === '' && await time.getAttribute('placeholder') === asDoor(5), await time.getAttribute('placeholder'));
    await node(door).click();
    await field(t.buildingDoors.fields.doorUnlockDuration).fill('8');
    await terminal('relay', 1).click();
    check('and it follows the door', await time.getAttribute('placeholder') === asDoor(8), await time.getAttribute('placeholder'));
    await time.fill('0');
    check('zero is not a time', await settings.getByText(d.invalidActivationDuration, { exact: true }).isVisible() && await time.getAttribute('aria-invalid') === 'true');
    await terminal('wiegand', 3).click();
    await saveRefused(page, d.invalidActivationDuration);
    check('the page opens the relay that is not saved', await isSelected(terminal('relay', 1)) && (await locks.relays()).length === 0);
    await time.fill('12');
    await terminal('relay', 2).click();
    await field(relayTexts.fields.description).fill('آژیر حیاط');
    await chooseOption(settings, field(relayTexts.fields.contactType), { value: '2' });
    await field(relayTexts.fields.isActive).uncheck();
    check('an inactive one is dimmed on the board', await terminal('relay', 2).getAttribute('data-active') === 'false');
  });

  await section('two relays of one type', async () => {
    await chooseOption(settings, field(relayTexts.fields.relayType), { value: '1' });
    await saveRefused(page, d.duplicateRole);
    check('a door has one of each type', await isSelected(terminal('relay', 2)) && (await locks.relays()).length === 0);
    await chooseOption(settings, field(relayTexts.fields.relayType), { value: '2' });
  });

  await section('what is saved', async () => {
    await saveDesign(page);
    const [relays, [wiegand, ...rest]] = [byNumber(await locks.relays(), 'relayNumber'), await locks.wiegands()];
    check('the Wiegand port', rest.length === 0 && wiegand.wiegandNumber === 1 && wiegand.wiegandDataType === 2 && wiegand.title === `${prefix} ویگند` && sameIds([wiegand.doorId], [locks.right.id]), JSON.stringify(wiegand));
    check('the lock with a time of its own', relays[1].relayType === 1 && relays[1].activationDuration === 12 && relays[1].title === `${prefix} قفل` && sameIds([relays[1].doorId], [locks.right.id]), JSON.stringify(relays[1]));
    check('the alarm without one, inactive, with its contact and description', relays[2].relayType === 2 && relays[2].activationDuration === null && relays[2].isActive === false
      && relays[2].contactType === 2 && relays[2].description === 'آژیر حیاط', JSON.stringify(relays[2]));
    check('and the lock of the other door', relays[4].relayType === 1 && sameIds([relays[4].doorId, relays[3].doorId], [locks.left.id, locks.right.id]), JSON.stringify(relays[4]));
    check('the door has its new time', (await api(`/api/core/BuildingDoor/GetById/${locks.right.id}`)).doorUnlockDuration === 8);
    await openDesigner(page, locks.id, door);
    check('after a reload everything is on the board again', await lines('relay').count() === 4 && await lines('wiegand').count() === 1 && await notes.innerText() === ''
      && await nameOf(terminal('relay', 2)) === `${channelName('relay', 2)} ${relayTexts.relayTypes[2]}`);
    await terminal('relay', 1).click();
    check('with its settings', await field(relayTexts.fields.activationDuration).inputValue() === '12' && await field(relayTexts.fields.title).inputValue() === `${prefix} قفل`);
    await shot('board-designer-terminals-saved');
  });

  await section('types that change places', async () => {
    const before = byNumber(await locks.relays(), 'relayNumber');
    for (const [number, type] of [[1, '2'], [2, '1']]) {
      await terminal('relay', number).click();
      await chooseOption(settings, field(relayTexts.fields.relayType), { value: type });
    }
    await field(relayTexts.fields.activationDuration).fill('');
    await saveDesign(page);
    const relays = byNumber(await locks.relays(), 'relayNumber');
    check('the lock and the alarm of a door are exchanged in one save', relays[1].relayType === 2 && relays[2].relayType === 1 && relays[1].activationDuration === 12
      && Object.keys(relays).length === 4 && relays[3].id === before[3].id, JSON.stringify(relays));
    await terminal('relay', 1).click();
    await field(relayTexts.fields.activationDuration).fill('');
    await saveDesign(page);
    check('an emptied time is the time of the door again', byNumber(await locks.relays(), 'relayNumber')[1].activationDuration === null);
  });

  await section('a terminal that is freed', async () => {
    const saved = byNumber(await locks.relays(), 'relayNumber');
    await terminal('relay', 3).click();
    await settings.getByRole('button', { name: d.freeTerminal, exact: true }).click();
    check('its line goes, it stays selected, and the page says that the save deletes it', !await isUsed(terminal('relay', 3)) && await isSelected(terminal('relay', 3)) && await lines('relay').count() === 3
      && await notes.getByText(fill(d.removalCount_other, { count: 1 })).isVisible() && await settings.getByText(d.terminalHints.relay, { exact: true }).isVisible());
    await dragTo(page, terminal('relay', 3), node(other));
    check('connected again before the save, nothing is deleted', await notes.innerText() === '' && await selectedValue(settings, inSettings(relayTexts.fields.relayType)) === '2');
    await saveDesign(page);
    const relays = byNumber(await locks.relays(), 'relayNumber');
    check('the saved relay has moved to the other door', relays[3].id === saved[3].id && relays[3].relayType === 2 && sameIds([relays[3].doorId], [locks.left.id]), JSON.stringify(relays[3]));
    await clearButton(field(d.kinds.door), t, other).click();
    check('without its door a relay frees its terminal', !await isUsed(terminal('relay', 3)));
    await lines('wiegand').click();
    check('a click on a line opens its terminal', await isSelected(terminal('wiegand', 1)));
    await page.keyboard.press('Delete');
    await confirmSave(page);
    check('both are deleted on the server', (await locks.wiegands()).length === 0 && (await locks.relays()).map(({ relayNumber }) => relayNumber).sort().join() === '1,2,4');
    await choose(d.kinds.door, other);
    check('a free terminal gets its door in the settings too', await isUsed(terminal('wiegand', 1)) && await lines('wiegand').count() === 1);
  });
}

async function inputPart({ page, shot, settings, field, inSettings, node, terminal, lines, arrows, status, notes, choose, canvas }) {
  const [door, other] = [inputs.right.title, inputs.left.title];
  const type = field(ioTexts.fields.gpioType);
  const direction = () => field(ioTexts.fields.ioDirection).inputValue();
  /** An arrow is named by the title of its IO port, which is the name of its type until the user types another one. */
  const arrowOf = (title) => arrows.and(canvas.getByLabel(new RegExp(title)));
  const arrow = (type) => arrowOf(ioTexts.gpioTypes[type]);

  await section('IO ports without a door', async () => {
    await openDesigner(page, inputs.id, door);
    await terminal('gpio', 1).click();
    check('a free one says what can be done with it', await settings.getByText(d.terminalHints.gpio, { exact: true }).isVisible() && await selectedLabel(settings, inSettings(ioTexts.fields.gpioType)) === d.unused);
    check('it offers the four types that have no door', (await optionValues(settings, inSettings(ioTexts.fields.gpioType))).join() === '2,3,5,6');
    const icons = [await iconOf(terminal('gpio', 1))];
    for (const value of ['2', '3', '5']) {
      await chooseOption(settings, type, { value });
      check(`${ioTexts.gpioTypes[value]}: an input with an arrow into the board`, await direction() === ioTexts.ioDirections[1] && await arrows.count() === 1 && await arrow(value).getAttribute('data-points') === 'left'
        && await field(ioTexts.fields.title).inputValue() === ioTexts.gpioTypes[value] && await nameOf(terminal('gpio', 1)) === `${channelName('gpio', 1)} ${ioTexts.gpioTypes[value]}`, await nameOf(terminal('gpio', 1)));
      icons.push(await iconOf(terminal('gpio', 1)));
    }
    await terminal('gpio', 2).click();
    await chooseOption(settings, type, { value: '6' });
    icons.push(await iconOf(terminal('gpio', 2)));
    check('the auxiliary output: an output with an arrow out of the board', await direction() === ioTexts.ioDirections[2] && await arrow(6).getAttribute('data-points') === 'right' && await arrows.count() === 2);
    check('neither of them has a line', await lines('gpio').count() === 0 && await field(ioTexts.fields.ioDirection).isDisabled());
    check('every type has an icon of its own on the board', new Set(icons).size === 5);
    await shot('board-designer-terminals-arrows');

    const [outside, edge] = [await arrow(6).boundingBox(), await terminal('gpio', 2).boundingBox()];
    check('the arrow stands outside the board at its terminal', Math.abs(outside.x - edge.x - edge.width) <= 2 && Math.abs(outside.y + outside.height / 2 - edge.y - edge.height / 2) <= 1, JSON.stringify({ outside, edge }));
    await dragTo(page, arrow(6), { of: terminal('gpio', 2), x: -0.3 });
    const moved = await arrow(6).boundingBox();
    check('it can be put on the other side, and still points out of the board', Math.abs(moved.x + moved.width - edge.x) <= 2 && await arrow(6).getAttribute('data-points') === 'left', JSON.stringify(moved));
    await arrow(5).click();
    check('a click on an arrow opens its terminal', await isSelected(terminal('gpio', 1)) && await direction() === ioTexts.ioDirections[1]);
  });

  await section('IO ports of a door', async () => {
    await dragTo(page, terminal('gpio', 3), node(door));
    check('the first one is the contact of the door', await selectedValue(settings, inSettings(ioTexts.fields.gpioType)) === '1' && await direction() === ioTexts.ioDirections[1] && await lines('gpio').count() === 1
      && await arrows.count() === 2);
    check('with a door there are only two types', (await optionValues(settings, inSettings(ioTexts.fields.gpioType))).join() === '1,4');
    await dragTo(page, terminal('gpio', 4), node(door));
    check('and the second one its exit button', await selectedValue(settings, inSettings(ioTexts.fields.gpioType)) === '4' && await nameOf(terminal('gpio', 4)) === `${channelName('gpio', 4)} ${ioTexts.gpioTypes[4]}`);
    await dragTo(page, terminal('gpio', 1), node(door));
    await status.getByText(fill(d.doorFull.gpio, { door }), { exact: true }).waitFor();
    check('a third one is refused, and the detector stays as it is', await arrow(5).count() === 1 && await lines('gpio').count() === 2);
    await dragTo(page, terminal('gpio', 1), node(other));
    check('a detector that is connected to a door becomes its contact', await selectedValue(settings, inSettings(ioTexts.fields.gpioType)) === '1' && await arrows.count() === 1 && await lines('gpio').count() === 3
      && await field(ioTexts.fields.title).inputValue() === ioTexts.gpioTypes[1]);
    await shot('board-designer-terminals-inputs');
    await clearButton(field(d.kinds.door), t, other).click();
    check('and without its door it is free', !await isUsed(terminal('gpio', 1)) && await lines('gpio').count() === 2);
    await chooseOption(settings, type, { value: '2' });
    await field(ioTexts.fields.title).fill(`${prefix} حریق`);
  });

  await section('what is saved', async () => {
    await saveDesign(page);
    const ports = byNumber(await inputs.gpios(), 'ioNumber');
    check('the detector and the output have no door, and the server knows their direction', ports[1].gpioType === 2 && ports[1].doorId === null && ports[1].ioDirection === 1 && ports[1].title === `${prefix} حریق`
      && ports[2].gpioType === 6 && ports[2].doorId === null && ports[2].ioDirection === 2, JSON.stringify([ports[1], ports[2]]));
    check('the contact and the button have theirs', ports[3].gpioType === 1 && ports[4].gpioType === 4 && sameIds([ports[3].doorId, ports[4].doorId], [inputs.right.id, inputs.right.id]), JSON.stringify([ports[3], ports[4]]));
    await openDesigner(page, inputs.id, door);
    check('after a reload they are there, each arrow on its side', await arrows.count() === 2 && await arrowOf(`${prefix} حریق`).getAttribute('data-points') === 'left' && await arrow(6).getAttribute('data-points') === 'left' && await lines('gpio').count() === 2);
    await terminal('gpio', 2).click();
    await chooseOption(settings, type, { value: '' });
    check(`«${d.unused}» frees the terminal`, !await isUsed(terminal('gpio', 2)) && await arrows.count() === 1 && await notes.getByText(fill(d.removalCount_other, { count: 1 })).isVisible());
    await confirmSave(page);
    check('and the save deletes it', Object.keys(byNumber(await inputs.gpios(), 'ioNumber')).join() === '1,3,4');
    await terminal('gpio', 2).click();
    await choose(d.kinds.door, other);
    check('a door in the settings makes it a contact', await selectedValue(settings, inSettings(ioTexts.fields.gpioType)) === '1' && await lines('gpio').count() === 3);
  });
}

async function movePart({ page, shot, settings, node, item, terminal, point, lines, lineEnd, status, notes, canvas }) {
  const [door, other] = [moves.right.title, moves.left.title];

  await section('both sides of the board', async () => {
    await openDesigner(page, moves.id, door);
    await dragTo(page, terminal('relay', 1), node(door));
    await dragTo(page, terminal('relay', 2), node(other));
    check('a terminal is reached from the right and from the left, whichever side its door is on', await endPlace(lineEnd('relay:1', 'item'), terminal('relay', 1)) === 'right 50'
      && await endPlace(lineEnd('relay:2', 'item'), terminal('relay', 2)) === 'left 50', `${await endPlace(lineEnd('relay:1', 'item'), terminal('relay', 1))} / ${await endPlace(lineEnd('relay:2', 'item'), terminal('relay', 2))}`);
    check('and the lines end at the sides of the doors that face the board', (await endPlace(lineEnd('relay:1', 'door'), item(door))).startsWith('left') && (await endPlace(lineEnd('relay:2', 'door'), item(other))).startsWith('right'));
  });

  await section('what does not connect', async () => {
    await dragTo(page, terminal('relay', 3), terminal('gpio', 2));
    await status.getByText(d.incompatible, { exact: true }).waitFor();
    await node(door).click();
    await dragTo(page, point(item(moves.right.readerDeviceTitle), 'left'), terminal('wiegand', 1));
    await status.getByText(d.incompatible, { exact: true }).waitFor();
    check('two terminals, or a reader and a terminal: the page says what connects to what', !await isUsed(terminal('relay', 3)) && !await isUsed(terminal('wiegand', 1)) && await lines('reader').count() === 2);
    await shot('board-designer-terminals-incompatible');
    await node(door).click();
    await dragTo(page, point(item(door), 'top'), node(other));
    await status.getByText(d.incompatible, { exact: true }).waitFor();
    check('and two doors do not either', await lines('relay').count() === 2);
    await dragTo(page, terminal('relay', 3), { of: item(door), y: -1.5 });
    check('a line that is dropped beside everything connects nothing', !await isUsed(terminal('relay', 3)) && await lines('relay').count() === 2 && await canvas.locator('.guardian-wire[data-kind=preview]').count() === 0);
  });

  await section('a door goes with its ports', async () => {
    await dragTo(page, terminal('gpio', 1), node(door));
    await dragTo(page, terminal('wiegand', 1), node(door));
    await saveDesign(page);
    await dragTo(page, lineEnd('relay:1', 'door'), node(other));
    check('the lock of a door that already has one becomes the next type', await isSelected(terminal('relay', 1)) && await nameOf(terminal('relay', 1)) === `${channelName('relay', 1)} ${relayTexts.relayTypes[2]}`, await nameOf(terminal('relay', 1)));
    await page.keyboard.press('Control+z');
    await node(door).click();
    await settings.getByRole('button', { name: t.common.delete, exact: true }).click();
    check('its ports and its reader leave with it', !await isUsed(terminal('relay', 1)) && !await isUsed(terminal('gpio', 1)) && !await isUsed(terminal('wiegand', 1)) && await isUsed(terminal('relay', 2))
      && await node(moves.right.readerDeviceTitle).count() === 0 && await notes.getByText(fill(d.removalCount_other, { count: 4 })).isVisible(), await notes.innerText());
    await confirmSave(page);
    const doors = (await world.boardDoors()).filter(({ deviceId }) => sameIds([deviceId], [moves.id]));
    check('and the server has none of them any more', doors.length === 1 && (await moves.relays()).length === 1 && (await moves.gpios()).length + (await moves.wiegands()).length === 0);
  });
}

async function serverPart() {
  const refusalOf = (kind, port) => api(`/api/core/GuardianController${kind}/Save/0`, {
    id: crypto.randomUUID(), deviceId: texts.id, title: `${prefix} رد شده`, contactType: 1, description: null, isActive: true, ...port,
  }).then(() => 'saved', (error) => /"errorCodes":\[(\d+)/.exec(error.message)?.[1] ?? error.message);
  const refusals = {
    'a relay with a time of zero': [await refusalOf('Relay', { doorId: texts.right.id, relayNumber: 1, relayType: 1, activationDuration: 0 }), '36274'],
    'a detector with a door': [await refusalOf('IoPort', { doorId: texts.right.id, ioNumber: 1, gpioType: 5 }), '36275'],
    'an exit button without one': [await refusalOf('IoPort', { doorId: null, ioNumber: 1, gpioType: 4 }), '36237'],
  };
  for (const [name, [answer, code]] of Object.entries(refusals)) check(`the server refuses ${name}`, answer === code, answer);
}

const languagePart = (language, locale, colorScheme, width) => designerPart(results, `${language} ${colorScheme} ${width}`, async ({ page, shot, settings, terminal, node, arrows }) => {
  const own = locales[language];
  await openDesigner(page, texts.id, texts.right.title);
  if (width < 640) await page.locator('button[aria-controls=dashboard-side-menu][aria-expanded=true]').click(); // the menu takes half of a phone
  await dragTo(page, terminal('relay', 1), node(texts.right.title));
  check(`${language} ${width}: a relay is connected and named`, await nameOf(terminal('relay', 1)) === `${channelName('relay', 1, language)} ${own.relays.relayTypes[1]}`
    && await settings.getByLabel(own.relays.fields.activationDuration, { exact: true }).getAttribute('placeholder') === fill(own.relays.sameAsDoorTime, { seconds: 5 }), await nameOf(terminal('relay', 1)));
  await shot(`board-designer-terminals-relay-${language}-${colorScheme}-${width}`);
  await terminal('gpio', 1).click();
  check(`${language} ${width}: the hint of a free IO port`, await settings.getByText(own.boardDesigner.terminalHints.gpio, { exact: true }).isVisible());
  await chooseOption(settings, settings.getByLabel(own.ioPorts.fields.gpioType, { exact: true }), { value: '3' });
  check(`${language} ${width}: a detector with its arrow, and the page fits`, await arrows.count() === 1 && await fitsSideways(page.locator('html')) && await fitsSideways(settings)
    && await settings.getByLabel(own.ioPorts.fields.ioDirection, { exact: true }).inputValue() === own.ioPorts.ioDirections[1]);
  await shot(`board-designer-terminals-${language}-${colorScheme}-${width}`);
}, { language, locale, colorScheme, width });

try {
  await section('what the server refuses', serverPart);
  await Promise.all([designerPart(results, 'locks', lockPart), designerPart(results, 'inputs', inputPart), designerPart(results, 'moves', movePart)]);
  await Promise.all([languagePart('en', 'en-US', 'dark', 1440), languagePart('ar', 'ar-SA', 'light', 390), languagePart('fa', 'fa-IR', 'dark', 1920)]);
} finally {
  await world.cleanup();
}
finish();
