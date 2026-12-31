// Live check of the temporary access form and its grid: a traffic count is always taken on chosen doors of the access level
// («درب‌های شمارش») and for a kind of pass («نوع تردد»).
// - without a count the two fields are not there and nothing is sent; with a count the doors come from the chosen level;
// - the only door of a level is taken by itself; another level drops the doors it does not have; doors on two boards: a hint;
// - a door whose passes the chosen kind never counts is named, also a door without a direction;
// - the save waits while the doors are read; doors that cannot be read, and what the backend refuses (36260, 36261);
// - editing, taking the count off, the columns and filters of the grid;
// - a user with only this menu, a view-only user, en (dark), ar (390 px), a 1366x650 screen.
// Test data: access-world.mjs (made and deleted through the API). The first active people get the test accesses.
// Needs GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD (admin), optional GUARDIAN_UI_URL / GUARDIAN_API_URL. With GUARDIAN_UI_TEMP_USER /
// GUARDIAN_UI_TEMP_PASSWORD (a user who has only this menu) and GUARDIAN_UI_VIEW_USER / GUARDIAN_UI_VIEW_PASSWORD (a view-only
// user) those parts run too.
// node tools/ui-check/temp-access-form.mjs
import { BASE_URL, openSession } from './session.mjs';
import { createResults, createWorld, fill, fitsSideways, locales, sameIds } from './access-world.mjs';
import * as doorsField from './counting-door-helpers.mjs';
import { filterOptionTexts, setFilterValues } from './multiselect-filter-helpers.mjs';
import { choosePeople } from './person-picker-helpers.mjs';
import { chooseOption, optionTexts, selectedLabel, selectedValue, waitForOptions } from './searchable-select.mjs';

const { check, section, finish } = createResults();
const world = await createWorld('TempForm');
const { api, prefix, lobby, yard, residents, wholeSite } = world;
const TEMP_ACCESS = '/api/core/GuardianControllerTempAccessPerson';
const DOORS_CALL = '**/GuardianControllerAccessLevel/GetDoors/**';
const LEVEL = '#tempAccessPersonAccessLevel';
const COUNT = '#tempAccessPersonAttendanceCount';
const DOORS = '#tempAccessPersonCountingDoors';
const KIND = '#tempAccessPersonCountingIoType';
const doorName = (door, board = world.boardTitle) => doorsField.doorName(door, board);
const optionName = (door, board = world.boardTitle) => doorsField.optionName(door, board, locales.fa.countingDoors);
const doorsText = (dialog) => doorsField.doorsText(dialog, DOORS);
const doorOptions = (dialog) => doorsField.doorOptions(dialog, DOORS);
const chooseDoors = (dialog, names) => doorsField.chooseDoors(dialog, DOORS, names);
const waitForDoors = (dialog) => doorsField.waitForDoors(dialog, DOORS);
const waitForDoorCount = (dialog, count) => doorsField.waitForDoorCount(dialog, DOORS, count);
const [first, second] = world.people.map((person) => ({ ...person, first: person.firstName, last: person.lastName }));

const saveButton = (dialog) => dialog.locator('button[type=submit]');
const chooseLevel = async (dialog, level) => {
  await waitForOptions(dialog, LEVEL, 2);
  await chooseOption(dialog, LEVEL, { value: level.id });
};

async function openPage(page) {
  await page.goto(`${BASE_URL}/temp-access-persons`, { waitUntil: 'commit' });
}
async function openAdd(page, t = locales.fa) {
  await openPage(page);
  await page.getByRole('button', { name: t.tempAccessPersons.addButton }).click();
  const dialog = page.getByRole('dialog', { name: t.tempAccessPersons.addTitle });
  await waitForOptions(dialog, LEVEL, 2);
  return dialog;
}
/** Opens the saved access of this person on this level for editing. */
async function openEdit(page, person, level, t = locales.fa) {
  await openPage(page);
  const read = page.waitForResponse((response) => response.url().includes(`${TEMP_ACCESS}/GetById/`));
  await savedRow(page, person, level).getByRole('button').nth(1).click();
  await read;
  const dialog = page.getByRole('dialog', { name: `${t.tempAccessPersons.editTitle} - ${person.first} ${person.last}` });
  await waitForOptions(dialog, LEVEL, 2);
  return dialog;
}
const savedRow = (page, person, level) => page.locator('tr.grid-view-row')
  .filter({ has: page.locator('td', { hasText: level.title }) }).filter({ has: page.locator('td', { hasText: person.last }) }).first();
/** Saves and returns the answer's status and what was sent. */
async function save(page, dialog) {
  const answered = page.waitForResponse((response) => response.url().includes(`${TEMP_ACCESS}/Save/`));
  await saveButton(dialog).click();
  const response = await answered;
  if (response.status() === 200) await dialog.waitFor({ state: 'detached' });
  const body = response.request().postDataJSON();
  return { status: response.status(), body, doorIds: body.countingDoors.map((door) => door.doorId) };
}
/** The saved access of a person as the backend has it. */
async function saved(person, level) {
  const row = (await world.tempAccesses()).find((item) => sameIds([item.PersonId], [person.id]) && sameIds([item.AccessLevelId], [level.id]));
  const access = await api(`${TEMP_ACCESS}/GetById/${row.Id}`);
  return { ...access, doorIds: access.countingDoorsFullInfo.map((door) => door.doorId) };
}
/** A typed date and time in the calendar of the Persian UI. */
const persianDateTime = (daysAhead) => `${new Intl.DateTimeFormat('fa-IR-u-nu-latn', { year: 'numeric', month: '2-digit', day: '2-digit' })
  .format(new Date(Date.now() + daysAhead * 86_400_000))} 12:00`;

try {
  const closed = await world.addDoor(3, 'درب بسته', { isActive: false });
  const otherBoard = await world.addBoard('برد دو');
  const gate = await world.addDoor(1, 'درب پشتی', { deviceId: otherBoard.id, ioType: 2 });
  /** Neither an entry nor an exit. */
  const cabin = await world.addDoor(4, 'درب بی جهت', { ioType: 0 });
  const withClosed = await world.addLevel('با درب بسته', [lobby, closed]);
  const twoBoards = await world.addLevel('دو برد', [lobby, yard, gate]);
  const withCabin = await world.addLevel('با درب بی جهت', [lobby, cabin]);
  const changing = await world.addLevel('در حال تغییر', [lobby, yard]);

  const t = locales.fa;
  const f = t.tempAccessPersons;
  const c = t.countingDoors;
  const { page, shot, close } = await openSession();
  page.setDefaultTimeout(8000);
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));

  await section('the counting fields', async () => {
    const reads = [];
    page.on('request', (request) => request.url().includes('/GetDoors/') && reads.push(request.url()));
    const dialog = await openAdd(page);
    const titles = await dialog.locator('legend').allInnerTexts();
    check('the form has its three sections', JSON.stringify(titles) === JSON.stringify([f.formSections.access, f.formSections.validity, f.formSections.count]), titles.join(' | '));
    await dialog.locator(COUNT).fill('5');
    check('a count without a level: the doors field is closed and asks for the level', await dialog.locator(DOORS).isDisabled() && await doorsText(dialog) === c.chooseLevelFirst, await doorsText(dialog));
    check('the kind starts with «ورود» and lists the three kinds', await selectedLabel(dialog, KIND) === c.ioTypes[1]
      && JSON.stringify(await optionTexts(dialog, KIND)) === JSON.stringify([c.ioTypes[1], c.ioTypes[2], c.ioTypes[3]]));

    await chooseLevel(dialog, residents);
    await waitForDoorCount(dialog, 1);
    check('a level with one door: that door is taken by itself and there is nothing to choose', await dialog.locator(DOORS).isDisabled() && (await doorsText(dialog)).startsWith(doorName(lobby)), await doorsText(dialog));
    await chooseLevel(dialog, wholeSite);
    await waitForDoors(dialog);
    check('a level with two doors: both are offered, none is chosen', await doorsField.chosenDoorCount(dialog, DOORS) === 0
      && JSON.stringify(await doorOptions(dialog)) === JSON.stringify([optionName(lobby), optionName(yard)]), await doorOptions(dialog));
    check('the hints are there, without the one about boards', await dialog.getByText(c.hint, { exact: true }).isVisible() && await dialog.getByText(c.ioTypeHint, { exact: true }).isVisible()
      && await dialog.getByText(c.severalBoardsHint).count() === 0);

    await chooseDoors(dialog, [doorName(yard)]);
    await chooseLevel(dialog, twoBoards);
    await waitForDoors(dialog);
    check('another level that has the chosen door keeps it', await doorsField.chosenDoorCount(dialog, DOORS) === 1 && (await doorsText(dialog)).startsWith(doorName(yard)), await doorsText(dialog));
    await chooseDoors(dialog, [doorName(yard), doorName(gate, otherBoard.title)]);
    check('doors on two boards: each board counts on its own', await dialog.getByText(c.severalBoardsHint).isVisible());
    const uncounted = (kind, ...doors) => fill(c.uncountedDoors, { ioType: c.ioTypes[kind], doors: doors.map((door) => door.title).join('، ') });
    check('«ورود» does not count an exit door: a warning names it', await dialog.getByText(uncounted(1, gate), { exact: true }).isVisible());
    await chooseOption(dialog, KIND, { value: '2' });
    check('«خروج» does not count an entry door', await dialog.getByText(uncounted(2, yard), { exact: true }).isVisible());
    await chooseOption(dialog, KIND, { value: '3' });
    const isEveryDoorCounted = async () => await dialog.getByText(c.uncountedDoors.split('{{')[0]).count() === 0;
    check('«ورود و خروج» counts every door: no warning', await isEveryDoorCounted());
    await chooseOption(dialog, KIND, { value: '1' });
    await shot('temp-access-form-fa');
    await chooseLevel(dialog, withCabin);
    await waitForDoors(dialog);
    check('a door without a direction is listed as «هیچ‌کدام»', optionName(cabin).endsWith(`(${c.ioTypes[0]})`) && JSON.stringify(await doorOptions(dialog)) === JSON.stringify([optionName(lobby), optionName(cabin)]), await doorOptions(dialog));
    await chooseDoors(dialog, [doorName(lobby), doorName(cabin)]);
    check('«ورود» does not count it', await dialog.getByText(uncounted(1, cabin), { exact: true }).isVisible());
    await chooseOption(dialog, KIND, { value: '2' });
    check('and «خروج» does not either', await dialog.getByText(uncounted(2, lobby, cabin), { exact: true }).isVisible());
    await shot('temp-access-form-no-direction');
    await chooseOption(dialog, KIND, { value: '3' });
    check('«ورود و خروج» does', await isEveryDoorCounted());
    await chooseOption(dialog, KIND, { value: '1' });
    await chooseDoors(dialog, [doorName(cabin)]);
    await chooseLevel(dialog, withClosed);
    await waitForDoorCount(dialog, 0);
    check('a level without the chosen doors drops them; an inactive door is marked', JSON.stringify(await doorOptions(dialog))
      === JSON.stringify([optionName(lobby), fill(t.accessLevels.picker.inactive, { title: optionName(closed) })]), await doorOptions(dialog));
    await dialog.locator(COUNT).fill('');
    check('emptying the count takes the fields away', await dialog.locator(DOORS).count() === 0 && await dialog.locator(KIND).count() === 0);
    reads.length = 0;
    await chooseLevel(dialog, wholeSite);
    await page.waitForTimeout(400);
    check('without a count the doors of a level are not read', reads.length === 0, reads.join(' '));
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'detached' });
  });

  await section('add', async () => {
    const dialog = await openAdd(page);
    await choosePeople(page, t, dialog.locator('#tempAccessPersonPerson'), f.fields.person, [first]);
    await chooseLevel(dialog, wholeSite);
    await dialog.locator('#tempAccessPersonDescription').fill(`${prefix} یک`);
    await saveButton(dialog).click();
    await dialog.getByText(f.errors['needs-end-or-attendance-count']).waitFor();
    await dialog.locator(COUNT).fill('3');
    await waitForDoors(dialog);
    const refused = await save(page, dialog);
    await dialog.getByText(f.errors['counting-door-required']).waitFor();
    check('a count without a door is refused with its reason, the form stays', refused.status !== 200 && refused.doorIds.length === 0 && await dialog.isVisible());
    await chooseDoors(dialog, [doorName(yard)]);
    await chooseOption(dialog, KIND, { value: '3' });
    const { status, body, doorIds } = await save(page, dialog);
    check('saved with the count, the door and the kind', status === 200 && body.attendanceCount === 3 && body.countingIoType === 3 && sameIds(doorIds, [yard.id]), JSON.stringify(body));
    const access = await saved(first, wholeSite);
    check('and they are stored', access.attendanceCount === 3 && access.countingIoType === 3 && sameIds(access.doorIds, [yard.id]), JSON.stringify(access).slice(0, 400));
  });

  await section('edit', async () => {
    const dialog = await openEdit(page, first, wholeSite);
    await waitForDoors(dialog);
    check('the saved values are shown', await dialog.locator(COUNT).inputValue() === '3' && await selectedValue(dialog, KIND) === '3' && (await doorsText(dialog)).startsWith(doorName(yard)), await doorsText(dialog));
    await chooseOption(dialog, KIND, { value: '2' });
    await chooseDoors(dialog, [doorName(lobby), doorName(yard)]);
    const { status } = await save(page, dialog);
    let access = await saved(first, wholeSite);
    check('another kind and one more door are saved', status === 200 && access.countingIoType === 2 && sameIds(access.doorIds, [lobby.id, yard.id]), JSON.stringify(access.doorIds));

    const again = await openEdit(page, first, wholeSite);
    await chooseLevel(again, residents);
    await waitForDoorCount(again, 1);
    const moved = await save(page, again);
    access = await saved(first, residents);
    check('a level without one of the doors: it is dropped, the other is saved', moved.status === 200 && sameIds(access.doorIds, [lobby.id]) && access.countingIoType === 2, JSON.stringify(access.doorIds));

    const open = await openEdit(page, first, residents);
    await open.locator(COUNT).fill('');
    await open.locator('#tempAccessPersonEnd').fill(persianDateTime(5));
    const unlimited = await save(page, open);
    access = await saved(first, residents);
    check('without a count there is no kind and no counting door', unlimited.status === 200 && unlimited.body.attendanceCount === null && unlimited.doorIds.length === 0
      && access.attendanceCount === null && access.countingIoType === null && access.doorIds.length === 0 && access.endDateTime !== null, JSON.stringify(access).slice(0, 400));
  });

  await section('doors that come late, fail or change', async () => {
    await page.route(DOORS_CALL, async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 1500));
      await route.continue();
    });
    const slow = await openAdd(page);
    await chooseLevel(slow, changing);
    await slow.locator(COUNT).fill('2');
    check('while the doors are read the field says so and the save waits', await doorsText(slow) === c.loading && await slow.locator(DOORS).isDisabled() && await doorsField.isOff(saveButton(slow)), await doorsText(slow));
    await waitForDoors(slow);
    check('then it can be saved', !await doorsField.isOff(saveButton(slow)));
    await page.unroute(DOORS_CALL);

    await choosePeople(page, t, slow.locator('#tempAccessPersonPerson'), f.fields.person, [second]);
    await slow.locator('#tempAccessPersonDescription').fill(`${prefix} دو`);
    await chooseDoors(slow, [doorName(yard)]);
    const change = (doors) => api('/api/core/GuardianControllerAccessLevel/Save/1', {
      id: changing.id, accessLevelNumber: changing.accessLevelNumber, title: changing.title, isActive: true, accessLevelDoors: doors.map((door) => ({ doorId: door.id })),
    });
    await change([lobby]);
    const refused = await save(page, slow);
    await slow.getByText(f.errors['counting-door-not-in-level']).waitFor();
    check('a door that has left the level meanwhile is refused with its reason', refused.status !== 200 && sameIds(refused.doorIds, [yard.id]));
    await change([lobby, yard]);
    const { status } = await save(page, slow);
    check('and saved once the level has it again', status === 200 && sameIds((await saved(second, changing)).doorIds, [yard.id]));

    await page.route(DOORS_CALL, (route) => route.abort());
    const failed = await openEdit(page, second, changing);
    await failed.getByText(c.loadError).waitFor();
    check('doors that cannot be read: a warning, the saved door keeps its name', (await doorsText(failed)).startsWith(doorName(yard)) && JSON.stringify(await doorOptions(failed)) === JSON.stringify([doorName(yard)]));
    const kept = await save(page, failed);
    check('and the save keeps it', kept.status === 200 && sameIds(kept.doorIds, [yard.id]) && sameIds((await saved(second, changing)).doorIds, [yard.id]));
    await page.unroute(DOORS_CALL);
  });

  await section('grid', async () => {
    await openPage(page);
    const row = savedRow(page, second, changing);
    await row.waitFor();
    const headers = (await page.locator('thead tr.grid-view-headings th').allInnerTexts()).map((text) => text.trim());
    const cellOf = async (header) => (await row.locator('td').nth(headers.findIndex((text) => text.startsWith(header))).innerText()).trim();
    check('the count, the kind and the doors are columns', await cellOf(f.fields.attendanceCount) === '2' && await cellOf(c.ioType) === c.ioTypes[1] && (await cellOf(c.doors)).includes(yard.title),
      `${await cellOf(c.ioType)} | ${await cellOf(c.doors)}`);
    const plain = savedRow(page, first, residents);
    check('an access without a count has no kind and no door', (await plain.locator('td').allInnerTexts()).filter((text) => text.trim() === '—').length >= 3);
    const kindFilter = fill(t.gridView.filterColumn, { column: c.ioType });
    check('the kind is a list filter', JSON.stringify(await filterOptionTexts(page, kindFilter)) === JSON.stringify([c.ioTypes[1], c.ioTypes[2], c.ioTypes[3]]));
    await setFilterValues(page, kindFilter, [2, 3]);
    await row.waitFor({ state: 'detached' });
    await setFilterValues(page, kindFilter, [1]);
    await row.waitFor();
    check('the kind filters the rows', await savedRow(page, first, residents).count() === 0);
    await setFilterValues(page, kindFilter, []);
    const doorFilter = page.getByLabel(fill(t.gridView.filterColumn, { column: c.doors }), { exact: true });
    const loaded = page.waitForResponse((response) => response.url().includes(`${TEMP_ACCESS}/GridViewData`) && decodeURIComponent(response.url().replaceAll('+', ' ')).includes(yard.title));
    await doorFilter.fill(yard.title);
    await doorFilter.press('Enter');
    await loaded;
    await savedRow(page, first, residents).waitFor({ state: 'detached' });
    check('the doors filter the rows by title', await row.isVisible());
    await shot('temp-access-grid-fa');
  });

  await section('a small screen', async () => {
    await page.setViewportSize({ width: 1366, height: 650 });
    const dialog = await openAdd(page);
    await chooseLevel(dialog, twoBoards);
    await dialog.locator(COUNT).fill('5');
    await waitForDoors(dialog);
    const box = await saveButton(dialog).boundingBox();
    check('1366x650: the save button stays in view', box.y + box.height <= 650, JSON.stringify(box));
    await dialog.locator(DOORS).scrollIntoViewIfNeeded();
    await shot('temp-access-form-1366');
  });
  check('no page error', pageErrors.length === 0, pageErrors.join(' | '));
  await close();

  await Promise.all([
    ...[['en', 'en-US', 'dark', 1440], ['ar', 'ar-SA', 'light', 390]].map(([language, locale, colorScheme, width]) =>
      section(`${language} ${width}`, async () => {
        const texts = locales[language];
        const session = await openSession({ locale, colorScheme });
        session.page.setDefaultTimeout(15000);
        await session.page.evaluate((code) => localStorage.setItem('guardian.language', code), language);
        await session.page.setViewportSize({ width, height: 900 });
        const dialog = await openAdd(session.page, texts);
        await chooseLevel(dialog, twoBoards);
        await dialog.locator(COUNT).fill('5');
        await chooseDoors(dialog, [doorName(yard), doorName(gate, otherBoard.title)]);
        check(`${language} ${width}: the texts are in the language and nothing is wider than the form`, await dialog.getByText(texts.countingDoors.severalBoardsHint).isVisible()
          && await selectedLabel(dialog, KIND) === texts.countingDoors.ioTypes[1] && await fitsSideways(dialog) && await fitsSideways(session.page.locator('html')));
        await dialog.locator(DOORS).scrollIntoViewIfNeeded();
        await session.shot(`temp-access-form-${language}-${colorScheme}-${width}`);
        await session.close();
      })),
    ...(process.env.GUARDIAN_UI_TEMP_USER ? [section('a user with only this menu', async () => {
      const session = await openSession({ user: process.env.GUARDIAN_UI_TEMP_USER, password: process.env.GUARDIAN_UI_TEMP_PASSWORD });
      session.page.setDefaultTimeout(15000);
      const dialog = await openAdd(session.page);
      await chooseLevel(dialog, wholeSite);
      await dialog.locator(COUNT).fill('4');
      check('he reads the levels, the calendars and the doors of the level', JSON.stringify(await doorOptions(dialog)) === JSON.stringify([optionName(lobby), optionName(yard)])
        && (await optionTexts(dialog, '#tempAccessPersonCalendar')).includes(world.calendar.title));
      await choosePeople(session.page, t, dialog.locator('#tempAccessPersonPerson'), f.fields.person, [second]);
      await dialog.locator('#tempAccessPersonDescription').fill(`${prefix} سه`);
      await chooseDoors(dialog, [doorName(lobby)]);
      const { status } = await save(session.page, dialog);
      check('and saves an access with a count', status === 200 && sameIds((await saved(second, wholeSite)).doorIds, [lobby.id]), status);
      await session.close();
    })] : []),
    ...(process.env.GUARDIAN_UI_VIEW_USER ? [section('a view-only user', async () => {
      const session = await openSession({ user: process.env.GUARDIAN_UI_VIEW_USER, password: process.env.GUARDIAN_UI_VIEW_PASSWORD });
      session.page.setDefaultTimeout(15000);
      await openPage(session.page);
      await session.page.getByRole('heading', { name: f.title }).waitFor();
      await savedRow(session.page, second, changing).waitFor();
      check('he sees the rows and no add, edit or delete button', await session.page.getByRole('button', { name: f.addButton }).count() === 0
        && await savedRow(session.page, second, changing).getByRole('button').count() === 0);
      await session.close();
    })] : []),
  ]);
} finally {
  await world.cleanup();
}
finish();
