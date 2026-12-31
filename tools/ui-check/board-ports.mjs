// Live check of the pages of the relays, the IO ports and the Wiegand ports of a board (/relays, /io-ports and /wiegands) and of their forms. A relay may
// have a time of its own; without one it stays on as long as the lock of its door, and the form names that time. The direction of an IO port
// follows from its type and is only shown. The contact and the exit button of a door always have a door, and the other types never have one, so
// the form does not ask for it. A form that opens for the same board again has the doors of that board. Each refusal of the server has its text.
// Everything that is saved is read back through the API.
// The same ports on the canvas: board-designer-terminals.mjs. Test data: access-world.mjs (made and deleted through the API).
// Needs GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD (admin), GUARDIAN_API_URL and GUARDIAN_UI_URL.
// node tools/ui-check/board-ports.mjs
import { readFileSync } from 'node:fs';
import { BASE_URL, browserPart } from './session.mjs';
import { createResults, createWorld, fill, filterGrid, fitsSideways, gridRow, locales, sameIds } from './access-world.mjs';
import { chooseOption, optionValues, selectedLabel, waitForOptions } from './searchable-select.mjs';

const results = createResults();
const { check, section, finish } = results;
const world = await createWorld('Ports');
const { api, prefix, boardId, lobby, yard } = world;
const t = locales.fa;
const [relays, ports] = [t.relays, t.ioPorts];
const rowsOf = (kind) => api(`/api/core/GuardianController${kind}/GetAll/${boardId}`);
const relayOf = async (title) => (await rowsOf('Relay')).find((row) => row.title === title);
const portOf = async (title) => (await rowsOf('IoPort')).find((row) => row.title === title);

/** What is different between the three pages. */
const pageOf = (path, controller, texts, id) =>
  ({ path, grid: `GuardianController${controller}/GridViewData`, save: `GuardianController${controller}/Save/`, texts, id });
const RELAY_PAGE = pageOf('/relays', 'Relay', 'relays', 'relay');
const PORT_PAGE = pageOf('/io-ports', 'IoPort', 'ioPorts', 'ioPort');
const WIEGAND_PAGE = pageOf('/wiegands', 'Wiegand', 'wiegands', 'wiegand');

async function openPage(page, { path, grid, texts }, language = 'fa') {
  const loaded = page.waitForResponse((response) => response.url().includes(grid));
  await page.goto(`${BASE_URL}${path}`, { waitUntil: 'commit' });
  await loaded;
  await filterGrid(page, locales[language], locales[language][texts].fields.board, prefix, grid);
}
/** Opens the form of a new port on the board of the check. */
async function openAdd(page, { texts, id }, language = 'fa') {
  await page.getByRole('button', { name: locales[language][texts].addButton }).click();
  const dialog = page.getByRole('dialog');
  await waitForOptions(dialog, `#${id}Device`, 1);
  await chooseOption(dialog, `#${id}Device`, { value: boardId });
  await page.waitForFunction((number) => document.querySelector(number)?.value !== '', `#${id}Number`);
  return dialog;
}
async function openEdit(page, title) {
  await gridRow(page, title).getByRole('button').first().click();
  const dialog = page.getByRole('dialog');
  await dialog.locator('button[type=submit]').waitFor();
  return dialog;
}
/** Saves, waits for the grid to read its rows again and gives the status of the answer. */
async function save(page, dialog, { save: url, grid }) {
  const [answered, reloaded] = [page.waitForResponse((response) => response.url().includes(url)), page.waitForResponse((response) => response.url().includes(grid)).catch(() => null)];
  await dialog.locator('button[type=submit]').click();
  const response = await answered;
  if (response.status() === 200) {
    await dialog.waitFor({ state: 'detached' });
    await reloaded;
  }
  return response.status();
}
const cells = async (page, title) => (await gridRow(page, title).locator('td').allInnerTexts()).map((text) => text.trim());
const isValid = (locator) => locator.evaluate((element) => element.checkValidity());
/** Changes a save on its way to the server, as an older or a faulty client would send it. */
const sendInstead = (page, { save: url }, change) => page.route(`**/${url}**`, (route) => route.continue({ postData: JSON.stringify(change(route.request().postDataJSON())) }));

async function relayPart({ page, shot }) {
  const [lock, alarm] = [`${prefix} قفل`, `${prefix} آژیر`];
  const time = page.locator('#relayActivationDuration');
  const sameTime = (seconds) => fill(relays.sameAsDoorTime, { seconds });

  await section('a relay without a time of its own', async () => {
    await openPage(page, RELAY_PAGE);
    const dialog = await openAdd(page, RELAY_PAGE);
    check('before the door is chosen the time is that of the door', await time.getAttribute('placeholder') === relays.sameAsDoor && await time.inputValue() === '');
    await waitForOptions(dialog, '#relayDoor', 2);
    await chooseOption(dialog, '#relayDoor', { value: lobby.id });
    check('with a door the form names its time', await time.getAttribute('placeholder') === sameTime(5), await time.getAttribute('placeholder'));
    await dialog.locator('#relayTitle').fill(lock);
    await shot('board-ports-relay-form');
    check('saved', await save(page, dialog, RELAY_PAGE) === 200);
    const saved = await relayOf(lock);
    check('the server has no time for it', saved.activationDuration === null && saved.relayNumber === 1 && sameIds([saved.doorId], [lobby.id]), JSON.stringify(saved));
    check('and the grid says so', (await cells(page, lock)).includes(relays.sameAsDoor), (await cells(page, lock)).join(' | '));
  });

  await section('a relay with a time of its own', async () => {
    const dialog = await openAdd(page, RELAY_PAGE);
    await waitForOptions(dialog, '#relayDoor', 2);
    await chooseOption(dialog, '#relayDoor', { value: lobby.id });
    await dialog.locator('#relayTitle').fill(alarm);
    await time.fill('0');
    check('zero is not sent', !await isValid(time));
    await time.fill('30');
    check('a second lock of the door is refused by the server', await save(page, dialog, RELAY_PAGE) === 500 && await dialog.getByText(relays.errors['relay-type-must-be-unique-per-door']).isVisible());
    await chooseOption(dialog, '#relayType', { value: '2' });
    check('as an alarm it is saved', await save(page, dialog, RELAY_PAGE) === 200);
    check('with its time', (await relayOf(alarm)).activationDuration === 30 && (await cells(page, alarm)).includes('30'), (await cells(page, alarm)).join(' | '));
    const headers = (await page.locator('thead tr.grid-view-headings th').allInnerTexts()).map((text) => text.trim());
    check('the column has its name', headers.some((header) => header.startsWith(relays.fields.activationDuration)), headers.join(' | '));
    const sorted = page.waitForResponse((response) => response.url().includes(RELAY_PAGE.grid) && decodeURIComponent(response.url()).includes('ActivationDuration'));
    await page.locator('thead').getByText(relays.fields.activationDuration).click();
    check('and the grid is sorted by it', (await sorted).status() === 200 && await gridRow(page, lock).isVisible() && await gridRow(page, alarm).isVisible());
    await shot('board-ports-relays');
    const event = page.waitForEvent('download', { timeout: 30000 });
    await page.locator('main').getByRole('button', { name: t.gridView.export.csv, exact: true }).click();
    const lines = readFileSync(await (await event).path(), 'utf8').split('\r\n');
    check('the file has the times as the grid shows them', lines.some((line) => line.includes(lock) && line.includes(`,"${relays.sameAsDoor}",`)) && lines.some((line) => line.includes(alarm) && line.includes(',30,')), lines.join(' || '));
  });

  await section('a time that is changed', async () => {
    let dialog = await openEdit(page, alarm);
    await waitForOptions(dialog, '#relayDoor', 2);
    check('the form has the saved time, and the doors of the board that was edited before', await time.inputValue() === '30' && await selectedLabel(dialog, '#relayDoor') === lobby.title);
    await time.evaluate((input) => input.removeAttribute('min'));
    await time.fill('0');
    check('the server does not take zero either', await save(page, dialog, RELAY_PAGE) === 500 && await dialog.getByText(relays.errors['activation-duration-invalid']).isVisible());
    await time.fill('');
    check('emptied it is the time of the door again', await time.getAttribute('placeholder') === sameTime(5) && await save(page, dialog, RELAY_PAGE) === 200 && (await relayOf(alarm)).activationDuration === null);
    dialog = await openEdit(page, lock);
    await time.fill('4');
    await save(page, dialog, RELAY_PAGE);
    check('and a relay without one gets one', (await relayOf(lock)).activationDuration === 4 && (await cells(page, lock)).includes('4'));
  });
}

async function portPart({ page, shot }) {
  const [smoke, output, contact] = [`${prefix} دود`, `${prefix} خروجی`, `${prefix} کنتاکت`];
  const direction = page.locator('#ioPortDirection');
  const door = page.locator('#ioPortDoor');

  await section('IO ports of the whole board', async () => {
    await openPage(page, PORT_PAGE);
    let dialog = await openAdd(page, PORT_PAGE);
    check('it starts as the contact of a door, an input', await direction.inputValue() === ports.ioDirections[1] && await direction.isDisabled() && await door.isVisible());
    check('all types are there', (await optionValues(dialog, '#ioPortGpioType')).join() === '1,2,3,4,5,6');
    const shown = [];
    for (const type of [2, 3, 4, 5, 6, 1]) {
      await chooseOption(dialog, '#ioPortGpioType', { value: String(type) });
      shown.push(`${type}:${await direction.inputValue()}:${await door.count()}`);
    }
    const [input, out] = [ports.ioDirections[1], ports.ioDirections[2]];
    check('only the contact and the exit button ask for a door, and only the auxiliary output is an output', shown.join() === [`2:${input}:0`, `3:${input}:0`, `4:${input}:1`, `5:${input}:0`, `6:${out}:0`, `1:${input}:1`].join(), shown.join());
    await waitForOptions(dialog, '#ioPortDoor', 2);
    await chooseOption(dialog, '#ioPortDoor', { value: yard.id });
    await chooseOption(dialog, '#ioPortGpioType', { value: '5' });
    await dialog.locator('#ioPortTitle').fill(smoke);
    await shot('board-ports-io-form');
    check('a detector is saved', await save(page, dialog, PORT_PAGE) === 200);
    let saved = await portOf(smoke);
    check('without the door that was chosen before its type', saved.doorId === null && saved.gpioType === 5 && saved.ioDirection === 1, JSON.stringify(saved));
    dialog = await openAdd(page, PORT_PAGE);
    await chooseOption(dialog, '#ioPortGpioType', { value: '6' });
    await dialog.locator('#ioPortTitle').fill(output);
    await save(page, dialog, PORT_PAGE);
    saved = await portOf(output);
    check('the auxiliary output is an output for the server too', saved.doorId === null && saved.ioDirection === 2, JSON.stringify(saved));
    const [first, second] = [await cells(page, smoke), await cells(page, output)];
    check('the grid shows the directions, and no door', first.includes(input) && first.includes('—') && second.includes(out) && second.includes('—'), `${first.join(' | ')} || ${second.join(' | ')}`);
    await shot('board-ports-io');
  });

  await section('IO ports of a door', async () => {
    let dialog = await openAdd(page, PORT_PAGE);
    await dialog.locator('#ioPortTitle').fill(contact);
    await dialog.locator('button[type=submit]').click();
    check('a contact needs its door', await dialog.isVisible() && !await portOf(contact) && await dialog.locator('form').evaluate((form) => !form.checkValidity()));
    await waitForOptions(dialog, '#ioPortDoor', 2);
    await chooseOption(dialog, '#ioPortDoor', { value: yard.id });
    check('with it, it is saved', await save(page, dialog, PORT_PAGE) === 200 && sameIds([(await portOf(contact)).doorId], [yard.id]) && (await cells(page, contact)).includes(yard.title));
    dialog = await openEdit(page, contact);
    await chooseOption(dialog, '#ioPortGpioType', { value: '2' });
    await save(page, dialog, PORT_PAGE);
    let saved = await portOf(contact);
    check('as a detector it leaves its door', saved.gpioType === 2 && saved.doorId === null, JSON.stringify(saved));
    dialog = await openEdit(page, contact);
    check('the form of a detector has no door', await door.count() === 0 && await direction.inputValue() === ports.ioDirections[1]);
    await chooseOption(dialog, '#ioPortGpioType', { value: '4' });
    await waitForOptions(dialog, '#ioPortDoor', 2);
    await chooseOption(dialog, '#ioPortDoor', { value: lobby.id });
    await save(page, dialog, PORT_PAGE);
    saved = await portOf(contact);
    check('and as an exit button it gets one', saved.gpioType === 4 && sameIds([saved.doorId], [lobby.id]), JSON.stringify(saved));
  });

  await section('what the server refuses', async () => {
    let dialog = await openEdit(page, smoke);
    await sendInstead(page, PORT_PAGE, (body) => ({ ...body, doorId: lobby.id }));
    check('a detector with a door', await save(page, dialog, PORT_PAGE) === 500 && await dialog.getByText(ports.errors['gpio-type-can-not-have-door']).isVisible());
    await page.unroute(`**/${PORT_PAGE.save}**`);
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'detached' });
    dialog = await openEdit(page, contact);
    await sendInstead(page, PORT_PAGE, (body) => ({ ...body, doorId: null }));
    check('an exit button without one', await save(page, dialog, PORT_PAGE) === 500 && await dialog.getByText(ports.errors['door-required']).isVisible());
    await page.unroute(`**/${PORT_PAGE.save}**`);
    const [first, second] = [await portOf(smoke), await portOf(contact)];
    check('and nothing is changed', first.doorId === null && sameIds([second.doorId], [lobby.id]));
  });
}

async function wiegandPart({ page }) {
  await section('two Wiegand ports of one board', async () => {
    await openPage(page, WIEGAND_PAGE);
    for (const [number, door] of [[1, lobby], [2, yard]]) {
      const title = `${prefix} ویگند ${number}`;
      const dialog = await openAdd(page, WIEGAND_PAGE);
      await waitForOptions(dialog, '#wiegandDoor', 2);
      await chooseOption(dialog, '#wiegandDoor', { value: door.id });
      await dialog.locator('#wiegandTitle').fill(title);
      const status = await save(page, dialog, WIEGAND_PAGE);
      const saved = (await rowsOf('Wiegand')).find((row) => row.title === title);
      check(`Wiegand ${number} has the doors of the board to choose from, and is saved`, status === 200 && saved?.wiegandNumber === number && sameIds([saved.doorId], [door.id]), JSON.stringify(saved));
    }
  });
}

const languagePart = (language, locale, colorScheme, width) => browserPart(results, `${language} ${colorScheme} ${width}`, async ({ page, shot }) => {
  const texts = locales[language];
  const hideMenu = async () => { if (width < 640) await page.locator('button[aria-controls=dashboard-side-menu][aria-expanded=true]').click().catch(() => {}); }; // the menu takes half of a phone
  for (const own of [RELAY_PAGE, PORT_PAGE]) {
    await openPage(page, own, language);
    await hideMenu();
    const headers = (await page.locator('thead tr.grid-view-headings th').allInnerTexts()).map((text) => text.trim());
    const field = own === RELAY_PAGE ? 'activationDuration' : 'ioDirection';
    check(`${language} ${width} ${own.path}: the new column`, headers.some((header) => header.startsWith(texts[own.texts].fields[field])) && await fitsSideways(page.locator('html')), headers.join(' | '));
    const dialog = await openAdd(page, own, language);
    check(`${language} ${width} ${own.path}: the new field and its text`, own === RELAY_PAGE ? await dialog.locator('#relayActivationDuration').getAttribute('placeholder') === texts.relays.sameAsDoor
      : await dialog.locator('#ioPortDirection').inputValue() === texts.ioPorts.ioDirections[1]);
    check(`${language} ${width} ${own.path}: the form fits`, await fitsSideways(dialog));
    await shot(`board-ports-${own.id}-${language}-${colorScheme}-${width}`);
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'detached' });
  }
}, { language, locale, colorScheme, width });

try {
  await Promise.all([
    browserPart(results, 'relays', relayPart), browserPart(results, 'IO ports', portPart), browserPart(results, 'Wiegand ports', wiegandPart),
    languagePart('en', 'en-US', 'dark', 1440), languagePart('ar', 'ar-SA', 'light', 390),
  ]);
} finally {
  await world.cleanup();
}
finish();
