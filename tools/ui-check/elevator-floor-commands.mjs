// Live check of «قفل و آزاد کردن طبقات» (components/ElevatorFloorCommandsDialog): the chosen floors of an elevator are freed, locked or
// set back to normal, from the list and from the detail page; what the dialog says after a command and when it cannot be sent.
// The command goes to the communication service of the backend: with AutoSync off too. Test data: access-world.mjs (made and deleted
// through the API; its board does not exist, so the service must be a stand-in or the last part of the check must be read as «not sent»).
// Needs GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD (admin), GUARDIAN_UI_ELEVATOR_USER / _PASSWORD (write on the elevators menu only),
// GUARDIAN_API_URL and GUARDIAN_UI_URL.
// node tools/ui-check/elevator-floor-commands.mjs
import { BASE_URL, openSession } from './session.mjs';
import { createResults, createWorld, fill, filterGrid, fitsSideways, gridRow, locales, sameIds } from './access-world.mjs';
import { isOff } from './counting-door-helpers.mjs';

const { check, section, finish } = createResults();
const world = await createWorld('Floors');
const COMMAND = '/api/core/Communication/ElevatorFloorSetState';
const FREE = 2;
const LOCKED = 3;
const NORMAL = 4;
const t = locales.fa;

const elevator = await world.addElevator('کابین', [2, -1, 0, 1], { alwaysFree: [0] });
await world.addDoor(3, 'درب کابین', { doorUsage: 2, elevatorId: elevator.id });
const withoutDoor = await world.addElevator('بی درب', [0, 1]);
const floorId = (number, of = elevator) => of.elevatorFloors.find((floor) => floor.actualFloorNumber === number).id;

async function openList(page, texts = t, title = elevator.title) {
  await page.goto(`${BASE_URL}/elevators`, { waitUntil: 'commit' });
  await page.locator('.grid-view-headings').first().waitFor();
  await filterGrid(page, texts, texts.elevators.fields.title, title, '/api/core/Elevator/GridViewData');
  await gridRow(page, title).waitFor();
}
const dialogOf = (page, texts = t, title = elevator.title) => page.getByRole('dialog', { name: `${texts.elevators.floorCommands.title} - ${title}` })
  .or(page.locator('[role=dialog]', { hasText: `${texts.elevators.floorCommands.title} - ${title}` })).first();
async function openCommands(page, texts = t, title = elevator.title) {
  await openList(page, texts, title);
  await gridRow(page, title).getByRole('button', { name: texts.elevators.floorCommands.title, exact: true }).click();
  await dialogOf(page, texts, title).locator('[data-tree-node]').nth(1).waitFor();
  return dialogOf(page, texts, title);
}
const commandButton = (dialog, state, texts = t) => dialog.getByRole('button', { name: texts.elevators.floorCommands.states[state], exact: true });
const box = (dialog, id) => dialog.locator(`[data-tree-node="${id}"] input[type=checkbox]`).first();
const buttonsOff = async (dialog) => (await Promise.all([FREE, LOCKED, NORMAL].map((state) => isOff(commandButton(dialog, state))))).every(Boolean);
async function send(page, dialog, state) {
  const answered = page.waitForResponse((response) => response.url().includes(COMMAND));
  await commandButton(dialog, state).click();
  const response = await answered;
  return { status: response.status(), body: response.request().postDataJSON() };
}
const answerWith = (errorCodes) => (route) => route.fulfill({
  status: 500, contentType: 'application/json', headers: { 'access-control-allow-origin': new URL(BASE_URL).origin, 'access-control-allow-credentials': 'true' },
  body: JSON.stringify({ errorCodes }),
});

try {
  const { page, shot, close } = await openSession();
  page.setDefaultTimeout(8000);
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  const c = t.elevators.floorCommands;

  await section('from the list', async () => {
    const dialog = await openCommands(page);
    const floors = (await dialog.locator('li[data-tree-node]:not([data-tree-node^=elevator-]) label').allInnerTexts()).map((text) => text.replace(/\s+/g, ' ').trim());
    check('the floors in floor order, the always free one named', floors.join('|') === ['کابین -1 (-1)', `کابین 0 (0) ${t.elevators.floors.isAlwaysFree}`, 'کابین 1 (1)', 'کابین 2 (2)'].join('|'), floors.join('|'));
    check('three commands, off until a floor is chosen', await buttonsOff(dialog));
    check('it says that the state of the floors is not read', await dialog.getByText(c.hint).isVisible());

    await box(dialog, floorId(-1)).check();
    await box(dialog, floorId(2)).check();
    await shot('floor-commands-chosen');
    const lock = await send(page, dialog, LOCKED);
    check('lock: the elevator, the two floors and the state are sent', lock.status === 200 && lock.body.elevatorId === elevator.id && lock.body.state === LOCKED
      && sameIds(lock.body.elevatorFloorIds, [floorId(-1), floorId(2)]), `${lock.status} ${JSON.stringify(lock.body)}`);
    await dialog.getByText(fill(c.done[LOCKED], { floors: 'کابین -1، کابین 2' })).waitFor();
    await shot('floor-commands-done');
    check('the choice stays for the next command', await box(dialog, floorId(-1)).isChecked() && !await isOff(commandButton(dialog, NORMAL)));

    await box(dialog, floorId(2)).uncheck();
    check('a changed choice takes the last message away', await dialog.getByText(c.done[LOCKED].split(':')[0]).count() === 0);
    const normal = await send(page, dialog, NORMAL);
    await dialog.getByText(fill(c.done[NORMAL], { floors: 'کابین -1' })).waitFor();
    check('back to normal', normal.status === 200 && normal.body.state === NORMAL && sameIds(normal.body.elevatorFloorIds, [floorId(-1)]));

    await box(dialog, `elevator-${elevator.id}`).check();
    const free = await send(page, dialog, FREE);
    await dialog.getByText(fill(c.done[FREE], { floors: 'کابین -1، کابین 0، کابین 1، کابین 2' })).waitFor();
    check('free: the box of the elevator chooses all its floors', free.status === 200 && free.body.state === FREE && sameIds(free.body.elevatorFloorIds, elevator.elevatorFloors.map(({ id }) => id)));
    await box(dialog, `elevator-${elevator.id}`).uncheck();
    check('nothing chosen: the commands are off again', await buttonsOff(dialog));
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'detached' });
  });

  await section('when it is not sent', async () => {
    const lonely = await openCommands(page, t, withoutDoor.title);
    await box(lonely, floorId(1, withoutDoor)).check();
    const refused = await send(page, lonely, FREE);
    await lonely.getByText(t.elevators.errors['no-active-door']).waitFor();
    check('an elevator without a door says so', refused.status === 500);
    await shot('floor-commands-no-door');
    await page.keyboard.press('Escape');
    await lonely.waitFor({ state: 'detached' });

    const dialog = await openCommands(page);
    check('another elevator starts with nothing chosen', await dialog.locator('input:checked').count() === 0 && await dialog.getByText(t.elevators.errors['no-active-door']).count() === 0);
    await box(dialog, floorId(1)).check();
    await page.route(`**${COMMAND}`, answerWith([23001]));
    await send(page, dialog, LOCKED);
    await dialog.getByText(c.sendError).waitFor();
    check('a board that does not answer: the message', await dialog.getByText(c.done[LOCKED].split(':')[0]).count() === 0);
    await page.unroute(`**${COMMAND}`);
    await page.route(`**${COMMAND}`, (route) => route.abort());
    await commandButton(dialog, LOCKED).click();
    await dialog.getByText(t.elevators.errors['network-error']).waitFor();
    await page.unroute(`**${COMMAND}`);
    await send(page, dialog, LOCKED);
    await dialog.getByText(fill(c.done[LOCKED], { floors: 'کابین 1' })).waitFor();
    check('the next try works and takes the error away', await dialog.getByText(t.elevators.errors['network-error']).count() === 0);
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'detached' });

    await page.route('**/api/core/Elevator/Search', (route) => route.abort());
    await gridRow(page, elevator.title).getByRole('button', { name: c.title, exact: true }).click();
    const failed = dialogOf(page);
    await failed.getByText(t.elevators.detail.loadError).waitFor();
    check('floors that cannot be read: a message, no command', await buttonsOff(failed));
    await page.unroute('**/api/core/Elevator/Search');
    await page.keyboard.press('Escape');
    await failed.waitFor({ state: 'detached' });
  });

  await section('from the detail page', async () => {
    await gridRow(page, elevator.title).locator('td').nth(1).click();
    await page.getByRole('heading', { name: elevator.title }).waitFor();
    await page.getByRole('button', { name: c.title, exact: true }).click();
    const dialog = dialogOf(page);
    await box(dialog, floorId(1)).check();
    const sent = await send(page, dialog, FREE);
    await dialog.getByText(fill(c.done[FREE], { floors: 'کابین 1' })).waitFor();
    check('the same dialog', sent.status === 200 && sent.body.elevatorId === elevator.id);
  });
  check('no page error', pageErrors.length === 0, pageErrors.join(' | '));
  await close();

  await section('elevators menu only', async () => {
    const session = await openSession({ user: process.env.GUARDIAN_UI_ELEVATOR_USER, password: process.env.GUARDIAN_UI_ELEVATOR_PASSWORD });
    session.page.setDefaultTimeout(8000);
    const dialog = await openCommands(session.page);
    await box(dialog, floorId(1)).check();
    check('elevators menu only: the command is sent', (await send(session.page, dialog, FREE)).status === 200);
    await session.close();
  });

  for (const [language, locale, colorScheme, width] of [['en', 'en-US', 'dark', 1440], ['ar', 'ar-SA', 'light', 390]]) {
    await section(`${language} ${width}`, async () => {
      const session = await openSession({ locale, colorScheme });
      session.page.setDefaultTimeout(15000);
      await session.page.evaluate((code) => localStorage.setItem('guardian.language', code), language);
      await session.page.setViewportSize({ width, height: 700 });
      const texts = locales[language];
      const dialog = await openCommands(session.page, texts);
      await box(dialog, floorId(1)).check();
      await commandButton(dialog, LOCKED, texts).click();
      await dialog.getByText(fill(texts.elevators.floorCommands.done[LOCKED], { floors: 'کابین 1' })).waitFor();
      check(`${language} ${width}: the dialog fits`, await fitsSideways(dialog));
      await session.shot(`floor-commands-${language}-${colorScheme}-${width}`);
      await session.close();
    });
  }
} finally {
  await world.cleanup();
}
finish();
