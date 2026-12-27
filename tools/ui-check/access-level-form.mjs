// Live check of the access level of the units and spaces: the level form (doors, the building tree with units and spaces that
// says which level each one has now), the level drop-down of the unit and space forms, the «سطح دسترسی» column of both grids
// and the view dialogs. Test data: access-world.mjs (made and deleted through the API).
// Needs GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD (admin), GUARDIAN_API_URL and GUARDIAN_UI_URL. With GUARDIAN_UI_VIEW_USER /
// GUARDIAN_UI_VIEW_PASSWORD (a user who only sees the access level and building menus) the view-only part runs too.
// node tools/ui-check/access-level-form.mjs
import { BASE_URL, openSession } from './session.mjs';
import { createResults, createWorld, fill, filterGrid, fitsSideways, gridRow, locales, openTab, sameIds, selectedTab } from './access-world.mjs';
import { chooseOption, optionTexts, selectedLabel, selectedValue, waitForOptions } from './searchable-select.mjs';

const { check, section, finish } = createResults();
const world = await createWorld('Level');
const { api, prefix } = world;
const LEVEL_URL = '/api/core/GuardianControllerAccessLevel';
const levelOf = (id) => api(`${LEVEL_URL}/GetById/${id}`);
const digits = (text, language) => String(text).replace(/\d/g, (digit) => new Intl.NumberFormat(language).format(Number(digit)));

const tree = (dialog) => dialog.locator('#accessLevelPlaces');
const node = (dialog, id) => tree(dialog).locator(`li[data-tree-node="${id}"], li[data-tree-node="${id.toLowerCase()}"]`);
const nodeBox = (dialog, id) => node(dialog, id).locator('input[type=checkbox]').first();
const nodeText = async (dialog, id) => (await node(dialog, id).locator('label').first().innerText()).replace(/\s+/g, ' ').trim();
const save = (dialog, t) => dialog.getByRole('button', { name: t.accessLevels.save, exact: true }).click();
/** Saves and returns the request body and the answer's status. */
async function saveAndRead(page, dialog, t, urlPart) {
  const answered = page.waitForResponse((response) => response.url().includes(urlPart) && response.request().method() === 'POST');
  await save(dialog, t);
  const response = await answered;
  return { status: response.status(), body: response.request().postDataJSON() };
}
async function openLevels(page) {
  await page.goto(`${BASE_URL}/access-levels`, { waitUntil: 'commit' });
  await page.locator('tr.grid-view-row').first().waitFor();
}
async function openLevel(page, t, title) {
  await openLevels(page);
  const row = gridRow(page, title);
  await row.waitFor();
  const loaded = page.waitForResponse((response) => response.url().includes('/Building/Search'));
  await row.locator('button').nth(1).click();
  await loaded.catch(() => null);
  const dialog = page.getByRole('dialog', { name: `${t.accessLevels.editTitle} - ${title}` });
  await dialog.waitFor();
  return dialog;
}

const unit101 = await world.unitOf(101);
const unit102 = await world.unitOf(102);
const storage = await world.spaceOf('S1');
const hall = await world.spaceOf('C1');
const gym = await world.spaceOf('G1');
const t = locales.fa;
const p = t.accessLevels.places;

try {
  const { page, shot, close, apiLog } = await openSession();
  page.setDefaultTimeout(8000);
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));

  await section('add a level', async () => {
    await openLevels(page);
    const treeRead = page.waitForResponse((response) => response.url().includes('/Building/Search'));
    await page.getByRole('button', { name: t.accessLevels.addButton }).click();
    const dialog = page.getByRole('dialog', { name: t.accessLevels.addTitle });
    await dialog.waitFor();
    await treeRead;
    check('add: the tabs are «مشخصات و درب‌ها» and «واحدها و فضاها»',
      JSON.stringify(await dialog.getByRole('tab').allInnerTexts()) === JSON.stringify([t.accessLevels.tabs.details, t.accessLevels.tabs.places]));
    await page.waitForFunction(() => document.querySelector('#accessLevelNumber')?.value !== '');
    check('add: the first free number is filled in', Number(await dialog.locator('#accessLevelNumber').inputValue()) > 0);
    await shot('access-level-add-details');

    // The missing title is on the first tab: a save from the second one goes back to it.
    await openTab(dialog, t.accessLevels.tabs.places);
    await save(dialog, t);
    check('add: a missing title brings its tab forward', await selectedTab(dialog) === t.accessLevels.tabs.details);

    const title = `${prefix} تازه`;
    await dialog.locator('#accessLevelTitle').fill(title);
    await save(dialog, t);
    const alert = dialog.getByText(t.accessLevels.errors['details-required']);
    await alert.waitFor();
    check('add: without a door the save is refused with its message', await alert.isVisible() && await selectedTab(dialog) === t.accessLevels.tabs.details);

    await dialog.locator('#accessLevelDoors').click();
    await page.locator('label', { hasText: `${world.boardTitle} — ${world.yard.title}` }).locator('input').check();
    await dialog.locator('#accessLevelTitle').click();
    await openTab(dialog, t.accessLevels.tabs.places);
    check('add: the tree lists the building, its floor, units and spaces', await node(dialog, world.buildingId).isVisible());
    const search = tree(dialog).getByRole('searchbox').or(tree(dialog).locator('input[type=text], input[type=search]')).first();
    await search.fill(world.buildingTitle);
    await node(dialog, unit101.id).waitFor();
    check('tree: the storage room is under its own unit', await node(dialog, unit101.id).locator(`li[data-tree-node="${storage.id}"]`).count() === 1);
    check('tree: the common space of the floor is under the floor', await node(dialog, world.floorId).locator(`li[data-tree-node="${hall.id}"]`).count() === 1);
    check('tree: a space without a floor is under «فضاهای بدون طبقه»',
      await node(dialog, `${world.buildingId}-loose`).locator(`li[data-tree-node="${gym.id}"]`).count() === 1);
    const current = await nodeText(dialog, unit101.id);
    check('tree: a unit says its present level', current.includes(fill(p.current, { title: world.residents.title })), current);
    const gymText = await nodeText(dialog, gym.id);
    check('tree: a space without a level says nothing about a level', !gymText.includes('سطح'), gymText);
    await shot('access-level-add-tree');

    await nodeBox(dialog, gym.id).check();
    await nodeBox(dialog, unit102.id).check();
    const moved = await nodeText(dialog, unit102.id);
    check('tree: a ticked unit of another level says that it moves', moved.includes(fill(p.moved, { title: world.wholeSite.title })), moved);
    await shot('access-level-add-tree-moved');
    const saved = await saveAndRead(page, dialog, t, `${LEVEL_URL}/Save/0`);
    await dialog.waitFor({ state: 'detached' });
    const created = await world.levelByTitle(title);
    const full = await levelOf(created.id);
    check('add: the level is saved with its door, unit and space', saved.status === 200
      && sameIds(full.accessLevelDoorsFullInfo.map((door) => door.doorId), [world.yard.id])
      && sameIds(full.buildingUnitsFullInfo.map((unit) => unit.id), [unit102.id])
      && sameIds(full.buildingSpacesFullInfo.map((space) => space.id), [gym.id]), JSON.stringify(full).slice(0, 400));
    check('add: the unit left its former level', (await levelOf(world.wholeSite.id)).buildingUnitsFullInfo.length === 0);
    check('grid: the new level is listed', await gridRow(page, title).count() === 1);
  });

  const freshTitle = `${prefix} تازه`;
  const fresh = await world.levelByTitle(freshTitle);

  await section('edit a level', async () => {
    const dialog = await openLevel(page, t, freshTitle);
    check('edit: the number cannot be changed', await dialog.locator('#accessLevelNumber').isDisabled());
    check('edit: the doors field names the saved door', (await dialog.locator('#accessLevelDoors').innerText()).includes(world.yard.title));
    await openTab(dialog, t.accessLevels.tabs.places);
    await node(dialog, unit102.id).waitFor();
    check('edit: its unit and space are ticked and their branches open',
      await nodeBox(dialog, unit102.id).isChecked() && await nodeBox(dialog, gym.id).isChecked() && !await nodeBox(dialog, unit101.id).isChecked());
    const own = await nodeText(dialog, unit102.id);
    check('edit: an own unit says nothing more', !own.includes(freshTitle), own);
    await nodeBox(dialog, unit102.id).uncheck();
    const removed = await nodeText(dialog, unit102.id);
    check('edit: the branch stays open and the unticked unit says that it stays without a level', removed.includes(p.removed), removed);
    await shot('access-level-edit-tree');
    const saved = await saveAndRead(page, dialog, t, `${LEVEL_URL}/Save/1`);
    await dialog.waitFor({ state: 'detached' });
    const full = await levelOf(fresh.id);
    check('edit: the unit is without a level now, the space stays', saved.status === 200 && full.buildingUnitsFullInfo.length === 0
      && sameIds(full.buildingSpacesFullInfo.map((space) => space.id), [gym.id]) && !(await world.unitOf(102)).accessLevelId);
  });

  await section('the tree or the doors cannot be read', async () => {
    await page.route('**/Building/Search', (route) => route.abort());
    await page.route('**/DeviceDoorBase/SearchDeviceDoorFullInfo', (route) => route.abort());
    const dialog = await openLevel(page, t, freshTitle);
    check('doors unreadable: a warning, and the saved door stays named', await dialog.getByText(t.accessLevels.doorsLoadError).isVisible()
      && (await dialog.locator('#accessLevelDoors').innerText()).includes(world.yard.title));
    await openTab(dialog, t.accessLevels.tabs.places);
    check('tree unreadable: a warning that the places stay', await dialog.getByText(p.loadError).isVisible());
    await shot('access-level-unreadable');
    const saved = await saveAndRead(page, dialog, t, `${LEVEL_URL}/Save/1`);
    await dialog.waitFor({ state: 'detached' });
    await page.unroute('**/Building/Search');
    await page.unroute('**/DeviceDoorBase/SearchDeviceDoorFullInfo');
    const full = await levelOf(fresh.id);
    check('tree unreadable: the save sends no places and changes none', saved.body.buildingUnitIds === null && saved.body.buildingSpaceIds === null
      && sameIds(full.buildingSpacesFullInfo.map((space) => space.id), [gym.id]) && sameIds(full.accessLevelDoorsFullInfo.map((door) => door.doorId), [world.yard.id]),
    JSON.stringify(saved.body));
  });

  await section('delete a level in use', async () => {
    await openLevels(page);
    await gridRow(page, freshTitle).locator('button').nth(2).click();
    const confirm = page.getByRole('dialog').last();
    await confirm.getByRole('button', { name: t.common.delete }).or(confirm.getByRole('button', { name: t.common.confirmTitle })).first().click();
    const message = page.getByText(t.accessLevels.errors['used-in-building-place']);
    await message.waitFor();
    check('delete: a level given to a space is refused with the way out', await message.isVisible());
    await shot('access-level-delete-refused');
    await page.keyboard.press('Escape');
  });

  await section('unit form', async () => {
    await page.goto(`${BASE_URL}/building-units`, { waitUntil: 'commit' });
    await page.locator('tr.grid-view-row').first().waitFor();
    await filterGrid(page, t, t.buildingUnits.fields.building, world.buildingTitle, '/BuildingUnit/GridView');
    const headers = (await page.locator('thead tr.grid-view-headings th').allInnerTexts()).map((text) => text.trim());
    check('units grid: a «سطح دسترسی» column', headers.some((text) => text.startsWith(t.buildingUnits.fields.accessLevel)), headers.join(' | '));
    const rows = page.locator('tr.grid-view-row');
    check('units grid: both units of the building', await rows.count() === 2);
    const row = (unitNumber) => gridRow(page, String(unitNumber));
    check('units grid: the level title of a unit', (await row(101).innerText()).includes(world.residents.title));
    await shot('units-grid-level');
    await filterGrid(page, t, t.buildingUnits.fields.accessLevel, world.residents.title, '/BuildingUnit/GridView');
    check('units grid: the column filters by the level', await rows.count() === 1);
    await filterGrid(page, t, t.buildingUnits.fields.accessLevel, '', '/BuildingUnit/GridView');

    await row(101).getByRole('button', { name: t.buildingUnits.editTitle }).click();
    const dialog = page.getByRole('dialog', { name: new RegExp(`^${t.buildingUnits.editTitle}`) });
    await dialog.locator('#unitAccessLevel').waitFor({ state: 'attached' });
    await openTab(dialog, t.buildingUnits.formSections.access);
    await waitForOptions(dialog, '#unitAccessLevel', 3);
    check('unit form: the saved level is chosen', await selectedLabel(dialog, '#unitAccessLevel') === world.residents.title);
    const options = await optionTexts(dialog, '#unitAccessLevel');
    check('unit form: every level can be chosen', [world.residents.title, world.wholeSite.title, freshTitle].every((title) => options.includes(title)), options.join(' | '));
    await chooseOption(dialog, '#unitAccessLevel', { label: world.wholeSite.title });
    await shot('unit-form-level');
    const answered = page.waitForResponse((response) => response.url().includes('/BuildingUnit/Update'));
    await dialog.locator('button[type=submit]').click();
    const response = await answered;
    await dialog.waitFor({ state: 'detached' });
    check('unit form: the level is saved', response.status() === 200 && (await world.unitOf(101)).accessLevelId === world.wholeSite.id);

    await row(101).filter({ hasText: world.wholeSite.title }).getByRole('button', { name: t.buildingUnits.viewTitle }).click();
    const view = page.getByRole('dialog', { name: new RegExp(`^${t.buildingUnits.viewTitle}`) });
    await view.getByText(world.wholeSite.title).first().waitFor();
    check('unit view: the level is shown', await view.getByText(world.wholeSite.title).first().isVisible());
    await shot('unit-view-level');
    await page.keyboard.press('Escape');
    await view.waitFor({ state: 'detached' });

    // no level
    await row(101).getByRole('button', { name: t.buildingUnits.editTitle }).click();
    await openTab(dialog, t.buildingUnits.formSections.access);
    await waitForOptions(dialog, '#unitAccessLevel', 3);
    await chooseOption(dialog, '#unitAccessLevel', { value: '' });
    check('unit form: «بدون سطح دسترسی» is a choice', await selectedLabel(dialog, '#unitAccessLevel') === t.accessLevels.picker.none);
    const cleared = page.waitForResponse((r) => r.url().includes('/BuildingUnit/Update'));
    await dialog.locator('button[type=submit]').click();
    const clearedBody = (await cleared).request().postDataJSON();
    await dialog.waitFor({ state: 'detached' });
    check('unit form: the unit is saved without a level', clearedBody.accessLevelId === null && !(await world.unitOf(101)).accessLevelId, JSON.stringify(clearedBody));
  });

  await section('space form', async () => {
    await page.goto(`${BASE_URL}/building-spaces`, { waitUntil: 'commit' });
    await page.locator('tr.grid-view-row').first().waitFor();
    await filterGrid(page, t, t.buildingSpaces.fields.title, prefix, '/BuildingSpace/GridView');
    const rows = page.locator('tr.grid-view-row');
    check('spaces grid: the level title of a space', await rows.filter({ hasText: hall.title }).filter({ hasText: world.residents.title }).count() === 1);
    await shot('spaces-grid-level');

    // An exclusive space has a level too.
    await rows.filter({ hasText: storage.title }).getByRole('button', { name: t.buildingSpaces.editTitle }).click();
    const dialog = page.getByRole('dialog', { name: new RegExp(`^${t.buildingSpaces.editTitle}`) });
    await dialog.locator('#spaceAccessLevel').waitFor({ state: 'attached' });
    await openTab(dialog, t.buildingSpaces.formSections.access);
    await waitForOptions(dialog, '#spaceAccessLevel', 3);
    check('space form: a space without a level', await selectedValue(dialog, '#spaceAccessLevel') === '');
    await chooseOption(dialog, '#spaceAccessLevel', { label: world.residents.title });
    await shot('space-form-level');
    const answered = page.waitForResponse((response) => response.url().includes('/BuildingSpace/Update'));
    await dialog.locator('button[type=submit]').click();
    const response = await answered;
    await dialog.waitFor({ state: 'detached' });
    check('space form: an exclusive space gets its level', response.status() === 200 && (await world.spaceOf('S1')).accessLevelId === world.residents.id);

    await rows.filter({ hasText: storage.title }).filter({ hasText: world.residents.title }).getByRole('button', { name: t.buildingSpaces.viewTitle }).click();
    const view = page.getByRole('dialog', { name: new RegExp(`^${t.buildingSpaces.viewTitle}`) });
    await view.getByText(world.residents.title).first().waitFor();
    check('space view: the level is shown', await view.getByText(world.residents.title).first().isVisible());
    await shot('space-view-level');
    await page.keyboard.press('Escape');
  });

  check('no page error (fa, light)', pageErrors.length === 0, pageErrors.join(' | '));
  const failedCalls = apiLog.filter(({ status, url }) => status >= 400 && !url.includes('/Save/0') && !url.includes('/Delete/'));
  check('no failed call besides the two refusals', failedCalls.length === 0, JSON.stringify(failedCalls));
  await close();

  // ---------- languages, dark, narrow ----------
  await Promise.all([['en', 'dark', 1440], ['ar', 'light', 390], ['fa', 'dark', 390]].map(([language, colorScheme, width]) =>
    section(`${language} ${colorScheme} ${width}`, async () => {
      const session = await openSession({ locale: { fa: 'fa-IR', en: 'en-US', ar: 'ar-SA' }[language], colorScheme });
      session.page.setDefaultTimeout(15000);
      await session.page.evaluate((code) => localStorage.setItem('guardian.language', code), language);
      await session.page.setViewportSize({ width, height: 900 });
      const texts = locales[language];
      const dialog = await openLevel(session.page, texts, world.residents.title);
      await session.shot(`access-level-${language}-${colorScheme}-${width}-details`);
      await openTab(dialog, texts.accessLevels.tabs.places);
      await tree(dialog).locator('input').first().waitFor();
      await node(dialog, unit101.id).waitFor();
      const unitText = await nodeText(dialog, unit101.id);
      check(`${language} ${width}: unit numbers in the digits of the language`, unitText.includes(digits(101, language)), unitText);
      check(`${language} ${width}: the form fits`, await fitsSideways(dialog));
      await session.shot(`access-level-${language}-${colorScheme}-${width}-places`);
      await session.close();
    })));

  // ---------- a user who only sees ----------
  if (process.env.GUARDIAN_UI_VIEW_USER) {
    await section('view only', async () => {
      const session = await openSession({ user: process.env.GUARDIAN_UI_VIEW_USER, password: process.env.GUARDIAN_UI_VIEW_PASSWORD });
      session.page.setDefaultTimeout(8000);
      await openLevels(session.page);
      const visible = await session.page.locator('tr.grid-view-row button:visible').count();
      check('view only: no add button and no row actions', !await session.page.getByRole('button', { name: t.accessLevels.addButton }).isVisible() && visible === 0, `${visible} buttons`);
      await session.shot('access-levels-view-only');
      await session.close();
    });
  }
} finally {
  await world.cleanup();
}
finish();
