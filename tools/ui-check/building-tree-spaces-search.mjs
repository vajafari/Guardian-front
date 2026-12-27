// Live check of the buildings tree (/buildings): the spaces in it and its search box.
// - a space a unit owns is listed under that unit (the unit row opens to show them), a space of the building under its floor;
//   each row is «title (type)» with the icon of its type; an inactive space is dimmed and marked;
// - the search box filters the whole tree (buildings, floors, units, spaces), live, and opens the branches that lead to a match;
//   Persian digits find Latin ones; nothing found → a message; clear button / Escape; every building is read once;
// - a space added from a floor row shows up in the tree at once;
// - en (dark), ar and a 360 px window; a view-only user sees the same tree without write buttons.
// Test data: space PW-TREESP-1 on floor 3 of block A, deleted again at the end.
// Needs: dev server + backend, GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD (admin), GUARDIAN_UI_TEST_PASSWORD (pw_check_view_4),
// optional GUARDIAN_UI_URL / GUARDIAN_API_URL. node tools/ui-check/building-tree-spaces-search.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { BASE_URL, openSession } from './session.mjs';

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
const API = process.env.GUARDIAN_API_URL ?? 'https://localhost:44318';
const locales = Object.fromEntries(['fa', 'en', 'ar'].map((language) => [language,
  JSON.parse(readFileSync(new URL(`../../src/i18n/locales/${language}.json`, import.meta.url), 'utf8'))]));
const fa = locales.fa;
const SPACE_NUMBER = 'PW-TREESP-1';
const results = [];

function check(name, ok, detail = '') {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`);
}
function rows(query) {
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
const fill = (template, values) => template.replace(/\{\{(\w+)\}\}/g, (_, key) => values[key]);
const squash = (text) => text.replace(/\s+/g, ' ').trim();
const toPersianDigits = (text) => text.replace(/[0-9]/g, (digit) => '۰۱۲۳۴۵۶۷۸۹'[digit]);
const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// ---------- setup ----------
const { token } = await api('/api/core/Auth/Token', null, { userId: process.env.GUARDIAN_UI_USER, secret: process.env.GUARDIAN_UI_PASSWORD });
async function cleanup() {
  for (const [id] of rows(`SELECT LOWER(CAST(Id AS char(36))) FROM core.BuildingSpace WHERE SpaceNumber = '${SPACE_NUMBER}'`)) {
    await api(`/api/core/BuildingSpace/Delete/${id}`, token, {});
  }
}
/**
 * Saves the new space of the open form. The save waits (a dimmed button ignores the click) until the default elevator floors
 * of the space are read: they are ticked on their tab when they are.
 */
async function saveSpace(page) {
  await page.locator('#spaceElevatorFloors input:checked').first().waitFor({ state: 'attached', timeout: 15000 }).catch(() => {});
  await page.locator('form button[type=submit]:not(.cursor-not-allowed)').waitFor();
  const saved = page.waitForResponse((r) => r.url().includes('/BuildingSpace/Add'));
  await page.getByRole('dialog').getByRole('button', { name: fa.buildingSpaces.save, exact: true }).click();
  await saved;
}
await cleanup();
const buildings = await api('/api/core/Building/Search', token, {});
const details = new Map();
for (const building of buildings) details.set(building.id, await api(`/api/core/Building/GetById/${building.id}`, token));
const blockA = [...details.values()].find((building) => building.buildingNumber === 1);
const blockB = [...details.values()].find((building) => building.buildingNumber === 2);
const allSpaces = [...details.values()].flatMap((building) => building.spacesFullInfo);
const unitsOf = (building) => building.floorsFullInfo.flatMap((floor) => floor.unitsFullInfo);
const typeLabel = (t, space) => t.buildingSpaces.spaceTypes[space.spaceType];
const spaceText = (t, space) => fill(t.buildings.tree.spaceLabel, { title: space.title, type: typeLabel(t, space) });
console.log(`buildings ${buildings.length}; spaces ${allSpaces.length} (building A ${blockA.spacesFullInfo.length}, B ${blockB.spacesFullInfo.length})`);

const pageErrors = [];
const getByIdRequests = [];

// ---------- helpers ----------
const searchBox = (page, t) => page.getByLabel(t.buildings.tree.searchLabel, { exact: true });
const spaceRows = (scope) => scope.locator('li[data-tree-space]');
const buildingLi = (page, building) => page.locator('li.py-2').filter({ has: page.locator(`button[aria-controls="building-tree-${building.id}"]`) });
async function openTree(page, t) {
  const loaded = page.waitForResponse((r) => r.url().includes('/Building/Search'));
  await page.goto(`${BASE_URL}/buildings`, { waitUntil: 'commit' });
  await loaded;
  await page.getByRole('button', { name: t.buildings.tree.expandAll, exact: true }).waitFor();
}
async function expandAll(page, t) {
  await page.getByRole('button', { name: t.buildings.tree.expandAll, exact: true }).click();
  await page.waitForFunction(() => document.querySelectorAll('li[data-tree-space]').length > 100, null, { timeout: 30000 });
  await page.waitForTimeout(500);
}
const visibleSpaceCount = (page) => page.locator('li[data-tree-space]').count();

async function section(name, run) {
  try {
    await run();
  } catch (error) {
    check(`${name}: finished without an error`, false, String(error.message).split('\n')[0]);
  }
}

const { page, shot, close } = await openSession();
page.on('pageerror', (error) => pageErrors.push(error.message));
page.on('request', (request) => { if (request.url().includes('/Building/GetById/')) getByIdRequests.push(request.url()); });

try {
  // ===================================================================== spaces in the tree
  await section('tree spaces', async () => {
    await openTree(page, fa);
    check('search box on top of the tree', await searchBox(page, fa).isVisible());
    check('collapsed tree lists no space (and reads no building)', await visibleSpaceCount(page) === 0 && getByIdRequests.length === 0);
    await expandAll(page, fa);
    const total = allSpaces.length;
    check('expand all: every space of every building is listed exactly once (under its unit or its floor)', await visibleSpaceCount(page) === total, `${await visibleSpaceCount(page)} / ${total}`);

    // a unit that owns spaces: the spaces are inside that unit's row group, with «title (type)»
    const unit = unitsOf(blockA).find((candidate) => candidate.spacesFullInfo.length >= 3);
    const aLi = buildingLi(page, blockA);
    const unitName = fill(fa.buildings.tree.unitNumber, { number: new Intl.NumberFormat('fa', { useGrouping: false }).format(unit.title) });
    const unitLi = aLi.locator('li').filter({ has: page.locator(`button[aria-controls="building-tree-unit-${unit.id}"]`) }).last();
    const underUnit = await spaceRows(unitLi.locator(`#building-tree-unit-${unit.id}`)).evaluateAll((items) => items.map((item) => item.dataset.treeSpace));
    check(`unit ${unit.title}: its ${unit.spacesFullInfo.length} spaces are listed under it`, underUnit.length === unit.spacesFullInfo.length
      && unit.spacesFullInfo.every((space) => underUnit.includes(space.id)), `${underUnit.length}`);
    const unitText = squash(await unitLi.locator(`#building-tree-unit-${unit.id}`).innerText());
    check('each space row reads «title (type)»', unit.spacesFullInfo.every((space) => unitText.includes(spaceText(fa, space))), unitText.slice(0, 160));
    check('the unit row says how many spaces it owns', squash(await unitLi.locator(':scope > div').first().innerText()).includes(fill(fa.buildings.tree.spaceCount, { count: unit.spacesFullInfo.length })), unitName);
    const toggle = unitLi.locator(`button[aria-controls="building-tree-unit-${unit.id}"]`);
    check('the unit toggle is named «بستن واحد …» and open (expand all opened it)', await toggle.getAttribute('aria-expanded') === 'true'
      && (await toggle.getAttribute('aria-label')) === fill(fa.buildings.tree.collapse, { title: unitName }), String(await toggle.getAttribute('aria-label')));
    await toggle.click();
    check('closing the unit hides its spaces', await toggle.getAttribute('aria-expanded') === 'false' && await spaceRows(unitLi).count() === 0);
    await toggle.click();
    check('opening it shows them again', await spaceRows(unitLi).count() === unit.spacesFullInfo.length);

    // a space of the building (no owner unit) is under its floor, beside the units
    const loose = blockA.spacesFullInfo.find((space) => !space.ownerBuildingUnitId && space.buildingFloorId);
    check('data: block A has spaces without an owner unit', Boolean(loose));
    const floorList = page.locator(`#building-tree-floor-${loose.buildingFloorId} > ul`);
    const floorChildren = await floorList.locator(':scope > li[data-tree-space]').evaluateAll((items) => items.map((item) => item.dataset.treeSpace));
    const expectedOwnerless = blockA.floorsFullInfo.find((floor) => floor.id === loose.buildingFloorId).spacesFullInfo.filter((space) => !space.ownerBuildingUnitId).map((space) => space.id);
    check('a space of the building is a direct child of its floor (not under a unit)', floorChildren.length === expectedOwnerless.length && floorChildren.includes(loose.id), `${floorChildren.length} / ${expectedOwnerless.length}`);
    // and a unit-owned space on a parking floor is NOT listed under that floor
    const owned = blockA.spacesFullInfo.find((space) => space.ownerBuildingUnitId);
    const ownedFloorChildren = await page.locator(`#building-tree-floor-${owned.buildingFloorId} > ul > li[data-tree-space]`).evaluateAll((items) => items.map((item) => item.dataset.treeSpace));
    check('a space a unit owns is not repeated under its own floor', !ownedFloorChildren.includes(owned.id));
    // units without spaces have no toggle
    const bareUnit = unitsOf(blockA).find((candidate) => candidate.spacesFullInfo.length === 0);
    if (bareUnit) check('a unit without spaces has no toggle', await page.locator(`button[aria-controls="building-tree-unit-${bareUnit.id}"]`).count() === 0);
    // icons: parking and storage differ
    const iconOf = async () => page.locator('li[data-tree-space] svg').count();
    const parkingSvg = await spaceRows(unitLi).filter({ hasText: fa.buildingSpaces.spaceTypes[1] }).first().locator('svg').first().innerHTML();
    const storageSvg = await spaceRows(unitLi).filter({ hasText: fa.buildingSpaces.spaceTypes[2] }).first().locator('svg').first().innerHTML();
    check('each type has its own icon (parking ≠ storage)', parkingSvg.length > 20 && storageSvg.length > 20 && parkingSvg !== storageSvg && await iconOf() > 0);
    await shot('tree-spaces-fa');
    const treeBox = await page.locator('main ul.divide-y').boundingBox();
    check('the tree does not overflow the window sideways', await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), JSON.stringify(treeBox));
  });

  // ===================================================================== search
  await section('tree search', async () => {
    await openTree(page, fa);
    getByIdRequests.length = 0;
    const box = searchBox(page, fa);
    // a unit shows (and has a toggle) when its own number matches or one of the spaces it owns matches
    const named413 = (space) => `${space.spaceNumber} ${space.title}`.includes('413');
    const unit413 = [...details.values()].flatMap((building) => unitsOf(building))
      .filter((candidate) => candidate.spacesFullInfo.length > 0 && (String(candidate.title).includes('413') || candidate.spacesFullInfo.some(named413)));
    await box.fill(toPersianDigits('413'));
    await page.waitForFunction(() => document.querySelectorAll('li[data-tree-space]').length > 0, null, { timeout: 20000 });
    await page.waitForTimeout(600);
    check('typing searches at once (no Enter); each building is read once for it', getByIdRequests.length === buildings.length, `${getByIdRequests.length}`);
    const visibleUnits = await page.locator('button[aria-controls^="building-tree-unit-"]').count();
    check('«۴۱۳» (Persian digits) finds the units with spaces that name 413: open, their spaces listed', visibleUnits === unit413.length && visibleUnits > 0, `${visibleUnits} / ${unit413.length}`);
    const texts = await page.locator('li[data-tree-space]').allInnerTexts();
    check('every listed space is a match or belongs to a matching unit (here: it names 413)', texts.every((text) => /413/u.test(text.replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))))), `${texts.length} spaces`);
    const floorsShown = await page.locator('button[aria-controls^="building-tree-floor-"]').count();
    check('only the branches that lead to a match are shown (few floors, not all 23)', floorsShown > 0 && floorsShown < 23, `${floorsShown} floors`);
    await shot('tree-search-413-fa');

    // a precise space number
    await box.fill('p-413');
    await page.waitForTimeout(500);
    const expectedP = allSpaces.filter((space) => space.spaceNumber.toLowerCase().includes('p-413')).length;
    check('a space number («p-413») lists exactly the spaces with that number', await visibleSpaceCount(page) === expectedP && expectedP > 0, `${await visibleSpaceCount(page)} / ${expectedP}`);

    // a unit text matches its subtree: closed until opened by hand
    await box.fill(fill(fa.buildings.tree.unitNumber, { number: '413' }));
    await page.waitForTimeout(500);
    check('«واحد 413» finds that unit', await page.locator('button[aria-controls^="building-tree-unit-"]').count() > 0);

    // nothing found
    await box.fill('zzzz-not-there');
    await page.waitForTimeout(500);
    check('no match: a message instead of the tree', await page.getByText(fa.buildings.tree.noMatches, { exact: true }).isVisible() && await page.locator('li.py-2').count() === 0);
    // Escape clears; the tree is back, closed
    await box.press('Escape');
    check('Escape clears the search', await box.inputValue() === '' && await page.locator('li.py-2').count() === buildings.length);
    check('the cleared tree is closed again (nothing manual was opened)', await visibleSpaceCount(page) === 0);
    await box.fill(blockB.title);
    await page.waitForTimeout(400);
    check('a building title shows only that building (collapsed, since only the building itself matches)', await page.locator('li.py-2').count() === 1 && await visibleSpaceCount(page) === 0);
    await page.getByRole('button', { name: fa.buildings.tree.clearSearch, exact: true }).click();
    check('the clear button empties the box and shows every building', await box.inputValue() === '' && await page.locator('li.py-2').count() === buildings.length);
    // a floor title
    const parkingFloor = blockA.floorsFullInfo.find((floor) => floor.title.includes('پارکینگ'));
    if (parkingFloor) {
      await box.fill(parkingFloor.title);
      await page.waitForTimeout(500);
      check('a floor title shows its building and that floor', await page.locator('button[aria-controls^="building-tree-floor-"]').count() >= 1);
      await box.fill('');
    }
    // a space type word: «پارکینگ» lists parking spaces under their units/floors
    await box.fill(fa.buildingSpaces.spaceTypes[1]);
    await page.waitForTimeout(600);
    check('a type name («پارکینگ») lists spaces of that type', await visibleSpaceCount(page) > 100, `${await visibleSpaceCount(page)}`);
    await box.fill('');
    check('no further building reads happened (every building was read once)', getByIdRequests.length === buildings.length, `${getByIdRequests.length}`);
  });

  // ===================================================================== add a space from a floor row → in the tree
  await section('add space refresh', async () => {
    await openTree(page, fa);
    const floor3 = blockA.floorsFullInfo.find((floor) => floor.floorActualNumber === 3);
    await page.getByRole('button', { name: fa.buildings.tree.expandAll, exact: true }).click();
    await page.waitForFunction(() => document.querySelectorAll('li[data-tree-space]').length > 100, null, { timeout: 30000 });
    const before = await page.locator(`#building-tree-floor-${floor3.id} > ul > li[data-tree-space]`).count();
    await buildingLi(page, blockA).getByRole('button', { name: fill(fa.buildings.tree.addSpaceTo, { title: floor3.title }), exact: true }).click();
    await page.locator('#spaceTitle').waitFor();
    await page.fill('#spaceTitle', 'PW Tree Space Added');
    await page.fill('#spaceNumber', SPACE_NUMBER);
    await saveSpace(page);
    await page.waitForFunction((args) => document.querySelectorAll(`#building-tree-floor-${args.floorId} > ul > li[data-tree-space]`).length === args.expected, { floorId: floor3.id, expected: before + 1 }, { timeout: 15000 }).catch(() => {});
    const after = await page.locator(`#building-tree-floor-${floor3.id} > ul > li[data-tree-space]`).count();
    check('a space saved from the floor row appears under that floor without reloading the page', after === before + 1, `${before} → ${after}`);
    const addedText = squash(await page.locator(`#building-tree-floor-${floor3.id} > ul`).innerText());
    check('it reads «title (type)» with the default type', addedText.includes(fill(fa.buildings.tree.spaceLabel, { title: 'PW Tree Space Added', type: fa.buildingSpaces.spaceTypes[1] })), addedText.slice(-120));
    await cleanup();
    await openTree(page, fa);
  });

  // ===================================================================== search with a building that fails, counts, a change made while searching
  await section('tree search edge cases', async () => {
    // a building that cannot be read stays in the list while searching, with its error (it is not hidden); all the 413 matches are in
    // block B, so block A is the one that fails
    await page.route(`**/api/core/Building/GetById/${blockA.id}`, (route) => route.fulfill({
      status: 500, contentType: 'application/json', body: JSON.stringify({ errorCodes: [1], additionalInfo: '', stackTrace: '' }),
    }));
    await openTree(page, fa);
    await searchBox(page, fa).fill('413');
    await page.waitForFunction(() => document.querySelectorAll('li[data-tree-space]').length > 0, null, { timeout: 20000 });
    await page.waitForTimeout(600);
    const failedRow = buildingLi(page, blockA);
    check('a building that failed to load is still listed while searching, with its error and a retry button',
      await failedRow.count() === 1 && await failedRow.getByText(fa.buildings.detail.loadError, { exact: true }).isVisible()
      && await failedRow.getByRole('button', { name: fa.buildings.retry, exact: true }).isVisible());
    check('the other building shows its matches', await buildingLi(page, blockB).locator('li[data-tree-space]').count() > 0);
    await page.unroute(`**/api/core/Building/GetById/${blockA.id}`);
    // the retry reads it again: the error gives way to the building (which has no match for 413, so it leaves the list)
    const retryRequest = page.waitForRequest((r) => r.url().includes(`/Building/GetById/${blockA.id}`) && r.method() === 'GET');
    await failedRow.getByRole('button', { name: fa.buildings.retry, exact: true }).click();
    await retryRequest;
    await page.waitForFunction((id) => !document.querySelector(`button[aria-controls="building-tree-${id}"]`), blockA.id, { timeout: 15000 });
    check('retry: the building is read again and, with no match in it, leaves the list', await failedRow.count() === 0);

    // the count of a unit is what it owns, also while the search lists only the spaces that match
    const matches = (space, word) => `${spaceText(fa, space)} ${space.spaceNumber}`.toLowerCase().replace(/[\s\u200c]+/g, '').includes(word.toLowerCase());
    let pick = null;
    for (const unit of [...details.values()].flatMap((building) => unitsOf(building))) {
      for (const space of unit.spacesFullInfo) {
        const word = space.spaceNumber;
        const hit = unit.spacesFullInfo.filter((other) => matches(other, word)).length;
        if (unit.spacesFullInfo.length >= 2 && hit < unit.spacesFullInfo.length && !String(unit.title).includes(word)) { pick = { unit, word, hit }; break; }
      }
      if (pick) break;
    }
    check('data: a unit owns spaces that do not all match one space number', Boolean(pick));
    if (pick) {
      await searchBox(page, fa).fill(pick.word);
      await page.waitForTimeout(600);
      const unitLi = page.locator(`button[aria-controls="building-tree-unit-${pick.unit.id}"]`).locator('xpath=ancestor::li[1]');
      const unitText = squash(await unitLi.locator(':scope > div').first().innerText());
      check('searching a space number: the unit row still says how many spaces it owns (not how many matched)',
        unitText.includes(fill(fa.buildings.tree.spaceCount, { count: pick.unit.spacesFullInfo.length })), unitText);
      check('…while only the matching spaces are listed under it', await spaceRows(unitLi).count() === pick.hit, `${await spaceRows(unitLi).count()} / ${pick.hit}`);
    }
    await searchBox(page, fa).fill('');

    // a space added from a floor row while a search is on: the floor and the building open together and the tree does not blink
    const floor3 = blockA.floorsFullInfo.find((floor) => floor.floorActualNumber === 3);
    await searchBox(page, fa).fill(floor3.title);
    await page.waitForTimeout(600);
    const floorToggle = page.locator(`button[aria-controls="building-tree-floor-${floor3.id}"]`);
    check('data: the floor title finds the floor, closed (only its own title matched)', await floorToggle.count() === 1 && await floorToggle.getAttribute('aria-expanded') === 'false');
    await buildingLi(page, blockA).getByRole('button', { name: fill(fa.buildings.tree.addSpaceTo, { title: floor3.title }), exact: true }).click();
    await page.locator('#spaceTitle').waitFor();
    await page.fill('#spaceTitle', 'PW Tree Space Searching');
    await page.fill('#spaceNumber', SPACE_NUMBER);
    await page.locator('#spaceElevatorFloors input:checked').first().waitFor({ state: 'attached', timeout: 15000 }).catch(() => {});
    await page.route(`**/api/core/Building/GetById/${blockA.id}`, async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 2000));
      await route.continue();
    });
    await saveSpace(page);
    await page.waitForTimeout(700);
    check('both the floor and its building are open after the save (two changes in one handler both count)',
      await floorToggle.getAttribute('aria-expanded') === 'true' && await page.locator(`button[aria-controls="building-tree-${blockA.id}"]`).getAttribute('aria-expanded') === 'true');
    check('while the building is read again, what was shown stays (no spinner)',
      await buildingLi(page, blockA).locator('[aria-busy="true"]').count() === 0 && await page.locator(`#building-tree-floor-${floor3.id} > ul > li`).count() > 0);
    await page.waitForFunction((args) => [...document.querySelectorAll(`#building-tree-floor-${args.floorId} li[data-tree-space]`)].some((li) => li.textContent.includes('PW Tree Space Searching')),
      { floorId: floor3.id }, { timeout: 15000 });
    check('then the new space is listed under the floor', true);
    await page.unroute(`**/api/core/Building/GetById/${blockA.id}`);

    // the clear button puts the cursor back in the box
    await page.getByRole('button', { name: fa.buildings.tree.clearSearch, exact: true }).click();
    check('the clear button gives the focus back to the search box', await searchBox(page, fa).evaluate((element) => element === document.activeElement));
    await cleanup();
    await openTree(page, fa);
  });

  // ===================================================================== languages and a narrow window
  for (const [language, colorScheme] of [['en', 'dark'], ['ar', 'light']]) {
    await section(`tree ${language}`, async () => {
      const t = locales[language];
      const session = await openSession({ locale: language === 'ar' ? 'ar-SA' : 'en-US', colorScheme });
      session.page.on('pageerror', (error) => pageErrors.push(error.message));
      try {
        await session.page.evaluate((lang) => localStorage.setItem('i18nextLng', lang), language);
        await openTree(session.page, t);
        check(`${language}: the search box is translated`, await searchBox(session.page, t).isVisible());
        await expandAll(session.page, t);
        const unit = unitsOf(blockA).find((candidate) => candidate.spacesFullInfo.length >= 2);
        const text = squash(await session.page.locator(`#building-tree-unit-${unit.id}`).innerText());
        check(`${language}: a space reads «title (type)» in the language's type name`, unit.spacesFullInfo.every((space) => text.includes(spaceText(t, space))), text.slice(0, 120));
        await searchBox(session.page, t).fill('p-413');
        await session.page.waitForTimeout(500);
        check(`${language}: search works`, await visibleSpaceCountOf(session.page) > 0);
        await session.shot(`tree-spaces-${language}`);
        check(`${language}: no sideways scroll`, await session.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
      } finally {
        await session.close();
      }
    });
  }
  await section('tree narrow', async () => {
    const session = await openSession({});
    session.page.on('pageerror', (error) => pageErrors.push(error.message));
    try {
      await session.page.setViewportSize({ width: 360, height: 720 });
      await openTree(session.page, fa);
      await searchBox(session.page, fa).fill('413');
      await session.page.waitForFunction(() => document.querySelectorAll('li[data-tree-space]').length > 0, null, { timeout: 20000 });
      await session.page.waitForTimeout(500);
      check('360 px: the search box and the tree fit (no sideways scroll)', await session.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)
        && await searchBox(session.page, fa).isVisible());
      await session.shot('tree-spaces-narrow');
    } finally {
      await session.close();
    }
  });

  // ===================================================================== a view-only user
  await section('tree view-only user', async () => {
    const password = process.env.GUARDIAN_UI_TEST_PASSWORD;
    if (!password) {
      check('view-only user (skipped: no GUARDIAN_UI_TEST_PASSWORD)', true);
      return;
    }
    const session = await openSession({ user: 'pw_check_view_4', password });
    session.page.on('pageerror', (error) => pageErrors.push(error.message));
    try {
      await openTree(session.page, fa);
      await session.page.getByRole('button', { name: fa.buildings.tree.expandAll, exact: true }).click();
      await session.page.waitForFunction(() => document.querySelectorAll('li[data-tree-space]').length > 100, null, { timeout: 30000 });
      check('view-only user: the tree lists the spaces and has the search box', await searchBox(session.page, fa).isVisible() && await session.page.locator('li[data-tree-space]').count() > 100);
      check('view-only user: no add / edit / delete buttons', await session.page.getByRole('button', { name: new RegExp(`^${escapeRegExp(fa.buildings.tree.addFloorTo.split('{{')[0])}`, 'u') }).count() === 0
        && await session.page.getByRole('button', { name: fa.common.delete, exact: true }).count() === 0);
    } finally {
      await session.close();
    }
  });

  check('no page errors', pageErrors.length === 0, pageErrors.join(' | '));
} finally {
  await close();
  await cleanup();
}
async function visibleSpaceCountOf(target) {
  return target.locator('li[data-tree-space]').count();
}
const failed = results.filter((result) => !result.ok);
console.log(`${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
