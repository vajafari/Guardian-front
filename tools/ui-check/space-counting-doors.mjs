// Live check of the counting doors of a space: the traffic count of its memberships is taken on doors of its access level.
// - the space form: the section «شمارش تردد عضویت» is there for a membership space only (or one that has doors), its doors come
//   from the chosen level, another level drops the others, no level has none; doors that come late, fail or leave the level;
// - the view dialog; the membership settings: a plan with a traffic count needs a counting door (39016);
// - the access level form does not take a counting door away from a space (36262), by its doors or by its spaces;
// - a user with only the building menu, a view-only user, en (dark) and ar (390 px).
// Test data: access-world.mjs (made and deleted through the API).
// Needs GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD (admin), optional GUARDIAN_UI_URL / GUARDIAN_API_URL. With GUARDIAN_UI_BUILDING_USER /
// GUARDIAN_UI_BUILDING_PASSWORD (a user who has only the building menu) and GUARDIAN_UI_VIEW_USER / GUARDIAN_UI_VIEW_PASSWORD (a
// view-only user) those parts run too.
// node tools/ui-check/space-counting-doors.mjs
import { BASE_URL, openSession } from './session.mjs';
import { createResults, createWorld, filterGrid, fitsSideways, gridRow, locales, openTab, sameIds } from './access-world.mjs';
import * as doorsField from './counting-door-helpers.mjs';
import { chooseOption, selectedValue, waitForOptions } from './searchable-select.mjs';

const { check, section, finish } = createResults();
const world = await createWorld('SpaceCount');
const { api, prefix, lobby, yard, residents, wholeSite } = world;
const SPACE = '/api/core/BuildingSpace';
const DOORS_CALL = '**/GuardianControllerAccessLevel/GetDoors/**';
const LEVEL = '#spaceAccessLevel';
const DOORS = '#spaceCountingDoors';
const KIND = '#spaceCountingIoType';
const NATURE_COMMON = 2;
const doorName = (door) => doorsField.doorName(door, world.boardTitle);
const oneLine = (text) => text.replace(/\s+/g, ' ').trim();
const saveButton = (dialog) => dialog.locator('button[type=submit]');

const stored = async (number) => {
  const space = await api(`${SPACE}/GetById/${(await world.spaceOf(number)).id}`);
  return { ...space, doorIds: space.buildingSpaceCountingDoorsFullInfo.map((door) => door.doorId) };
};
/** Changes fields of a space through the API; the others stay as they are. */
const change = async (number, fields) => {
  const { buildingSpaceElevatorFloorsFullInfo: _floors, buildingSpaceCountingDoorsFullInfo: _doors, doorIds: _doorIds, ...space } = await stored(number);
  await api(`${SPACE}/Update`, { ...space, buildingSpaceElevatorFloors: null, buildingSpaceCountingDoors: null, ...fields });
};
const asDoors = (...doors) => doors.map((door) => ({ doorId: door.id }));

async function openSpaces(page, t, title) {
  await page.goto(`${BASE_URL}/building-spaces`, { waitUntil: 'commit' });
  await filterGrid(page, t, t.buildingSpaces.fields.title, title, '/BuildingSpace/GridView');
  return gridRow(page, title);
}
/** Opens the form of a saved space on the tab «دسترسی». */
async function openEdit(page, title, t = locales.fa) {
  const row = await openSpaces(page, t, title);
  const read = page.waitForResponse((response) => response.url().includes(`${SPACE}/GetById/`));
  await row.getByRole('button', { name: t.buildingSpaces.editTitle }).click();
  await read;
  const dialog = page.getByRole('dialog', { name: `${t.buildingSpaces.editTitle} - ${title}` });
  await openTab(dialog, t.buildingSpaces.formSections.access);
  await waitForOptions(dialog, LEVEL, 2);
  return dialog;
}
const membershipBox = (dialog, t) => dialog.getByLabel(t.buildingSpaces.fields.isMembershipEnabled, { exact: true });
async function save(page, dialog) {
  const answered = page.waitForResponse((response) => /\/BuildingSpace\/(Add|Update)/.test(response.url()));
  await saveButton(dialog).click();
  const response = await answered;
  if (response.status() === 200) await dialog.waitFor({ state: 'detached' });
  const body = response.request().postDataJSON();
  return { status: response.status(), body, doorIds: body.buildingSpaceCountingDoors.map((door) => door.doorId) };
}

try {
  const t = locales.fa;
  const b = t.buildingSpaces;
  const c = t.countingDoors;
  const { page, shot, close } = await openSession();
  page.setDefaultTimeout(8000);
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  const sectionTitle = (dialog) => dialog.locator('legend', { hasText: b.formSections.counting });

  await section('a new space', async () => {
    await page.goto(`${BASE_URL}/building-spaces`, { waitUntil: 'commit' });
    await page.getByRole('button', { name: b.addButton }).click();
    const dialog = page.getByRole('dialog', { name: b.addTitle });
    const title = `${prefix} استخر`;
    await dialog.locator('#spaceTitle').fill(title);
    await dialog.locator('#spaceNumber').fill('M1');
    await openTab(dialog, b.formSections.access);
    const exclusive = await sectionTitle(dialog).count();
    await openTab(dialog, b.formSections.details);
    await chooseOption(dialog, '#spaceNature', { value: String(NATURE_COMMON) });
    await openTab(dialog, b.formSections.access);
    check('an exclusive space and a shared one without membership have no counting section', exclusive === 0 && await sectionTitle(dialog).count() === 0);
    await openTab(dialog, b.formSections.details);
    await membershipBox(dialog, t).check();
    await openTab(dialog, b.formSections.placement);
    await waitForOptions(dialog, '#spaceBuilding', 1);
    await chooseOption(dialog, '#spaceBuilding', { label: world.buildingTitle });
    await openTab(dialog, b.formSections.access);
    await sectionTitle(dialog).waitFor();
    check('a membership space has it; without a level the doors field asks for the level', await dialog.locator(DOORS).isDisabled()
      && await doorsField.doorsText(dialog, DOORS) === c.chooseLevelFirst && await dialog.getByText(b.countingHint).isVisible(), await doorsField.doorsText(dialog, DOORS));
    await waitForOptions(dialog, LEVEL, 2);
    await chooseOption(dialog, LEVEL, { value: residents.id });
    await doorsField.waitForDoors(dialog, DOORS);
    check('the only door of a level is offered, not taken by itself', await doorsField.chosenDoorCount(dialog, DOORS) === 0
      && JSON.stringify(await doorsField.doorOptions(dialog, DOORS)) === JSON.stringify([doorsField.optionName(lobby, world.boardTitle, c)]));
    await chooseOption(dialog, LEVEL, { value: wholeSite.id });
    await doorsField.waitForDoors(dialog, DOORS);
    await doorsField.chooseDoors(dialog, DOORS, [doorName(lobby), doorName(yard)]);
    await chooseOption(dialog, KIND, { value: '3' });
    await shot('space-counting-form-fa');
    const { status, body, doorIds } = await save(page, dialog);
    const space = await stored('M1');
    check('saved with the doors and the kind', status === 200 && body.countingIoType === 3 && sameIds(doorIds, [lobby.id, yard.id])
      && space.countingIoType === 3 && sameIds(space.doorIds, [lobby.id, yard.id]), JSON.stringify(space.doorIds));
  });

  await section('an existing space', async () => {
    const title = `${prefix} استخر`;
    const dialog = await openEdit(page, title);
    await doorsField.waitForDoors(dialog, DOORS);
    check('it opens with its doors and its kind', await doorsField.chosenDoorCount(dialog, DOORS) === 2 && await selectedValue(dialog, KIND) === '3');
    await chooseOption(dialog, LEVEL, { value: residents.id });
    await doorsField.waitForDoorCount(dialog, DOORS, 1);
    check('another level drops the door it does not have', (await doorsField.doorsText(dialog, DOORS)).startsWith(doorName(lobby)));
    const moved = await save(page, dialog);
    let space = await stored('M1');
    check('and is saved with the other one', moved.status === 200 && space.accessLevelId === residents.id && sameIds(space.doorIds, [lobby.id]) && space.countingIoType === 3, JSON.stringify(space.doorIds));

    const off = await openEdit(page, title);
    await openTab(off, b.formSections.details);
    await membershipBox(off, t).uncheck();
    await openTab(off, b.formSections.access);
    check('turning the membership off leaves the section, because its doors are kept', await sectionTitle(off).isVisible() && await doorsField.chosenDoorCount(off, DOORS) === 1);
    await doorsField.waitForDoors(off, DOORS);
    const { status } = await save(page, off);
    space = await stored('M1');
    check('saved without membership and with its door', status === 200 && !space.isMembershipEnabled && sameIds(space.doorIds, [lobby.id]), JSON.stringify(space.doorIds));

    const none = await openEdit(page, title);
    await chooseOption(none, LEVEL, { value: '' });
    await doorsField.waitForDoorCount(none, DOORS, 0);
    check('without a level there is no counting door', await none.locator(DOORS).isDisabled() && await doorsField.doorsText(none, DOORS) === c.chooseLevelFirst);
    const cleared = await save(page, none);
    space = await stored('M1');
    check('saved without doors and without a kind', cleared.status === 200 && space.accessLevelId === null && space.doorIds.length === 0 && space.countingIoType === null, JSON.stringify([space.doorIds, space.countingIoType]));
    const again = await openEdit(page, title);
    check('and the section is gone', await sectionTitle(again).count() === 0);
    await page.keyboard.press('Escape');
    await again.waitFor({ state: 'detached' });
  });

  const gym = await world.spaceOf('G1');
  await section('membership settings', async () => {
    await change('G1', { isMembershipEnabled: true, accessLevelId: wholeSite.id });
    const row = await openSpaces(page, t, gym.title);
    await row.getByRole('button').first().click();
    const dialog = page.getByRole('dialog').filter({ hasText: t.rsvSettings.title });
    await dialog.getByText(t.rsvSettings.membership.hint).waitFor();
    check('the hint says where the traffic count is taken', t.rsvSettings.membership.hint.includes(b.formSections.access));
    await dialog.getByRole('button', { name: t.rsvSettings.membership.addPlan }).click();
    const inputs = dialog.locator('tbody tr').last().locator('input:not([type=checkbox])');
    await inputs.nth(0).fill('ده جلسه');
    await inputs.nth(2).fill('10');
    const saveSettings = async () => {
      const answered = page.waitForResponse((response) => response.url().includes('/MembershipSetting/Save'));
      await dialog.getByRole('button', { name: t.rsvSettings.save, exact: true }).click();
      return (await answered).status();
    };
    const refused = await saveSettings();
    await dialog.getByText(t.rsvSettings.errors['plan-traffic-needs-counting-door']).waitFor();
    check('a plan with a traffic count is refused while the space has no counting door, with what to do', refused !== 200);
    await shot('space-counting-plan-refused');
    await change('G1', { buildingSpaceCountingDoors: asDoors(yard), countingIoType: 1 });
    const status = await saveSettings();
    await dialog.getByText(t.rsvSettings.saved).waitFor();
    check('and saved once it has one', status === 200 && (await api(`/api/rsv/MembershipSetting/GetByBuildingSpaceId/${gym.id}`)).membershipPlans[0].trafficCount === 10);
  });

  await section('view', async () => {
    const openView = async (title) => {
      const row = await openSpaces(page, t, title);
      const read = page.waitForResponse((response) => response.url().includes(`${SPACE}/GetById/`));
      await row.getByRole('button', { name: b.viewTitle }).click();
      await read;
      const dialog = page.getByRole('dialog', { name: b.viewTitle });
      await page.waitForTimeout(200);
      const text = oneLine(await dialog.innerText());
      return { text, closeView: async () => { await page.keyboard.press('Escape'); await dialog.waitFor({ state: 'detached' }); } };
    };
    const counted = await openView(gym.title);
    check('a membership space shows its counting doors and their kind', counted.text.includes(`${c.doors} ${doorName(yard)}`) && counted.text.includes(`${c.ioType} ${c.ioTypes[1]}`), counted.text.slice(0, 600));
    await shot('space-counting-view-fa');
    await counted.closeView();
    const plain = await openView((await world.spaceOf('C1')).title);
    check('a space without membership says nothing about counting', !plain.text.includes(c.doors), plain.text.slice(0, 600));
    await plain.closeView();
  });

  await section('the access level form', async () => {
    const openLevel = async (level) => {
      await page.goto(`${BASE_URL}/access-levels`, { waitUntil: 'commit' });
      const read = page.waitForResponse((response) => response.url().includes('/Building/Search'));
      await gridRow(page, level.title).locator('button').nth(1).click();
      await read;
      return page.getByRole('dialog', { name: `${t.accessLevels.editTitle} - ${level.title}` });
    };
    const refusedSave = async (dialog) => {
      const answered = page.waitForResponse((response) => response.url().includes('/GuardianControllerAccessLevel/Save/1'));
      await dialog.getByRole('button', { name: t.accessLevels.save, exact: true }).click();
      const response = await answered;
      await dialog.getByText(t.accessLevels.errors['removes-counting-door']).waitFor();
      return response.status() !== 200;
    };
    const placeBox = (dialog, id) => dialog.locator(`#accessLevelPlaces li[data-tree-node="${id}"] input[type=checkbox]`).first();

    const own = await openLevel(wholeSite);
    await own.locator('#accessLevelDoors').click();
    await own.locator('label', { hasText: doorName(yard) }).locator('input').uncheck();
    await own.locator('#accessLevelTitle').click();
    check('taking the counting door of its space off the level is refused with what to do', await refusedSave(own));
    await shot('space-counting-level-refused');
    await page.keyboard.press('Escape');
    await own.waitFor({ state: 'detached' });

    const left = await openLevel(wholeSite);
    await openTab(left, t.accessLevels.tabs.places);
    await placeBox(left, gym.id).uncheck();
    check('taking that space off the level is refused too', await refusedSave(left));
    await page.keyboard.press('Escape');
    await left.waitFor({ state: 'detached' });

    const other = await openLevel(residents);
    await openTab(other, t.accessLevels.tabs.places);
    await other.locator('#accessLevelPlaces').locator('input[type=text], input[type=search]').first().fill(gym.title);
    await placeBox(other, gym.id).check();
    check('and moving it to a level that does not have the door', await refusedSave(other) && (await stored('G1')).accessLevelId === wholeSite.id);
    await page.keyboard.press('Escape');
    await other.waitFor({ state: 'detached' });
  });

  await section('doors that come late, fail or leave the level', async () => {
    const changing = await world.addLevel('در حال تغییر', [lobby, yard]);
    const setLevelDoors = (doors) => api('/api/core/GuardianControllerAccessLevel/Save/1', {
      id: changing.id, accessLevelNumber: changing.accessLevelNumber, title: changing.title, isActive: true, accessLevelDoors: asDoors(...doors),
    });
    await page.route(DOORS_CALL, async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 1500));
      await route.continue();
    });
    const slow = await openEdit(page, gym.title);
    await doorsField.waitForDoors(slow, DOORS);
    await chooseOption(slow, LEVEL, { value: changing.id });
    check('while the doors are read the saved ones stay named and the save waits', (await doorsField.doorsText(slow, DOORS)).startsWith(doorName(yard))
      && await slow.locator(DOORS).isDisabled() && await doorsField.isOff(saveButton(slow)), await doorsField.doorsText(slow, DOORS));
    await doorsField.waitForDoors(slow, DOORS);
    await page.unroute(DOORS_CALL);
    await setLevelDoors([lobby]);
    const refused = await save(page, slow);
    await slow.getByText(b.errors['counting-door-not-in-level']).waitFor();
    check('a door that has left the level meanwhile is refused with its reason', refused.status !== 200 && (await stored('G1')).accessLevelId === wholeSite.id);
    await page.keyboard.press('Escape');
    await slow.waitFor({ state: 'detached' });

    await page.route(DOORS_CALL, (route) => route.abort());
    const failed = await openEdit(page, gym.title);
    await failed.getByText(c.loadError).waitFor();
    const kept = await save(page, failed);
    check('doors that cannot be read: a warning, and the save keeps the saved door', kept.status === 200 && sameIds((await stored('G1')).doorIds, [yard.id]));
    await page.unroute(DOORS_CALL);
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
        const dialog = await openEdit(session.page, gym.title, texts);
        await doorsField.waitForDoors(dialog, DOORS);
        check(`${language} ${width}: the section in the language, nothing wider than the form`, await dialog.locator('legend', { hasText: texts.buildingSpaces.formSections.counting }).isVisible()
          && await dialog.getByText(texts.countingDoors.ioTypeHint).isVisible() && await fitsSideways(dialog) && await fitsSideways(session.page.locator('html')));
        await dialog.locator(KIND).scrollIntoViewIfNeeded();
        await session.shot(`space-counting-${language}-${colorScheme}-${width}`);
        await session.close();
      })),
    ...(process.env.GUARDIAN_UI_VIEW_USER ? [section('a view-only user', async () => {
      const session = await openSession({ user: process.env.GUARDIAN_UI_VIEW_USER, password: process.env.GUARDIAN_UI_VIEW_PASSWORD });
      session.page.setDefaultTimeout(15000);
      const row = await openSpaces(session.page, t, gym.title);
      await row.getByRole('button', { name: b.viewTitle }).click();
      const dialog = session.page.getByRole('dialog', { name: b.viewTitle });
      await dialog.getByText(doorName(yard)).waitFor();
      check('he sees the counting doors in the view and has no edit button', await row.getByRole('button', { name: b.editTitle }).count() === 0);
      await session.close();
    })] : []),
  ]);
  if (process.env.GUARDIAN_UI_BUILDING_USER) {
    await section('a user with only the building menu', async () => {
      const session = await openSession({ user: process.env.GUARDIAN_UI_BUILDING_USER, password: process.env.GUARDIAN_UI_BUILDING_PASSWORD });
      session.page.setDefaultTimeout(15000);
      const dialog = await openEdit(session.page, gym.title);
      await doorsField.waitForDoors(dialog, DOORS);
      await doorsField.chooseDoors(dialog, DOORS, [doorName(lobby), doorName(yard)]);
      const { status } = await save(session.page, dialog);
      check('he reads the doors of the level and saves the counting doors', status === 200 && sameIds((await stored('G1')).doorIds, [lobby.id, yard.id]), status);
      await session.close();
    });
  }
} finally {
  await world.cleanup();
}
finish();
