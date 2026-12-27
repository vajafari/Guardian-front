// Live check of the toolbar of a checkbox tree (CheckTree: the units and spaces of an access level, the locations of a user
// group): a compact search box and the expand all / collapse all buttons on one row; the box filters the tree, × and Escape
// clear it, neither Escape nor Enter in it closes or saves the form, the buttons hide while searching; en (dark), ar and a
// 390 px window (the box takes the row, the buttons wrap). Nothing is saved.
// Needs GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD (admin) and a few buildings with units. node tools/ui-check/location-tree-search-row.mjs
import { readFileSync } from 'node:fs';
import { BASE_URL, openSession } from './session.mjs';
import { chooseOption } from './searchable-select.mjs';

const locales = Object.fromEntries(['fa', 'en', 'ar'].map((language) => [language,
  JSON.parse(readFileSync(new URL(`../../src/i18n/locales/${language}.json`, import.meta.url), 'utf8'))]));
const fa = locales.fa;
const results = [];
const pageErrors = [];

function check(name, ok, detail = '') {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`);
}
/** Positions of the search box and the expand-all button of a tree. */
const toolbar = (tree, t) => tree.evaluate((fieldset, labels) => {
  const box = fieldset.querySelector('.grid-view-search')?.getBoundingClientRect();
  const expand = [...fieldset.querySelectorAll('button')].find((button) => button.textContent.trim() === labels.expandAll)?.getBoundingClientRect();
  const firstRow = fieldset.querySelector('ul')?.getBoundingClientRect();
  return {
    box: box && { width: Math.round(box.width), height: Math.round(box.height), top: Math.round(box.top), middle: Math.round(box.top + box.height / 2) },
    expand: expand && { middle: Math.round(expand.top + expand.height / 2), top: Math.round(expand.top) },
    treeTop: firstRow && Math.round(firstRow.top),
    fieldsetWidth: Math.round(fieldset.getBoundingClientRect().width),
  };
}, t.locations);

/** The form of a new access level on its «واحدها و فضاها» tab. */
async function openLevelPlaces(page, t) {
  await page.goto(`${BASE_URL}/access-levels`, { waitUntil: 'commit' });
  const add = page.getByRole('button', { name: t.accessLevels.addButton, exact: true });
  await add.waitFor({ timeout: 20000 });
  // On a narrow window the side menu stays open as the user left it; close it, as a phone user would.
  const menuToggle = page.locator('button[aria-controls="dashboard-side-menu"][aria-expanded="true"]');
  if (page.viewportSize().width < 640 && await menuToggle.count()) {
    await menuToggle.click();
    await page.waitForTimeout(400);
  }
  await add.click();
  const dialog = page.getByRole('dialog', { name: t.accessLevels.addTitle });
  await dialog.getByRole('tab', { name: t.accessLevels.tabs.places, exact: true }).click();
  const tree = dialog.locator('#accessLevelPlaces');
  await tree.locator('input[type=checkbox]').first().waitFor({ timeout: 20000 });
  return { dialog, tree };
}

// ---------- fa, light: the access level form ----------
{
  const { page, apiLog, shot, close } = await openSession();
  page.on('pageerror', (error) => pageErrors.push(error.message));
  const { dialog: levelDialog, tree } = await openLevelPlaces(page, fa);
  const search = tree.getByRole('textbox', { name: fa.buildings.tree.searchLabel, exact: true });
  const expandAll = tree.getByRole('button', { name: fa.locations.expandAll, exact: true });
  let layout = await toolbar(tree, fa);
  check('level form: search box and «باز کردن همه» on one row', Boolean(layout.box && layout.expand) && Math.abs(layout.box.middle - layout.expand.middle) <= 4, JSON.stringify(layout));
  check('level form: the box is compact (not the whole width)', layout.box.width <= 270 && layout.box.width < layout.fieldsetWidth / 2, `${layout.box.width}px of ${layout.fieldsetWidth}px`);
  check('level form: the box is as low as a grid search box', layout.box.height <= 40, `${layout.box.height}px`);
  check('level form: the tree starts under the row', layout.treeTop > layout.box.top + layout.box.height - 1);
  check('level form: placeholder names what is searched', await search.getAttribute('placeholder') === fa.buildings.tree.searchLabel);
  await shot('location-tree-row-fa');

  // Searching filters the tree and hides the expand buttons.
  await expandAll.click();
  const before = await tree.locator('input[type=checkbox]').count();
  const labels = await tree.locator('label').allInnerTexts();
  // a leaf (the last row): a group's own title would keep its whole subtree
  const word = labels.map((text) => text.trim()).filter((text) => text.length > 2).at(-1);
  await search.fill(word);
  await page.waitForTimeout(300);
  const after = await tree.locator('input[type=checkbox]').count();
  check('search: fewer rows, the searched one listed', after > 0 && after < before && (await tree.locator('label').allInnerTexts()).some((text) => text.includes(word)), `${before} → ${after} for «${word}»`);
  check('search: expand / collapse buttons hidden while searching', await expandAll.count() === 0);
  await shot('location-tree-row-searching-fa');
  await tree.getByRole('button', { name: fa.checkTree.clearSearch, exact: true }).click();
  check('× clears the box, gives the focus back and shows the whole tree', await search.inputValue() === '' && await search.evaluate((element) => element === document.activeElement)
    && await tree.locator('input[type=checkbox]').count() === before && await expandAll.isVisible());
  await search.fill(word);
  await search.press('Escape');
  await page.waitForTimeout(500);
  const staysOpen = await levelDialog.isVisible();
  check('Escape clears the box and leaves the form open', staysOpen && await search.inputValue() === '', staysOpen ? '' : 'the form closed');
  if (!staysOpen) await openLevelPlaces(page, fa);
  // Enter would send the form or, as its title is still empty, take the user to the empty field on the other tab.
  await search.fill(word);
  await search.press('Enter');
  await page.waitForTimeout(1500);
  check('Enter in the box neither saves the form nor leaves the tab', !apiLog.some((row) => row.url.includes('AccessLevel/Save')) && await levelDialog.isVisible() && await tree.isVisible());

  // The locations of a user group use the same tree.
  await page.goto(`${BASE_URL}/user-groups`, { waitUntil: 'commit' });
  await page.getByRole('button', { name: fa.userGroups.addButton, exact: true }).click();
  const dialog = page.getByRole('dialog', { name: fa.userGroups.addTitle });
  await chooseOption(dialog, '#userGroupAccessType', { value: '4' });
  const groupTree = dialog.locator('#userGroupLocations');
  await groupTree.locator('input[type=checkbox]').first().waitFor({ timeout: 20000 });
  layout = await toolbar(groupTree, fa);
  check('user group form: same row, compact box named for locations', Boolean(layout.box && layout.expand) && Math.abs(layout.box.middle - layout.expand.middle) <= 4 && layout.box.width <= 270
    && await groupTree.getByRole('textbox', { name: fa.locations.searchLabel, exact: true }).count() === 1, JSON.stringify(layout));
  check('user group form: no sideways scroll in the dialog', await dialog.evaluate((element) => element.scrollWidth <= element.clientWidth + 1));
  await shot('location-tree-row-user-group-fa');
  await close();
}

// ---------- en (dark), ar ----------
for (const [language, locale, colorScheme] of [['en', 'en-US', 'dark'], ['ar', 'ar-SA', 'light']]) {
  const t = locales[language];
  const { page, shot, close } = await openSession({ locale, colorScheme });
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await page.evaluate((lng) => localStorage.setItem('guardian.language', lng), language);
  const { tree } = await openLevelPlaces(page, t);
  const layout = await toolbar(tree, t);
  check(`${language}: one row, box translated`, Boolean(layout.box && layout.expand) && Math.abs(layout.box.middle - layout.expand.middle) <= 4
    && await tree.getByRole('textbox', { name: t.buildings.tree.searchLabel, exact: true }).count() === 1, JSON.stringify(layout));
  const sides = await tree.evaluate((fieldset, expandText) => {
    const box = fieldset.querySelector('.grid-view-search').getBoundingClientRect();
    const expand = [...fieldset.querySelectorAll('button')].find((button) => button.textContent.trim() === expandText).getBoundingClientRect();
    return { boxFirst: document.documentElement.dir === 'rtl' ? box.right > expand.right : box.left < expand.left };
  }, t.locations.expandAll);
  check(`${language}: the box at the start of the row, the buttons at its end`, sides.boxFirst);
  await shot(`location-tree-row-${language}`);
  await close();
}

// ---------- 390 px ----------
{
  const { page, shot, close } = await openSession();
  await page.setViewportSize({ width: 390, height: 800 });
  const { tree } = await openLevelPlaces(page, fa);
  const layout = await toolbar(tree, fa);
  check('390 px: the box takes the row, the buttons go under it, no sideways scroll',
    layout.fieldsetWidth > 250 && layout.box.width >= layout.fieldsetWidth - 40 && layout.expand.top >= layout.box.top + layout.box.height - 1
    && await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), JSON.stringify(layout));
  await shot('location-tree-row-narrow');
  await close();
}

check('no page errors', pageErrors.length === 0, pageErrors.slice(0, 3).join(' | '));
const failed = results.filter((result) => !result.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exitCode = failed.length ? 1 : 0;
