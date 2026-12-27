// Live check of the access level where units and spaces are met outside their own pages: the unit dialogs of the floor page, the
// unit and space forms opened from the building tree, and the unit and space grids inside the contract form.
// The level form, the unit and space pages themselves are in access-level-form.mjs.
// Test data: access-world.mjs (made and deleted through the API).
// Needs GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD (admin), optional GUARDIAN_UI_URL / GUARDIAN_API_URL.
// node tools/ui-check/access-level-places.mjs
import { BASE_URL, openSession } from './session.mjs';
import { createResults, createWorld, fill, fitsSideways, gridRow, locales, openTab } from './access-world.mjs';
import { chooseOption, selectedLabel, waitForOptions } from './searchable-select.mjs';

const { check, section, finish } = createResults();
const world = await createWorld('Places');
const { api, prefix } = world;
const digits = (text, language) => String(text).replace(/\d/g, (digit) => new Intl.NumberFormat(language).format(Number(digit)));
const oneLine = (text) => text.replace(/\s+/g, ' ').trim();

try {
  const t = locales.fa;
  const { page, shot, close } = await openSession();
  page.setDefaultTimeout(8000);
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  const unit101 = await world.unitOf(101);
  const levelOfUnit = async () => (await api(`/api/core/BuildingUnit/GetById/${unit101.id}`)).accessLevelId;

  await section('floor page', async () => {
    const row = page.locator('tbody tr').filter({ has: page.locator('td', { hasText: /^\s*(101|۱۰۱)\s*$/ }) });
    const open = async () => {
      await page.goto(`${BASE_URL}/floors/${world.floorId}`, { waitUntil: 'commit' });
      await row.waitFor();
    };
    await open();
    const names = await row.getByRole('button').evaluateAll((buttons) => buttons.map((button) => button.getAttribute('aria-label')));
    check('the buttons of a unit have names', JSON.stringify(names) === JSON.stringify([t.buildingUnits.viewTitle, t.buildingUnits.editTitle, t.common.delete]), names.join(' | '));
    await row.getByRole('button', { name: t.buildingUnits.viewTitle }).click();
    const view = page.getByRole('dialog', { name: t.buildingUnits.viewTitle });
    await view.getByText(`${prefix} انباری`).first().waitFor();
    const text = oneLine(await view.innerText());
    check('view: the level of the unit', text.includes(`${t.buildingUnits.fields.accessLevel} ${prefix} ساکنان`), text.slice(0, 500));
    check('view: its storage room is listed without a level', text.includes(`${t.buildingSpaces.fields.accessLevel} ${t.accessLevels.picker.none}`), text.slice(0, 900));
    await shot('access-level-floor-view');
    await page.keyboard.press('Escape');
    await view.waitFor({ state: 'detached' });

    await row.getByRole('button', { name: t.buildingUnits.editTitle }).click();
    const dialog = page.getByRole('dialog', { name: new RegExp(`^${t.buildingUnits.editTitle}`) });
    await openTab(dialog, t.buildingUnits.formSections.access);
    await waitForOptions(dialog, '#unitAccessLevel', 2);
    check('edit: opens with the level of the unit', await selectedLabel(dialog, '#unitAccessLevel') === `${prefix} ساکنان`, await selectedLabel(dialog, '#unitAccessLevel'));
    await chooseOption(dialog, '#unitAccessLevel', { label: `${prefix} همه درب ها` });
    const saved = page.waitForResponse((response) => response.url().includes('/BuildingUnit/Update'));
    await dialog.locator('button[type=submit]').click();
    check('edit: saved', (await saved).status() === 200 && await levelOfUnit() === world.wholeSite.id, await levelOfUnit());
    await dialog.waitFor({ state: 'detached' });
  });

  await section('building tree', async () => {
    const b = t.buildings.tree;
    await page.goto(`${BASE_URL}/buildings`, { waitUntil: 'commit' });
    const expand = async (title) => page.getByRole('button', { name: fill(b.expand, { title }), exact: true }).click();
    await expand(world.buildingTitle);
    await expand(world.floorTitle);
    await page.getByRole('button', { name: fill(b.editUnit, { number: digits(101, 'fa-IR') }) }).click();
    const unitDialog = page.getByRole('dialog', { name: new RegExp(`^${t.buildingUnits.editTitle}`) });
    await openTab(unitDialog, t.buildingUnits.formSections.access);
    await waitForOptions(unitDialog, '#unitAccessLevel', 2);
    check('tree: the unit form has the level saved on the floor page', await selectedLabel(unitDialog, '#unitAccessLevel') === `${prefix} همه درب ها`, await selectedLabel(unitDialog, '#unitAccessLevel'));
    await chooseOption(unitDialog, '#unitAccessLevel', { label: t.accessLevels.picker.none });
    let saved = page.waitForResponse((response) => response.url().includes('/BuildingUnit/Update'));
    await unitDialog.locator('button[type=submit]').click();
    check('tree: a unit can be left without a level', (await saved).status() === 200 && await levelOfUnit() === null, await levelOfUnit());
    await unitDialog.waitFor({ state: 'detached' });

    await page.getByRole('button', { name: new RegExp(`^${fill(b.editSpace, { title: '' }).trim()}.*${prefix} سالن`) }).click();
    const spaceDialog = page.getByRole('dialog', { name: new RegExp(`^${t.buildingSpaces.editTitle}`) });
    await openTab(spaceDialog, t.buildingSpaces.formSections.access);
    await waitForOptions(spaceDialog, '#spaceAccessLevel', 2);
    check('tree: the space form opens with its level', await selectedLabel(spaceDialog, '#spaceAccessLevel') === `${prefix} ساکنان`, await selectedLabel(spaceDialog, '#spaceAccessLevel'));
    await chooseOption(spaceDialog, '#spaceAccessLevel', { label: `${prefix} همه درب ها` });
    saved = page.waitForResponse((response) => response.url().includes('/BuildingSpace/Update'));
    await spaceDialog.locator('button[type=submit]').click();
    const space = await world.spaceOf('C1');
    check('tree: the new level of the space is saved', (await saved).status() === 200
      && (await api(`/api/core/BuildingSpace/GetById/${space.id}`)).accessLevelId === world.wholeSite.id);
    await spaceDialog.waitFor({ state: 'detached' });

    // The answer of a save refreshes the tree: the form opens with what was saved, not with the old row.
    await page.getByRole('button', { name: fill(b.editUnit, { number: digits(101, 'fa-IR') }) }).click();
    await openTab(unitDialog, t.buildingUnits.formSections.access);
    await waitForOptions(unitDialog, '#unitAccessLevel', 2);
    check('tree: opened again, the unit has no level', await selectedLabel(unitDialog, '#unitAccessLevel') === t.accessLevels.picker.none, await selectedLabel(unitDialog, '#unitAccessLevel'));
    await page.keyboard.press('Escape');
    await unitDialog.waitFor({ state: 'detached' });

    await page.getByRole('button', { name: fill(b.addUnitTo, { title: world.floorTitle }) }).click();
    const addDialog = page.getByRole('dialog', { name: t.buildingUnits.addTitle });
    await addDialog.locator('#unitTitle').fill('103');
    await addDialog.locator('#unitBuildingArea').fill('60');
    await openTab(addDialog, t.buildingUnits.formSections.access);
    await waitForOptions(addDialog, '#unitAccessLevel', 2);
    check('tree: a new unit starts without a level', await selectedLabel(addDialog, '#unitAccessLevel') === t.accessLevels.picker.none);
    await chooseOption(addDialog, '#unitAccessLevel', { label: `${prefix} ساکنان` });
    saved = page.waitForResponse((response) => response.url().includes('/BuildingUnit/Add'));
    await addDialog.locator('button[type=submit]').click();
    const response = await saved;
    check('tree: the new unit is saved with its level', response.status() === 200 && (await world.unitOf(103))?.accessLevelTitle === `${prefix} ساکنان`,
      `${response.status()} ${(await world.unitOf(103))?.accessLevelTitle}`);
    await addDialog.waitFor({ state: 'detached' }).catch(() => null);
    await shot('access-level-building-tree');
  });

  /** Opens the contract form with the building chosen; returns the form and a function that opens its grid of units or spaces. */
  async function openContract(target, texts) {
    await target.goto(`${BASE_URL}/contracts`, { waitUntil: 'commit' });
    await target.getByRole('button', { name: texts.contracts.addButton }).click();
    const dialog = target.getByRole('dialog').filter({ has: target.locator('#contractTitle') });
    await waitForOptions(dialog, '#contractBuilding', 1);
    await chooseOption(dialog, '#contractBuilding', { label: world.buildingTitle });
    return {
      dialog,
      openPicker: async (kind) => {
        await dialog.locator('#contractTarget').click();
        const picker = target.getByRole('dialog', { name: texts.buildingPlacePicker[`${kind}Title`], exact: true });
        await picker.locator('tr.grid-view-row').first().waitFor();
        return picker;
      },
    };
  }
  const headers = (picker) => picker.locator('thead').innerText().then(oneLine);

  await section('contract form', async () => {
    const { dialog, openPicker } = await openContract(page, t);
    let picker = await openPicker('unit');
    check('unit grid: has the level column', (await headers(picker)).includes(t.buildingUnits.fields.accessLevel), await headers(picker));
    const rowText = async (text) => oneLine(await gridRow(picker, text).innerText());
    check('unit grid: the level of each unit, «—» without one', (await rowText('102')).includes(`${prefix} همه درب ها`) && (await rowText('101')).endsWith('—'),
      `${await rowText('102')} | ${await rowText('101')}`);
    await shot('access-level-contract-units');
    await gridRow(picker, '102').dblclick();
    await picker.waitFor({ state: 'detached' });
    check('unit grid: a unit is chosen from it', /102|۱۰۲/.test(await dialog.locator('#contractTargetSummary').innerText()));
    await dialog.getByRole('radio', { name: t.contracts.targetTypes.space }).check();
    picker = await openPicker('space');
    check('space grid: has the level column', (await headers(picker)).includes(t.buildingSpaces.fields.accessLevel), await headers(picker));
    check('space grid: only the exclusive space, without a level', await picker.locator('tr.grid-view-row').count() === 1 && (await rowText(`${prefix} انباری`)).includes('—'), await rowText(`${prefix} انباری`));
    await page.keyboard.press('Escape');
  });
  check('no page errors', pageErrors.length === 0, pageErrors.slice(0, 3).join(' | '));
  await close();

  await Promise.all([['en', 'en-US', 'dark', 1280], ['ar', 'ar', 'light', 390]].map(([language, locale, colorScheme, width]) =>
    section(`${language} ${width}`, async () => {
      const texts = locales[language];
      const session = await openSession({ locale, colorScheme });
      try {
        session.page.setDefaultTimeout(8000);
        await session.page.setViewportSize({ width, height: 800 });
        await session.page.evaluate((lng) => localStorage.setItem('guardian.language', lng), language);
        await session.page.goto(`${BASE_URL}/floors/${world.floorId}`, { waitUntil: 'commit' });
        const row = session.page.locator('tbody tr').filter({ has: session.page.locator('td', { hasText: /^\s*(102|۱۰۲|١٠٢)\s*$/ }) });
        await row.getByRole('button', { name: texts.buildingUnits.viewTitle }).click();
        const view = session.page.getByRole('dialog', { name: texts.buildingUnits.viewTitle });
        await view.getByText(`${prefix} همه درب ها`).waitFor();
        check(`${language} ${width}: the unit dialog of the floor page names the level`, oneLine(await view.innerText()).includes(`${texts.buildingUnits.fields.accessLevel} ${prefix} همه درب ها`), oneLine(await view.innerText()).slice(0, 300));
        check(`${language} ${width}: no sideways scroll`, await fitsSideways(view));
        await session.shot(`access-level-floor-view-${language}-${width}`);
        await session.page.keyboard.press('Escape');
        const { openPicker } = await openContract(session.page, texts);
        const picker = await openPicker('unit');
        check(`${language} ${width}: the unit grid of the contract form has the column`, (await headers(picker)).includes(texts.buildingUnits.fields.accessLevel), await headers(picker));
        await session.shot(`access-level-contract-units-${language}-${width}`);
      } finally {
        await session.close();
      }
    })));
} finally {
  await world.cleanup();
}
finish();
