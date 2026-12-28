// Live check of the access group form: the rules (level + calendar), the «طبقات آسانسور» tab, which is there while one of the
// levels has an elevator door, and the «اعضا» tab, where the people of the group are chosen on the person grid; cars are not part
// of a group. Test data: access-world.mjs (made and deleted through the API; the first two active people of the database are put in
// the test group and leave it when it is deleted). One elevator, with the reader of its door, stands in the first building that is not a
// test building.
// Needs GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD (admin), GUARDIAN_UI_GROUP_USER / _PASSWORD (write on the access groups menu only; sees
// that first building and not the ones the check makes), GUARDIAN_API_URL and GUARDIAN_UI_URL.
// node tools/ui-check/access-group-form.mjs
import { BASE_URL, openSession } from './session.mjs';
import { createResults, createWorld, fill, fitsSideways, gridRow, locales, openTab, sameIds, selectedTab, signIn } from './access-world.mjs';
import { choosePeople } from './person-picker-helpers.mjs';
import { chooseOption, optionTexts } from './searchable-select.mjs';

const { check, section, finish } = createResults();
const world = await createWorld('Group');
const { api, prefix } = world;
const GROUP_URL = '/api/core/GuardianControllerAccessGroup';
const groupTitle = `${prefix} کارکنان`;
const people = world.people.slice(0, 3).map((person) => ({ ...person, first: person.firstName, last: person.lastName }));
const groupByTitle = async (title) => {
  const row = (await api(`${GROUP_URL}/GridViewData?C=&S=&P=1&I=100000`)).rows.find(({ Title }) => Title === title);
  return row && api(`${GROUP_URL}/GetById/${row.Id}`);
};
const memberIds = (group) => group.accessGroupPersonsFullInfo.map(({ personId }) => personId);

async function openGroups(page) {
  await page.goto(`${BASE_URL}/access-groups`, { waitUntil: 'commit' });
  await page.locator('.grid-view-headings').first().waitFor();
}
async function openGroup(page, t, title) {
  await openGroups(page);
  await gridRow(page, title).locator('button').nth(1).click();
  const dialog = page.getByRole('dialog', { name: `${t.accessGroups.editTitle} - ${title}` });
  await dialog.waitFor();
  return dialog;
}
async function saveAndRead(page, dialog, t) {
  const answered = page.waitForResponse((response) => response.url().includes(`${GROUP_URL}/Save/`));
  await dialog.getByRole('button', { name: t.accessGroups.save, exact: true }).click();
  const response = await answered;
  return { status: response.status(), body: response.request().postDataJSON() };
}
const t = locales.fa;
const tabs = t.accessGroups.tabs;

// ---------- elevators: two in the test building, one in a building of the database ----------
const lift = await world.addElevator('آسانسور', [1, -1, 0], { alwaysFree: [0] });
const cargo = await world.addElevator('باربر', [0, 1]);
const publicBuilding = (await api('/api/core/Building/Search', { filter: {} })).find((building) => !building.title.startsWith('PW '));
const shared = await world.addElevator('مشترک', [0, 1], { inBuildingId: publicBuilding.id });
const elevatorDoor = (number, elevator) => world.addDoor(number, `درب ${elevator.title}`, { doorUsage: 2, elevatorId: elevator.id });
const liftLevel = await world.addLevel('آسانسور', [world.lobby, await elevatorDoor(3, lift)]);
const cargoDoor = await elevatorDoor(4, cargo);
const cargoLevel = await world.addLevel('باربر', [cargoDoor]);
const otherBoard = await world.addBoard('برد دوم');
const sharedLevel = await world.addLevel('مشترک', [await world.addDoor(1, 'درب مشترک', {
  deviceId: otherBoard.id, doorUsage: 2, elevatorId: shared.id, readerPlace: { buildingId: publicBuilding.id, buildingFloorId: null },
})]);
const floorId = (elevator, number) => elevator.elevatorFloors.find((floor) => floor.actualFloorNumber === number).id;
const names = (...elevators) => elevators.map((elevator) => `«${elevator.title}»`).join('، ');
const floorIds = (group) => group.accessGroupElevatorFloorsFullInfo.map(({ elevatorFloorId }) => elevatorFloorId);
const sentFloors = (saved) => saved.body.accessGroupElevatorFloors.map(({ elevatorFloorId }) => elevatorFloorId);

const FLOORS = '#accessGroupElevatorFloors';
const floorBox = (dialog, id) => dialog.locator(`${FLOORS} [data-tree-node="${id}"] input[type=checkbox]`).first();
const tickedFloors = (dialog) => dialog.locator(`${FLOORS} li[data-tree-node]`).evaluateAll((items) => items
  .filter((item) => !item.dataset.treeNode.startsWith('elevator-') && item.querySelector('input').checked).map((item) => item.dataset.treeNode));
const shownElevators = (dialog) => dialog.locator(`${FLOORS} li[data-tree-node^=elevator-]`).evaluateAll((items) => items.map((item) => item.dataset.treeNode.replace('elevator-', '')));
const tabNames = (dialog) => dialog.getByRole('tab').allInnerTexts();
const levelField = (dialog, index = 0) => dialog.locator(`button[aria-label="${t.accessGroups.fields.accessLevel}"]`).nth(index);
const calendarField = (dialog, index = 0) => dialog.locator(`button[aria-label="${t.accessGroups.fields.calendar}"]`).nth(index);
const chooseLevel = async (dialog, level, index = 0) => {
  await openTab(dialog, tabs.rules);
  await chooseOption(dialog, levelField(dialog, index), { label: level.title });
};
const floorsTab = (dialog) => dialog.getByRole('tab', { name: tabs.elevatorFloors, exact: true });
const chips = (dialog, person) => dialog.locator('[role=tabpanel]:not([hidden])').getByText(person.last, { exact: false });

try {
  const { page, shot, close } = await openSession();
  page.setDefaultTimeout(8000);
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));

  await section('add a group with people', async () => {
    await openGroups(page);
    const headers = (await page.locator('thead tr.grid-view-headings th').allInnerTexts()).map((text) => text.trim());
    check('grid: no column of cars', !headers.some((text) => text.includes('خودرو')), headers.join(' | '));
    await page.getByRole('button', { name: t.accessGroups.addButton }).click();
    const dialog = page.getByRole('dialog', { name: t.accessGroups.addTitle });
    await dialog.waitFor();
    check('add: the tabs are the group, its rules and its members',
      JSON.stringify(await dialog.getByRole('tab').allInnerTexts()) === JSON.stringify([tabs.identity, tabs.rules, tabs.members]));
    await page.waitForFunction(() => document.querySelector('#accessGroupNumber')?.value !== '');
    await dialog.locator('#accessGroupTitle').fill(groupTitle);

    await openTab(dialog, tabs.rules);
    const level = dialog.getByRole('button', { name: t.accessGroups.fields.accessLevel }).or(dialog.locator(`[aria-label="${t.accessGroups.fields.accessLevel}"]`)).first();
    const calendar = dialog.locator(`[aria-label="${t.accessGroups.fields.calendar}"]`).first();
    check('add: the levels are listed', (await optionTexts(dialog, level)).includes(world.wholeSite.title));
    await chooseOption(dialog, level, { label: world.wholeSite.title });
    await chooseOption(dialog, calendar, { label: world.calendar.title });
    await shot('access-group-rules');

    await openTab(dialog, tabs.members);
    check('add: nothing about cars on the members tab', !(await dialog.locator('[role=tabpanel]:not([hidden])').innerText()).includes('خودرو'));
    await choosePeople(page, t, dialog.locator('#accessGroupPersons'), t.accessGroups.fields.persons, people.slice(0, 2));
    for (const person of people.slice(0, 2)) await chips(dialog, person).first().waitFor(); // the names are read after the choice
    check('add: the chosen people are named', await dialog.locator('[role=tabpanel]:not([hidden]) li').count() === 2);
    await shot('access-group-members');
    const saved = await saveAndRead(page, dialog, t);
    await dialog.waitFor({ state: 'detached' });
    const group = await groupByTitle(groupTitle);
    check('add: the group is saved with its rule and people', saved.status === 200 && sameIds(memberIds(group), people.slice(0, 2).map(({ id }) => id))
      && group.accessGroupAccessDataFullInfo[0].accessLevelId === world.wholeSite.id && group.accessGroupAccessDataFullInfo[0].calendarId === world.calendar.id,
    JSON.stringify(group).slice(0, 500));
    check('add: the request has no cars', !Object.keys(saved.body).some((key) => /car/i.test(key)), Object.keys(saved.body).join(','));
    check('grid: the number of its people', (await gridRow(page, groupTitle).innerText()).split(/\s+/).includes('2'), await gridRow(page, groupTitle).innerText());
  });

  await section('edit the people', async () => {
    const dialog = await openGroup(page, t, groupTitle);
    await openTab(dialog, tabs.members);
    await chips(dialog, people[1]).first().waitFor();
    // one more on the grid, where the present ones are ticked
    const picker = await choosePeople(page, t, dialog.locator('#accessGroupPersons'), t.accessGroups.fields.persons, [people[2]], { confirm: false });
    await shot('access-group-picker');
    await picker.getByRole('button', { name: t.common.confirmTitle, exact: true }).click();
    await picker.waitFor({ state: 'detached' });
    let saved = await saveAndRead(page, dialog, t);
    await dialog.waitFor({ state: 'detached' });
    check('edit: a third person is added to the two', saved.status === 200 && sameIds(memberIds(await groupByTitle(groupTitle)), people.map(({ id }) => id)));

    // one off with the cross of his chip
    await openGroup(page, t, groupTitle);
    await openTab(dialog, tabs.members);
    await chips(dialog, people[0]).first().waitFor();
    const chip = dialog.locator('[role=tabpanel]:not([hidden]) li').filter({ hasText: people[0].last });
    await chip.getByRole('button').click();
    saved = await saveAndRead(page, dialog, t);
    await dialog.waitFor({ state: 'detached' });
    check('edit: a person is taken out', saved.status === 200 && sameIds(memberIds(await groupByTitle(groupTitle)), people.slice(1).map(({ id }) => id)));
  });

  const refuseSave = (errorCodes) => page.route(`**${GROUP_URL}/Save/1`, (route) => route.fulfill({
    status: 500, contentType: 'application/json', headers: { 'access-control-allow-origin': new URL(BASE_URL).origin, 'access-control-allow-credentials': 'true' },
    body: JSON.stringify({ errorCodes }),
  }));
  const floorsHint = t.accessGroups.elevatorFloors;

  await section('elevator floors', async () => {
    let dialog = await openGroup(page, t, groupTitle);
    check('floors: no tab while no level has an elevator door', !(await tabNames(dialog)).includes(tabs.elevatorFloors));
    await chooseLevel(dialog, liftLevel);
    await floorsTab(dialog).waitFor();
    check('floors: the tab stands before the members', JSON.stringify(await tabNames(dialog)) === JSON.stringify([tabs.identity, tabs.rules, tabs.elevatorFloors, tabs.members]));
    check('floors: the rules name the elevator and the tab', await dialog.getByText(fill(floorsHint.rulesNote, { elevators: names(lift), tab: tabs.elevatorFloors })).isVisible());
    await shot('access-group-elevator-rules');
    await floorsTab(dialog).click();
    check('floors: the elevator of the level with its floors in floor order', sameIds(await shownElevators(dialog), [lift.id])
      && (await dialog.locator(`${FLOORS} li[data-tree-node]:not([data-tree-node^=elevator-]) label`).allInnerTexts()).map((text) => /\((-?\d+)\)/.exec(text)[1]).join() === '-1,0,1');
    check('floors: a hint while none is chosen', await dialog.getByText(fill(floorsHint.noFloor, { elevators: names(lift) })).isVisible());
    await shot('access-group-elevator-floors-empty');
    let saved = await saveAndRead(page, dialog, t);
    await dialog.waitFor({ state: 'detached' });
    check('floors: a group without a floor is saved too', saved.status === 200 && sentFloors(saved).length === 0 && floorIds(await groupByTitle(groupTitle)).length === 0);

    dialog = await openGroup(page, t, groupTitle);
    await floorsTab(dialog).click();
    await floorBox(dialog, floorId(lift, 0)).check();
    await floorBox(dialog, floorId(lift, 1)).check();
    check('floors: the hint goes', await dialog.getByText(fill(floorsHint.noFloor, { elevators: names(lift) })).count() === 0);
    await shot('access-group-elevator-floors');
    saved = await saveAndRead(page, dialog, t);
    await dialog.waitFor({ state: 'detached' });
    check('floors: saved, the always free one too', saved.status === 200 && sameIds(floorIds(await groupByTitle(groupTitle)), [floorId(lift, 0), floorId(lift, 1)]));

    dialog = await openGroup(page, t, groupTitle);
    await openTab(dialog, tabs.rules);
    await dialog.getByRole('button', { name: t.accessGroups.addRow }).click();
    await chooseOption(dialog, levelField(dialog, 1), { label: cargoLevel.title });
    await chooseOption(dialog, calendarField(dialog, 1), { label: world.calendar.title });
    await floorsTab(dialog).click();
    await dialog.locator(`${FLOORS} [data-tree-node="elevator-${cargo.id}"]`).waitFor();
    check('floors: a second elevator joins, the chosen floors stay', sameIds(await shownElevators(dialog), [lift.id, cargo.id]) && sameIds(await tickedFloors(dialog), [floorId(lift, 0), floorId(lift, 1)]));
    check('floors: the hint names only the elevator without a floor', await dialog.getByText(fill(floorsHint.noFloor, { elevators: names(cargo) })).isVisible());
    await floorBox(dialog, `elevator-${cargo.id}`).check();
    await floorBox(dialog, floorId(lift, 0)).uncheck();
    saved = await saveAndRead(page, dialog, t);
    await dialog.waitFor({ state: 'detached' });
    check('floors: of both elevators', saved.status === 200 && sameIds(floorIds(await groupByTitle(groupTitle)), [floorId(lift, 1), floorId(cargo, 0), floorId(cargo, 1)]));
  });

  await section('a level that is taken out', async () => {
    let dialog = await openGroup(page, t, groupTitle);
    await floorsTab(dialog).waitFor();
    await openTab(dialog, tabs.rules);
    const cargoRow = dialog.locator('tbody tr').filter({ has: page.locator('button', { hasText: cargoLevel.title }) });
    await cargoRow.getByRole('button', { name: t.common.delete, exact: true }).click();
    await dialog.getByText(fill(floorsHint.rulesNote, { elevators: names(lift), tab: tabs.elevatorFloors })).waitFor();
    let saved = await saveAndRead(page, dialog, t);
    await dialog.waitFor({ state: 'detached' });
    check('taken out: its elevator takes its floors along', saved.status === 200 && sameIds(floorIds(await groupByTitle(groupTitle)), [floorId(lift, 1)]));

    dialog = await openGroup(page, t, groupTitle);
    await floorsTab(dialog).waitFor();
    await chooseLevel(dialog, world.wholeSite);
    await floorsTab(dialog).waitFor({ state: 'detached' });
    await chooseLevel(dialog, liftLevel);
    await floorsTab(dialog).click();
    check('put back before the save: its floors are still chosen', sameIds(await tickedFloors(dialog), [floorId(lift, 1)]));
    // The tab is opened while the doors of the new level are still being read, and it goes with their answer.
    let answerDoors;
    const isAsked = new Promise((asked) => {
      page.route('**/api/core/GuardianControllerAccessLevel/GetDoors/**', async (route) => {
        await new Promise((answer) => {
          answerDoors = answer;
          asked();
        });
        await route.continue();
      });
    });
    await chooseLevel(dialog, world.wholeSite);
    await isAsked;
    await floorsTab(dialog).click();
    answerDoors();
    await floorsTab(dialog).waitFor({ state: 'detached' });
    check('the open tab goes: the first one takes its place', await selectedTab(dialog) === tabs.identity && await dialog.locator('#accessGroupTitle').isVisible());
    await page.unroute('**/api/core/GuardianControllerAccessLevel/GetDoors/**');
    saved = await saveAndRead(page, dialog, t);
    await dialog.waitFor({ state: 'detached' });
    check('no elevator any more: no floors', saved.status === 200 && floorIds(await groupByTitle(groupTitle)).length === 0);
  });

  await section('doors that cannot be read', async () => {
    const group = await groupByTitle(groupTitle);
    await api(`${GROUP_URL}/Save/1`, { ...group, accessGroupAccessData: [{ accessLevelId: liftLevel.id, calendarId: world.calendar.id }], accessGroupPersons: null,
      accessGroupElevatorFloors: [{ elevatorFloorId: floorId(lift, -1) }] });
    await page.route('**/api/core/GuardianControllerAccessLevel/GetDoors/**', (route) => route.abort());
    let dialog = await openGroup(page, t, groupTitle);
    await openTab(dialog, tabs.rules);
    await dialog.getByText(floorsHint.loadError).waitFor();
    await shot('access-group-elevator-error');
    let saved = await saveAndRead(page, dialog, t);
    await dialog.waitFor({ state: 'detached' });
    check('not read: a save leaves the floors as they are', saved.status === 200 && sameIds(floorIds(await groupByTitle(groupTitle)), [floorId(lift, -1)]));
    dialog = await openGroup(page, t, groupTitle);
    await openTab(dialog, tabs.rules);
    await dialog.getByText(floorsHint.loadError).waitFor();
    await page.unroute('**/api/core/GuardianControllerAccessLevel/GetDoors/**');
    await dialog.getByRole('button', { name: t.elevators.retry, exact: true }).click();
    await floorsTab(dialog).click();
    check('the retry reads them', sameIds(await tickedFloors(dialog), [floorId(lift, -1)]) && await dialog.getByText(floorsHint.loadError).count() === 0);

    await refuseSave([33500]);
    await openTab(dialog, tabs.identity);
    saved = await saveAndRead(page, dialog, t);
    await dialog.getByText(t.accessGroups.errors['elevator-floor-not-found']).waitFor();
    check('error 33500: its message, on the floors tab', saved.status === 500 && await selectedTab(dialog) === tabs.elevatorFloors);
    await page.unroute(`**${GROUP_URL}/Save/1`);
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'detached' });
  });

  await section('errors', async () => {
    const dialog = await openGroup(page, t, groupTitle);
    await openTab(dialog, tabs.members);
    await refuseSave([6001]);
    await openTab(dialog, tabs.identity);
    await dialog.getByRole('button', { name: t.accessGroups.save, exact: true }).click();
    await dialog.getByText(t.accessGroups.errors['person-invalid']).waitFor();
    check('error 6001: its message, on the members tab', await selectedTab(dialog) === tabs.members);
    await page.unroute(`**${GROUP_URL}/Save/1`);
    await page.keyboard.press('Escape');
  });

  await section('delete', async () => {
    await openGroups(page);
    await gridRow(page, groupTitle).locator('button').nth(2).click();
    const confirm = page.getByRole('dialog').last();
    const answered = page.waitForResponse((response) => response.url().includes(`${GROUP_URL}/Delete/`));
    await confirm.getByRole('button', { name: t.common.delete }).or(confirm.getByRole('button', { name: t.common.confirmTitle })).first().click();
    check('delete: the group with its people is deleted', (await answered).status() === 200 && !await groupByTitle(groupTitle));
  });
  check('no page error', pageErrors.length === 0, pageErrors.join(' | '));
  await close();

  await section('a user who does not see every elevator', async () => {
    const limited = await signIn(process.env.GUARDIAN_UI_GROUP_USER, process.env.GUARDIAN_UI_GROUP_PASSWORD);
    const visible = (await limited('/api/core/Elevator/GetAll')).map(({ id }) => id);
    check('he sees the elevator of the public building only', visible.includes(shared.id) && !visible.includes(lift.id) && !visible.includes(cargo.id), `${publicBuilding.title}: ${visible.length}`);
    const title = `${prefix} مشترک`;
    await world.addGroup('مشترک', [liftLevel, sharedLevel], { accessGroupElevatorFloors: [lift, shared].map((elevator) => ({ elevatorFloorId: floorId(elevator, 0) })) });
    const session = await openSession({ user: process.env.GUARDIAN_UI_GROUP_USER, password: process.env.GUARDIAN_UI_GROUP_PASSWORD });
    session.page.setDefaultTimeout(8000);
    const forbidden = [];
    session.page.on('response', (response) => response.status() === 403 && forbidden.push(new URL(response.url()).pathname));
    const dialog = await openGroup(session.page, t, title);
    await floorsTab(dialog).click();
    check('the tab shows only that elevator with its chosen floor', sameIds(await shownElevators(dialog), [shared.id]) && sameIds(await tickedFloors(dialog), [floorId(shared, 0)]));
    await floorBox(dialog, floorId(shared, 1)).check();
    const saved = await saveAndRead(session.page, dialog, t);
    check('his save keeps the floor he does not see', saved.status === 200 && sameIds(floorIds(await groupByTitle(title)), [floorId(lift, 0), floorId(shared, 0), floorId(shared, 1)]), JSON.stringify(floorIds(await groupByTitle(title))));
    check('nothing the form reads is refused', forbidden.length === 0, forbidden.join());
    await session.close();
  });

  await world.addGroup('زبان ها', [liftLevel], { accessGroupElevatorFloors: [{ elevatorFloorId: floorId(lift, 1) }] });
  await Promise.all([['en', 'en-US', 'dark', 1440], ['ar', 'ar-SA', 'light', 390]].map(([language, locale, colorScheme, width]) =>
    section(`${language} ${width}`, async () => {
      const session = await openSession({ locale, colorScheme });
      session.page.setDefaultTimeout(15000);
      await session.page.evaluate((code) => localStorage.setItem('guardian.language', code), language);
      await session.page.setViewportSize({ width, height: 900 });
      const texts = locales[language];
      await openGroups(session.page);
      await session.page.getByRole('button', { name: texts.accessGroups.addButton }).click();
      const dialog = session.page.getByRole('dialog', { name: texts.accessGroups.addTitle });
      await openTab(dialog, texts.accessGroups.tabs.members);
      check(`${language} ${width}: the form fits`, await fitsSideways(dialog));
      await session.shot(`access-group-${language}-${colorScheme}-${width}-members`);
      await session.page.keyboard.press('Escape');
      const edit = await openGroup(session.page, texts, `${prefix} زبان ها`);
      for (const tab of ['rules', 'elevatorFloors']) {
        await openTab(edit, texts.accessGroups.tabs[tab]);
        check(`${language} ${width}: the tab ${tab} fits`, await fitsSideways(edit) && await fitsSideways(edit.locator('[role=tabpanel]:not([hidden])')));
        await session.shot(`access-group-${language}-${colorScheme}-${width}-${tab}`);
      }
      await session.close();
    })));
} finally {
  await world.cleanup();
}
finish();
