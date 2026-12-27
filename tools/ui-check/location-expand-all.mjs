// "Expand all" / "collapse all" on the locations page and in the location tree of the user group form (LocationTreeSelect).
// node tools/ui-check/location-expand-all.mjs   (env GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD)
import { readFileSync } from 'node:fs';
import { BASE_URL, openSession } from './session.mjs';
import { chooseOption } from './searchable-select.mjs';

const locales = Object.fromEntries(['fa', 'en', 'ar'].map((language) => [language,
  JSON.parse(readFileSync(new URL(`../../src/i18n/locales/${language}.json`, import.meta.url), 'utf8'))]));
let failures = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failures += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`);
};

/** Toggle buttons of the branches that have sub-locations → their aria-expanded values. */
const toggleStates = (scope) => scope.locator('button[aria-expanded]').evaluateAll((nodes) => nodes.map((node) => node.getAttribute('aria-expanded')));
const rowCount = (scope) => scope.locator('li').count();

async function runOne(language, colorScheme) {
  const text = locales[language].locations;
  const { page, shot, close } = await openSession({ locale: language === 'fa' ? 'fa-IR' : language === 'ar' ? 'ar-SA' : 'en-US', colorScheme });
  const tag = `${language}/${colorScheme}`;
  try {
    await page.evaluate(() => 0);
    await page.addInitScript((lng) => localStorage.setItem('i18nextLng', lng), language);
    // ---------- locations page ----------
    const loaded = page.waitForResponse((response) => response.url().includes('/Location/GetAll'));
    await page.goto(`${BASE_URL}/locations`, { waitUntil: 'commit' });
    await loaded;
    const expandAll = page.getByRole('button', { name: text.expandAll, exact: true });
    const collapseAll = page.getByRole('button', { name: text.collapseAll, exact: true });
    await expandAll.waitFor();
    const list = page.locator('main ul').first();
    const initialRows = await rowCount(list);
    await collapseAll.click();
    const collapsed = await toggleStates(list);
    check(`${tag} locations page: collapse all closes every branch (incl. roots)`, collapsed.length > 0 && collapsed.every((v) => v === 'false'), `${collapsed.length} toggles, ${await rowCount(list)} rows`);
    const collapsedRows = await rowCount(list);
    await expandAll.click();
    const expanded = await toggleStates(list);
    const expandedRows = await rowCount(list);
    check(`${tag} locations page: expand all opens every branch`, expanded.every((v) => v === 'true'), `${expanded.length} toggles, ${expandedRows} rows`);
    check(`${tag} locations page: rows grow on expand`, expandedRows >= initialRows && expandedRows > collapsedRows, `collapsed ${collapsedRows}, initial ${initialRows}, expanded ${expandedRows}`);
    // A single branch can still be toggled by hand after "collapse all".
    await collapseAll.click();
    await list.locator('button[aria-expanded]').first().click();
    check(`${tag} locations page: one branch toggles by hand after collapse all`, (await toggleStates(list))[0] === 'true');
    await shot(`location-expand-all-page-${language}-${colorScheme}`);

    // ---------- user group form (a custom access type): location tree ----------
    await page.goto(`${BASE_URL}/user-groups`, { waitUntil: 'commit' });
    await page.getByRole('button', { name: locales[language].userGroups.addButton, exact: true }).click();
    const dialog = page.getByRole('dialog', { name: locales[language].userGroups.addTitle });
    await chooseOption(dialog, '#userGroupAccessType', { value: '4' });
    const tree = dialog.locator('#userGroupLocations');
    await tree.locator('input[type=checkbox]').first().waitFor();
    const treeExpandAll = tree.getByRole('button', { name: text.expandAll, exact: true });
    const treeCollapseAll = tree.getByRole('button', { name: text.collapseAll, exact: true });
    check(`${tag} user group form: buttons shown`, (await treeExpandAll.count()) === 1 && (await treeCollapseAll.count()) === 1);
    await treeCollapseAll.click();
    const treeCollapsed = await toggleStates(tree);
    check(`${tag} user group form: collapse all`, treeCollapsed.length > 0 && treeCollapsed.every((v) => v === 'false'), `${treeCollapsed.length} toggles`);
    await treeExpandAll.click();
    const treeExpanded = await toggleStates(tree);
    check(`${tag} user group form: expand all`, treeExpanded.every((v) => v === 'true'), `${treeExpanded.length} toggles, ${await rowCount(tree)} rows`);
    // Clicking the buttons must not submit the form or change the selection.
    check(`${tag} user group form: still open, nothing ticked`, await dialog.isVisible()
      && (await tree.locator('input[type=checkbox]:checked').count()) === 0);
    await shot(`location-expand-all-user-group-${language}-${colorScheme}`);
  } finally {
    await close();
  }
}

await runOne('fa', 'light');
await runOne('en', 'dark');
await runOne('ar', 'light');
console.log(failures ? `\n${failures} FAILED` : '\nall passed');
process.exitCode = failures ? 1 : 0;
