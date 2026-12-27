// Live check of the default elevator floors of a space (utils/spaceDefaultAccess, the note on the elevator tab of the space
// form): a parking and a storage room get their own floor in the elevators of their building.
// - a new space holds them as soon as its building and floor are chosen and follows the building, floor and type until its
//   floors are changed by hand; the save sends exactly them and gives no access level by itself;
// - an existing space keeps its floors; the button of the note adds the default to them;
// - a type without such a rule gets nothing; elevators that cannot be read or come late; en (dark), ar, 360 px.
// Test data: access-world.mjs (made and deleted through the API).
// Needs GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD (admin), optional GUARDIAN_UI_URL / GUARDIAN_API_URL.
// node tools/ui-check/space-default-access.mjs
import { BASE_URL, openSession } from './session.mjs';
import { createResults, createWorld, fill, filterGrid, fitsSideways, gridRow, locales, openTab, sameIds } from './access-world.mjs';
import { chooseOption, selectedLabel, waitForOptions } from './searchable-select.mjs';

const { check, section, finish } = createResults();
const world = await createWorld('DefFloor');
const { api, prefix } = world;
const STORAGE = '2';
const COMMERCIAL = '3';
const isFaded = (button) => button.className.includes('cursor-not-allowed') || button.disabled;

try {
  // The building has the floors -1, 1 and 2. Elevator A stops at all of them, elevator B at -1 and 1 only.
  const basement = await world.addFloor(-1, 'پارکینگ');
  const second = await world.addFloor(2, 'طبقه دو');
  const elevatorA = await world.addElevator('آسانسور الف', [-1, 1, 2]);
  const elevatorB = await world.addElevator('آسانسور ب', [-1, 1]);
  const floorsAt = (...numbers) => [elevatorA, elevatorB].flatMap((elevator) => elevator.elevatorFloors)
    .filter((floor) => numbers.includes(floor.actualFloorNumber)).map((floor) => floor.id);
  // A building without an elevator (the world's cleanup deletes it: its title has the tag).
  await api('/api/core/Building/Add', { buildingNumber: 9900 + Math.floor(Math.random() * 90), title: `${prefix} بی آسانسور` });

  const panel = (dialog) => dialog.locator('[role=tabpanel]:not([hidden])');
  const note = (dialog) => panel(dialog).locator('[data-space-default-access]');
  /** The text of the note once the elevators of the building are read (until then it ends with «…»). */
  const noteText = async (dialog) => {
    await dialog.page().waitForFunction(() => {
      const shown = [...document.querySelectorAll('[role=tabpanel]:not([hidden]) [data-space-default-access]')];
      return shown.length > 0 && shown.every((element) => !element.textContent.includes('…'));
    });
    return (await note(dialog).innerText()).replace(/\s+/g, ' ');
  };
  const applyButton = (dialog, t) => panel(dialog).getByRole('button', { name: t.buildingSpaces.defaultAccess.apply, exact: true });
  const ticked = (dialog) => dialog.locator('#spaceElevatorFloors li[data-tree-node]').evaluateAll((items) => items
    .filter((item) => !item.dataset.treeNode.startsWith('elevator-') && item.querySelector('input[type=checkbox]')?.checked).map((item) => item.dataset.treeNode));
  const floorBox = (dialog, id) => dialog.locator(`#spaceElevatorFloors li[data-tree-node="${id}"] input[type=checkbox]`).first();
  const openFloors = (dialog, t) => openTab(dialog, t.buildingSpaces.formSections.elevatorFloors);
  const isApplied = (dialog) => dialog.page().waitForFunction(() => document.querySelector('[data-space-default-access="applied"]'));

  async function openAdd(page, t) {
    await page.goto(`${BASE_URL}/building-spaces`, { waitUntil: 'commit' });
    await page.getByRole('button', { name: t.buildingSpaces.addButton }).click();
    const dialog = page.getByRole('dialog', { name: t.buildingSpaces.addTitle });
    await openTab(dialog, t.buildingSpaces.formSections.placement);
    await waitForOptions(dialog, '#spaceBuilding', 2);
    return dialog;
  }
  async function choosePlace(dialog, t, floor, building = world.buildingTitle) {
    await openTab(dialog, t.buildingSpaces.formSections.placement);
    if (building) await chooseOption(dialog, '#spaceBuilding', { label: building });
    if (floor) {
      await waitForOptions(dialog, '#spaceFloor', 3);
      await chooseOption(dialog, '#spaceFloor', { label: floor.title });
    }
  }
  async function chooseType(dialog, t, value) {
    await openTab(dialog, t.buildingSpaces.formSections.details);
    await chooseOption(dialog, '#spaceType', { value });
  }
  async function save(page, dialog, t, number) {
    if (number) {
      await openTab(dialog, t.buildingSpaces.formSections.details);
      await dialog.locator('#spaceTitle').fill(`${prefix} ${number}`);
      await dialog.locator('#spaceNumber').fill(number);
    }
    const answered = page.waitForResponse((response) => /\/BuildingSpace\/(Add|Update)/.test(response.url()));
    await dialog.getByRole('button', { name: t.buildingSpaces.save, exact: true }).click();
    const response = await answered;
    if (response.status() === 200) await dialog.waitFor({ state: 'detached' });
    const body = response.request().postDataJSON();
    return { status: response.status(), body, sent: body.buildingSpaceElevatorFloors.map((row) => row.elevatorFloorId) };
  }
  async function savedFloors(number) {
    const space = await world.spaceOf(number);
    return (await api(`/api/core/BuildingSpace/GetById/${space.id}`)).buildingSpaceElevatorFloorsFullInfo.map((row) => row.elevatorFloorId);
  }

  const t = locales.fa;
  const texts = t.buildingSpaces.defaultAccess;
  const { page, shot, close } = await openSession();
  page.setDefaultTimeout(8000);
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));

  await section('new parking', async () => {
    const dialog = await openAdd(page, t);
    await openFloors(dialog, t);
    check('no building yet: the note asks for it, nothing is ticked', (await noteText(dialog)).includes(fill(texts.noBuilding, { tab: t.buildingSpaces.formSections.placement }))
      && (await ticked(dialog)).length === 0, await noteText(dialog));
    await choosePlace(dialog, t, basement);
    await openFloors(dialog, t);
    await isApplied(dialog);
    check('parking on floor -1: that floor is ticked in both elevators', sameIds(await ticked(dialog), floorsAt(-1)), await ticked(dialog));
    const title = (await panel(dialog).innerText()).replace(/\s+/g, ' ');
    check('the note names the type, the building and how many floors', title.includes(fill(texts.title, { type: t.buildingSpaces.spaceTypes[1] }))
      && title.includes(fill(texts.rule, { building: world.buildingTitle })) && title.includes(fill(texts.applied, { floors: 2 })), title.slice(0, 300));
    await shot('space-default-floors-fa');
    await openTab(dialog, t.buildingSpaces.formSections.access);
    check('the access level is not guessed', await selectedLabel(dialog, '#spaceAccessLevel') === t.accessLevels.picker.none);
    const { status, body, sent } = await save(page, dialog, t, 'P1');
    check('saved with exactly those floors and without a level', status === 200 && sameIds(sent, floorsAt(-1)) && body.accessLevelId === null, JSON.stringify(body).slice(0, 300));
    check('and they are stored', sameIds(await savedFloors('P1'), floorsAt(-1)));
  });

  await section('new storage room', async () => {
    const dialog = await openAdd(page, t);
    await choosePlace(dialog, t, second);
    await chooseType(dialog, t, STORAGE);
    await openFloors(dialog, t);
    await isApplied(dialog);
    check('storage on floor 2: only the elevator that stops there', sameIds(await ticked(dialog), floorsAt(2)), await ticked(dialog));
    await choosePlace(dialog, t, basement, null);
    await openFloors(dialog, t);
    check('the floors follow the floor of the space', sameIds(await ticked(dialog), floorsAt(-1)), await ticked(dialog));
    await chooseType(dialog, t, COMMERCIAL);
    await openFloors(dialog, t);
    check('a commercial space: no note, nothing ticked', await note(dialog).count() === 0 && (await ticked(dialog)).length === 0);
    await chooseType(dialog, t, STORAGE);
    await choosePlace(dialog, t, null, `${prefix} بی آسانسور`);
    await openFloors(dialog, t);
    check('a building without an elevator: the note says so', (await noteText(dialog)).includes(texts.missing) && (await ticked(dialog)).length === 0, await noteText(dialog));
    await choosePlace(dialog, t, null);
    await openFloors(dialog, t);
    check('no floor chosen: the note says no elevator floor is added', (await noteText(dialog)).includes(texts.noFloor) && (await ticked(dialog)).length === 0, await noteText(dialog));
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'detached' });
  });

  await section('changed by hand', async () => {
    const dialog = await openAdd(page, t);
    await choosePlace(dialog, t, basement);
    await openFloors(dialog, t);
    await isApplied(dialog);
    const [first, last] = floorsAt(-1);
    await floorBox(dialog, first).uncheck();
    check('unticking a floor ends the automatic floors, the button appears', await note(dialog).getAttribute('data-space-default-access') === 'available'
      && await applyButton(dialog, t).isVisible() && sameIds(await ticked(dialog), [last]), await ticked(dialog));
    await choosePlace(dialog, t, second, null);
    await openFloors(dialog, t);
    check('another floor of the space leaves the choice alone', sameIds(await ticked(dialog), [last]), await ticked(dialog));
    await applyButton(dialog, t).click();
    check('the button adds the default and keeps the choice', sameIds(await ticked(dialog), [last, ...floorsAt(2)]), await ticked(dialog));
    check('then it is off, with the reason', await applyButton(dialog, t).evaluate(isFaded) && (await noteText(dialog)).includes(texts.allGiven), await noteText(dialog));
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'detached' });
  });

  await section('an existing space', async () => {
    await world.addSpace(1, 2, 'E1', 'E1', { buildingFloorId: basement.id });
    const openSaved = async () => {
      await page.goto(`${BASE_URL}/building-spaces`, { waitUntil: 'commit' });
      await filterGrid(page, t, t.buildingSpaces.fields.title, `${prefix} E1`, '/BuildingSpace/GridView');
      const read = page.waitForResponse((response) => response.url().includes('/BuildingSpace/GetById/'));
      await gridRow(page, `${prefix} E1`).getByRole('button', { name: t.buildingSpaces.editTitle }).click();
      await read;
      const dialog = page.getByRole('dialog', { name: `${t.buildingSpaces.editTitle} - ${prefix} E1` });
      await openFloors(dialog, t);
      await page.waitForFunction(() => document.querySelectorAll('#spaceElevatorFloors li[data-tree-node]').length > 0 && !document.querySelector('[role="tabpanel"] [inert]'));
      return dialog;
    };
    const dialog = await openSaved();
    check('editing keeps its floors (none) and offers the default', (await ticked(dialog)).length === 0 && await note(dialog).getAttribute('data-space-default-access') === 'available');
    await applyButton(dialog, t).click();
    check('the button gives them', sameIds(await ticked(dialog), floorsAt(-1)), await ticked(dialog));
    const { status, sent } = await save(page, dialog, t);
    check('saved', status === 200 && sameIds(sent, floorsAt(-1)) && sameIds(await savedFloors('E1'), floorsAt(-1)), JSON.stringify(sent));
    const again = await openSaved();
    check('reopened: the saved floors, nothing left to add', sameIds(await ticked(again), floorsAt(-1)) && await applyButton(again, t).evaluate(isFaded), await ticked(again));
    await page.keyboard.press('Escape');
    await again.waitFor({ state: 'detached' });
  });

  await section('elevators that fail or come late', async () => {
    await page.route('**/api/core/Elevator/SearchFullInfo', (route) => route.fulfill({ status: 403, contentType: 'application/json', body: '' }));
    const denied = await openAdd(page, t);
    await choosePlace(denied, t, basement);
    await openFloors(denied, t);
    await page.waitForTimeout(500);
    check('a user who may not read elevators: the note says they could not be read, not that there is none',
      (await noteText(denied)).includes(texts.unreadable) && !(await noteText(denied)).includes(texts.missing), await noteText(denied));
    const saved = await save(page, denied, t, 'L1');
    check('and the space is saved', saved.status === 200 && saved.sent.length === 0);
    await page.unroute('**/api/core/Elevator/SearchFullInfo');

    await page.route('**/api/core/Elevator/SearchFullInfo', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 3000));
      await route.continue();
    });
    const slow = await openAdd(page, t);
    await choosePlace(slow, t, basement);
    await openFloors(slow, t);
    check('elevators still loading: the floors cannot be changed', await slow.locator('#spaceElevatorFloors').evaluate((element) => Boolean(element.closest('[inert]'))));
    check('and the save waits', await slow.locator('button[type=submit]').evaluate((button) => button.disabled || button.className.includes('cursor-not-allowed') || button.getAttribute('aria-busy') === 'true'));
    await page.waitForFunction(() => !document.querySelector('[role="tabpanel"] [inert]'));
    const late = await save(page, slow, t, 'L2');
    check('elevators came late: the save has the whole default', late.status === 200 && sameIds(late.sent, floorsAt(-1)), JSON.stringify(late.sent));
    await page.unroute('**/api/core/Elevator/SearchFullInfo');
  });
  check('no page errors', pageErrors.length === 0, pageErrors.slice(0, 3).join(' | '));
  await close();

  await Promise.all([['en', 'en-US', 'dark', 1280], ['ar', 'ar', 'light', 1280], ['fa', 'fa-IR', 'light', 360]].map(([language, locale, colorScheme, width]) =>
    section(`${language} ${width}`, async () => {
      const texts = locales[language];
      const session = await openSession({ locale, colorScheme });
      try {
        session.page.setDefaultTimeout(8000);
        await session.page.setViewportSize({ width, height: 780 });
        await session.page.evaluate((lng) => localStorage.setItem('guardian.language', lng), language);
        const dialog = await openAdd(session.page, texts);
        await choosePlace(dialog, texts, basement);
        await openFloors(dialog, texts);
        await isApplied(dialog);
        const text = (await panel(dialog).innerText()).replace(/\s+/g, ' ');
        check(`${language} ${width}: the note is translated`, text.includes(fill(texts.buildingSpaces.defaultAccess.title, { type: texts.buildingSpaces.spaceTypes[1] })) && !text.includes('{{'), text.slice(0, 200));
        check(`${language} ${width}: two floors ticked, no sideways scroll`, sameIds(await ticked(dialog), floorsAt(-1)) && await fitsSideways(panel(dialog))
          && await session.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
        await session.shot(`space-default-floors-${language}-${width}`);
      } finally {
        await session.close();
      }
    })));
} finally {
  await world.cleanup();
}
finish();
