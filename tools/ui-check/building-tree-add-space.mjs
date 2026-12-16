// "Add space" next to "Add unit" on every floor row of the buildings tree, and the bigger unit / space dialogs.
// Test data: one space "PW Add Space Check" (number PW-ADDSP-1) on floor 3 of block A; deleted again at the end (also when a check fails).
// Needs: dev server, backend, GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD (admin) and GUARDIAN_UI_TEST_PASSWORD (the password of
// pw_check_view_4, pw_check_edit_4, pw_check_none: users in the groups "PW View 4" / "PW Edit 4" / "PW None", menu code 4).
// node tools/ui-check/building-tree-add-space.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { BASE_URL, openSession } from './session.mjs';
import { chooseOption, selectedLabel, selectedValue, waitForOptions } from './searchable-select.mjs';

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
const API = process.env.GUARDIAN_API_URL ?? 'https://localhost:44318';
const locales = Object.fromEntries(['fa', 'en', 'ar'].map((language) => [language,
  JSON.parse(readFileSync(new URL(`../../src/i18n/locales/${language}.json`, import.meta.url), 'utf8'))]));
const TEST_PASSWORD = process.env.GUARDIAN_UI_TEST_PASSWORD;
const SPACE_TITLE = 'PW Add Space Check';
const SPACE_NUMBER = 'PW-ADDSP-1';
const FLOOR_TITLE = 'طبقه 3'; // floor titles are data, they do not follow the UI language
const BLOCK_A = 'بلوک A';
const BLOCK_B = 'بلوک B';
let failures = 0;

function check(name, ok, detail = '') {
  if (!ok) failures += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`);
}

/** Rows of a query as arrays of columns (numbers and ids only: sqlcmd prints this DB's Persian text as '?'). */
function sql(query) {
  const output = execFileSync('sqlcmd', ['-S', '.', '-U', 'sa', '-P', 'master', '-d', 'Guardian', '-C', '-h', '-1', '-W', '-s', '|', '-f', '65001',
    '-Q', `SET NOCOUNT ON; ${query}`], { encoding: 'utf8' }).trim();
  return output ? output.split(/\r?\n/).filter(Boolean).map((line) => line.split('|')) : [];
}

async function api(path, token, body) {
  const response = await fetch(`${API}${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`${path} ${response.status} ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : null;
}

async function deleteTestSpaces() {
  const { token } = await api('/api/core/Auth/Token', null, { userId: process.env.GUARDIAN_UI_USER, secret: process.env.GUARDIAN_UI_PASSWORD });
  for (const [id] of sql(`SELECT CAST(Id AS char(36)) FROM core.BuildingSpace WHERE SpaceNumber LIKE 'PW-ADDSP-%'`)) {
    await api(`/api/core/BuildingSpace/Delete/${id}`, token, {});
  }
}

const fill = (template, values) => template.replace(/\{\{(\w+)\}\}/g, (_, key) => values[key]);
const prefixOf = (template) => new RegExp(`^${template.split('{{')[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);

/** Opens /buildings, expands everything and waits until the floors of both blocks are in the page. */
async function openTree(page, t) {
  const search = page.waitForResponse((response) => response.url().includes('/Building/Search'));
  await page.goto(`${BASE_URL}/buildings`, { waitUntil: 'commit' });
  await search;
  await page.getByRole('button', { name: t.buildings.tree.expandAll, exact: true }).click();
  await page.waitForFunction(() => document.querySelectorAll('button[aria-controls^="building-tree-floor-"]').length > 20, null, { timeout: 30000 });
  await page.waitForTimeout(500);
}

const openDialogs = (page) => page.getByRole('dialog').count();
const content = (page) => page.locator('.dialog-content').last();
const heading = async (page) => (await content(page).locator('h4').first().textContent()).trim();
async function contentBox(page) {
  await page.waitForTimeout(700); // the dialog scales up while it opens
  return content(page).boundingBox();
}
/** The chosen option's text; «—» when nothing is chosen (the drop-down then shows its «انتخاب کنید» placeholder). */
const selectedText = async (page, selector) => (await selectedValue(page, selector) ? selectedLabel(page, selector) : '—');
/** Building, floor and owner of a space are on the dialog's placement tab. */
const openPlacementTab = async (page, t) => {
  await page.getByRole('dialog').getByRole('tab', { name: t.buildingSpaces.formSections.placement, exact: true }).click();
  await page.waitForTimeout(150);
};
/** The floor drop-down lists a building's floors only after they were loaded. */
const floorsLoaded = (page) => waitForOptions(page, '#spaceFloor', 2);
const near = (value, expected) => Math.abs(value - expected) <= 2;

// ---------- fa / light, full admin ----------
async function adminFa() {
  const t = locales.fa;
  const { page, shot, close } = await openSession({ locale: 'fa-IR', colorScheme: 'light' });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const addRequests = [];
  page.on('request', (request) => { if (request.url().includes('/BuildingSpace/Add')) addRequests.push(request); });
  try {
    await openTree(page, t);
    const unitLabel = fill(t.buildings.tree.addUnitTo, { title: FLOOR_TITLE });
    const spaceLabel = fill(t.buildings.tree.addSpaceTo, { title: FLOOR_TITLE });
    const spaceButton = page.getByRole('button', { name: spaceLabel, exact: true }).first();
    const labels = await spaceButton.locator('xpath=..').locator(':scope > *').evaluateAll((nodes) => nodes.map((node) => node.getAttribute('aria-label')));
    check('floor row: add unit, add space, edit, delete (no details)',
      labels.length === 4 && labels[0] === unitLabel && labels[1] === spaceLabel
      && labels[2] === fill(t.buildings.tree.editFloor, { title: FLOOR_TITLE }) && labels[3] === fill(t.buildings.tree.deleteFloor, { title: FLOOR_TITLE }), labels.join(' | '));
    check('add space button shows its text', (await spaceButton.innerText()).trim() === t.buildingSpaces.addButton);
    const spaceButtons = await page.getByRole('button', { name: prefixOf(t.buildings.tree.addSpaceTo) }).count();
    const unitButtons = await page.getByRole('button', { name: prefixOf(t.buildings.tree.addUnitTo) }).count();
    const floorTotal = Number(String(sql('SELECT COUNT(*) FROM core.BuildingFloor')));
    check(`every floor row has both buttons (one pair per floor: ${floorTotal} floors)`, spaceButtons === floorTotal && unitButtons === floorTotal, `space ${spaceButtons}, unit ${unitButtons}`);

    // --- open: building and floor are preset, the dialog is bigger
    await spaceButton.click();
    check('dialog heading is "add space" (a new object has no name)', await heading(page) === t.buildingSpaces.addTitle, await heading(page));
    await floorsLoaded(page);
    await page.waitForTimeout(400);
    check('the dialog opens on the details tab; building and floor are on the placement tab', await page.getByRole('dialog').getByRole('tab', { selected: true }).innerText() === t.buildingSpaces.formSections.details
      && !(await page.locator('#spaceBuilding').isVisible()));
    await openPlacementTab(page, t);
    check('placement tab shows the preset building and floor', await page.locator('#spaceBuilding').isVisible() && await page.locator('#spaceFloor').isVisible());
    check('building is preset to block A', await selectedText(page, '#spaceBuilding') === BLOCK_A, String(await selectedText(page, '#spaceBuilding')));
    check('floor is preset to floor 3', await selectedText(page, '#spaceFloor') === FLOOR_TITLE, String(await selectedText(page, '#spaceFloor')));
    const box = await contentBox(page);
    check('space dialog is 800 wide and 852 high at a 900 px window (58rem, capped by the window)', near(box.width, 800) && near(box.height, 852), `${box.width} x ${box.height}`);
    await shot('tree-add-space-dialog');

    // --- cancel / Escape send nothing
    await page.getByRole('dialog').getByRole('button', { name: t.common.cancel, exact: true }).click();
    await page.waitForTimeout(500);
    check('cancel closes the dialog without a request', await openDialogs(page) === 0 && addRequests.length === 0);
    await spaceButton.click();
    await page.waitForTimeout(500);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);
    check('Escape closes the dialog without a request', await openDialogs(page) === 0 && addRequests.length === 0);

    // --- save: the new space lands on block A, floor 3
    await spaceButton.click();
    await floorsLoaded(page);
    await page.waitForTimeout(400);
    check('reopened dialog is preset again and empty', await selectedText(page, '#spaceFloor') === FLOOR_TITLE && await page.inputValue('#spaceTitle') === '');
    await page.fill('#spaceTitle', SPACE_TITLE);
    await page.fill('#spaceNumber', SPACE_NUMBER);
    const saved = page.waitForResponse((response) => response.url().includes('/BuildingSpace/Add'));
    await page.getByRole('dialog').getByRole('button', { name: t.buildingSpaces.save, exact: true }).click();
    const response = await saved;
    const body = addRequests.at(-1)?.postDataJSON();
    const [[floorId]] = sql(`SELECT LOWER(CAST(f.Id AS char(36))) FROM core.BuildingFloor f JOIN core.Building b ON b.Id = f.BuildingId WHERE b.BuildingNumber = 1 AND f.FloorActualNumber = 3`);
    const [[buildingId]] = sql(`SELECT LOWER(CAST(Id AS char(36))) FROM core.Building WHERE BuildingNumber = 1`);
    check('save succeeds', response.status() === 200, String(response.status()));
    check('request carries block A, floor 3 and no owner unit', body?.buildingId?.toLowerCase() === buildingId && body?.buildingFloorId?.toLowerCase() === floorId && body?.ownerBuildingUnitId === null, JSON.stringify(body?.buildingFloorId));
    await page.waitForTimeout(700);
    check('dialog closes after the save', await openDialogs(page) === 0);
    const rows = sql(`SELECT s.SpaceType, s.SpaceNature, f.FloorActualNumber, b.BuildingNumber, ISNULL(CAST(s.OwnerBuildingUnitId AS varchar(40)), 'none')
      FROM core.BuildingSpace s JOIN core.BuildingFloor f ON f.Id = s.BuildingFloorId JOIN core.Building b ON b.Id = s.BuildingId WHERE s.SpaceNumber = '${SPACE_NUMBER}'`);
    check('database row: block A, floor 3, building-owned, parking / exclusive', rows.length === 1 && rows[0].join('|') === '1|1|3|1|none', JSON.stringify(rows));

    // --- the same number again: the backend refuses, the dialog shows the translated message and stays open
    await spaceButton.click();
    await floorsLoaded(page);
    await page.waitForTimeout(400);
    await page.fill('#spaceTitle', `${SPACE_TITLE} 2`);
    await page.fill('#spaceNumber', SPACE_NUMBER);
    await page.getByRole('dialog').getByRole('button', { name: t.buildingSpaces.save, exact: true }).click();
    await page.getByText(t.buildingSpaces.errors['number-already-exists'], { exact: true }).waitFor({ timeout: 10000 });
    check('duplicate number: translated error, dialog stays open, no second row',
      await openDialogs(page) === 1 && Number(sql(`SELECT COUNT(*) FROM core.BuildingSpace WHERE SpaceNumber = '${SPACE_NUMBER}'`)[0][0]) === 1);
    await shot('tree-add-space-error');

    // --- changing the building inside the dialog resets the floor and lists the other block's floors
    await openPlacementTab(page, t);
    await chooseOption(page, '#spaceBuilding', { label: BLOCK_B });
    // Block B's floors (read from the database: the count changes when floors are added).
    const blockBFloors = String(sql(`SELECT COUNT(*) FROM core.BuildingFloor f JOIN core.Building b ON b.Id = f.BuildingId WHERE b.Title = N'${BLOCK_B}'`));
    await page.waitForFunction((count) => document.querySelector('#spaceFloor')?.dataset.optionCount === count, blockBFloors, { timeout: 15000 })
      .catch(async (error) => {
        console.log('floor options:', await page.locator('#spaceFloor').getAttribute('data-option-count'), 'expected', blockBFloors);
        throw error;
      });
    check(`other building: floor reset to "—", block B's ${blockBFloors} floors listed`, await selectedText(page, '#spaceFloor') === '—');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);

    // --- the unit dialogs next to it: add still works, edit and view are bigger
    await page.getByRole('button', { name: unitLabel, exact: true }).first().click();
    await page.waitForTimeout(500);
    check('add unit still opens as "add unit"', await heading(page) === t.buildingUnits.addTitle, await heading(page));
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);
    await page.locator('button[aria-label^="ویرایش واحد"]').first().click();
    const unitBox = await contentBox(page);
    check('unit form dialog is 800 wide and 800 high (50rem)', near(unitBox.width, 800) && near(unitBox.height, 800), `${unitBox.width} x ${unitBox.height}`);
    check('unit edit heading carries the unit number', (await heading(page)).startsWith(`${t.buildingUnits.editTitle} - `), await heading(page));
    await shot('tree-unit-dialog');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);

    // --- the spaces page: its own add / edit / view dialogs
    const grid = page.waitForResponse((response) => response.url().includes('/BuildingSpace/GridView'));
    await page.goto(`${BASE_URL}/building-spaces`, { waitUntil: 'commit' });
    await grid;
    await page.waitForTimeout(800);
    await page.getByRole('button', { name: t.buildingSpaces.addButton, exact: true }).click();
    await page.waitForTimeout(400);
    check('spaces page: a new space starts without a preset (nothing left over from the tree)', await selectedText(page, '#spaceBuilding') === '—' && await selectedText(page, '#spaceFloor') === '—');
    const pageBox = await contentBox(page);
    check('spaces page: form dialog is 800 x 852', near(pageBox.width, 800) && near(pageBox.height, 852), `${pageBox.width} x ${pageBox.height}`);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);
    await page.locator(`button[aria-label="${t.buildingSpaces.editTitle}"]`).first().click();
    await page.waitForTimeout(1500);
    check('spaces page: edit opens with the space\'s own name and building', (await heading(page)).startsWith(`${t.buildingSpaces.editTitle} - `) && await selectedText(page, '#spaceBuilding') !== '—',
      `${await heading(page)} / ${await selectedText(page, '#spaceBuilding')}`);
    const editBox = await contentBox(page);
    check('spaces page: edit dialog is 800 x 852', near(editBox.width, 800) && near(editBox.height, 852), `${editBox.width} x ${editBox.height}`);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);
    await page.locator(`button[aria-label="${t.buildingSpaces.viewTitle}"]`).first().click();
    const spaceViewBox = await contentBox(page);
    check('space view dialog is 680 wide (was 560)', near(spaceViewBox.width, 680), String(spaceViewBox.width));
    await shot('space-view-dialog');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);

    // --- the floor page uses the same unit form and view dialogs
    const floorLoaded = page.waitForResponse((response) => response.url().toLowerCase().includes(`/buildingfloor/getbyid/${floorId}`));
    await page.goto(`${BASE_URL}/floors/${floorId}`, { waitUntil: 'commit' });
    await floorLoaded;
    await page.locator('tbody tr').first().waitFor();
    await page.getByRole('button', { name: t.buildingUnits.addButton, exact: true }).click();
    const floorAddBox = await contentBox(page);
    check('floor page: add unit opens as "add unit", 800 x 800', await heading(page) === t.buildingUnits.addTitle && near(floorAddBox.width, 800) && near(floorAddBox.height, 800),
      `${await heading(page)} ${floorAddBox.width} x ${floorAddBox.height}`);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);
    await page.locator('tbody tr').first().locator('button').nth(1).click();
    const floorEditBox = await contentBox(page);
    check('floor page: edit unit carries the unit number, 800 x 800', (await heading(page)).startsWith(`${t.buildingUnits.editTitle} - `) && near(floorEditBox.width, 800) && near(floorEditBox.height, 800),
      `${await heading(page)} ${floorEditBox.width} x ${floorEditBox.height}`);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);
    await page.locator('tbody tr').first().locator('button').nth(0).click();
    const floorViewBox = await contentBox(page);
    check('floor page: unit view dialog is 680 wide', near(floorViewBox.width, 680), String(floorViewBox.width));
    check('no page errors', errors.length === 0, errors.join(' | '));
  } finally {
    await close();
  }
}

// ---------- en / dark and ar / light: texts, layout, narrow screen ----------
async function otherLanguage(language, colorScheme, locale) {
  const t = locales[language];
  const tag = `${language}/${colorScheme}`;
  const { page, shot, close } = await openSession({ locale, colorScheme });
  try {
    await page.addInitScript((lng) => localStorage.setItem('guardian.language', lng), language);
    await openTree(page, t);
    const button = page.getByRole('button', { name: fill(t.buildings.tree.addSpaceTo, { title: FLOOR_TITLE }), exact: true }).first();
    check(`${tag}: add space button shows "${t.buildingSpaces.addButton}"`, (await button.count()) === 1 && (await button.innerText()).trim() === t.buildingSpaces.addButton);
    await button.scrollIntoViewIfNeeded();
    await shot(`tree-add-space-row-${language}-${colorScheme}`);
    await button.click();
    await floorsLoaded(page);
    await page.waitForTimeout(700);
    check(`${tag}: dialog heading "${t.buildingSpaces.addTitle}", block A / floor 3 preset`,
      await heading(page) === t.buildingSpaces.addTitle && await selectedText(page, '#spaceBuilding') === BLOCK_A && await selectedText(page, '#spaceFloor') === FLOOR_TITLE);
    await shot(`tree-add-space-dialog-${language}-${colorScheme}`);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);

    if (language === 'ar') {
      // Narrow screens: the floor row's buttons wrap instead of pushing the page sideways. With the side menu open the tree was
      // already cramped (unit rows overflow), so there it only has to be no worse than without the add-space buttons.
      const sideMenuToggle = page.locator('button[aria-controls="dashboard-side-menu"]').first();
      const setSideMenu = async (open) => {
        if (await page.locator('#dashboard-side-menu').isVisible() !== open) {
          await sideMenuToggle.click();
          await page.waitForTimeout(400);
        }
      };
      const overflowOf = () => page.evaluate(() => {
        const main = document.querySelector('main');
        return main.scrollWidth - main.clientWidth;
      });
      const addSpaceSelector = `button[aria-label^="${t.buildings.tree.addSpaceTo.split('{{')[0]}"]`;
      const withoutAddSpaceButtons = async (measure) => {
        await page.evaluate((selector) => {
          const style = document.createElement('style');
          style.id = 'probe-without-add-space';
          style.textContent = `${selector} { display: none !important; }`;
          document.head.append(style);
        }, addSpaceSelector);
        await page.waitForTimeout(200);
        const result = await measure();
        await page.evaluate(() => document.getElementById('probe-without-add-space')?.remove());
        return result;
      };
      for (const width of [480, 390, 360]) {
        await page.setViewportSize({ width, height: 900 });
        await setSideMenu(false);
        await page.waitForTimeout(300);
        const hiddenMenu = await overflowOf();
        check(`narrow screen (${width} px, side menu hidden): the floor rows do not overflow sideways`, hiddenMenu <= 1, `${hiddenMenu}px`);
        if (width === 390) {
          await button.scrollIntoViewIfNeeded();
          await shot('tree-add-space-row-narrow');
        }
        await setSideMenu(true);
        await page.waitForTimeout(300);
        const withButtons = await overflowOf();
        const without = await withoutAddSpaceButtons(overflowOf);
        check(`narrow screen (${width} px, side menu open): no worse than without the add-space buttons`, withButtons <= without + 1, `${withButtons}px, without ${without}px`);
      }
      await setSideMenu(false);
      await button.click();
      await floorsLoaded(page);
      await page.waitForTimeout(700);
      const narrow = await content(page).boundingBox();
      check('narrow screen (360 px): the space dialog fits the screen', narrow.width <= 360 && narrow.x >= -1, `${narrow.width} wide at x=${narrow.x}`);
      await shot('tree-add-space-dialog-narrow');
    }
  } finally {
    await close();
  }
}

// ---------- permissions ----------
async function permissions() {
  const t = locales.fa;
  if (!TEST_PASSWORD) { console.log('SKIP  permission users (GUARDIAN_UI_TEST_PASSWORD not set)'); return; }
  const floorCount = Number(String(sql('SELECT COUNT(*) FROM core.BuildingFloor')));
  for (const [user, canEdit] of [['pw_check_view_4', false], ['pw_check_edit_4', true]]) {
    const { page, close } = await openSession({ locale: 'fa-IR', user, password: TEST_PASSWORD });
    try {
      await openTree(page, t);
      const space = await page.getByRole('button', { name: prefixOf(t.buildings.tree.addSpaceTo) }).count();
      const unit = await page.getByRole('button', { name: prefixOf(t.buildings.tree.addUnitTo) }).count();
      check(`${user}: add space ${canEdit ? 'shown' : 'hidden'} together with add unit`, canEdit ? space === floorCount && unit === floorCount : space === 0 && unit === 0, `space ${space}, unit ${unit}`);
      if (canEdit) {
        await page.getByRole('button', { name: fill(t.buildings.tree.addSpaceTo, { title: FLOOR_TITLE }), exact: true }).first().click();
        await floorsLoaded(page);
        await page.waitForTimeout(400);
        check(`${user}: the dialog opens with block A / floor 3`, await selectedText(page, '#spaceBuilding') === BLOCK_A && await selectedText(page, '#spaceFloor') === FLOOR_TITLE);
      }
    } finally {
      await close();
    }
  }
  const { page, close } = await openSession({ locale: 'fa-IR', user: 'pw_check_none', password: TEST_PASSWORD });
  try {
    await page.goto(`${BASE_URL}/buildings`, { waitUntil: 'commit' });
    await page.waitForTimeout(3000);
    const tree = await page.getByRole('button', { name: t.buildings.tree.expandAll, exact: true }).count();
    check('pw_check_none: no tree and no buttons on /buildings', tree === 0, (await page.locator('main').innerText()).replace(/\s+/g, ' ').slice(0, 100));
  } finally {
    await close();
  }
}

try {
  await adminFa();
  await otherLanguage('en', 'dark', 'en-US');
  await otherLanguage('ar', 'light', 'ar-SA');
  await permissions();
} finally {
  await deleteTestSpaces();
  check('test space deleted again', Number(sql(`SELECT COUNT(*) FROM core.BuildingSpace WHERE SpaceNumber LIKE 'PW-ADDSP-%'`)[0][0]) === 0);
}
console.log(failures ? `\n${failures} FAILED` : '\nall passed');
process.exitCode = failures ? 1 : 0;
