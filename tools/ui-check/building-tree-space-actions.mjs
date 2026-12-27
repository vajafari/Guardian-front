// Edit and delete on the space rows of the buildings tree (/buildings), like the unit rows; the tree has no details buttons at all:
// - every space row (under its unit, under its floor, among the spaces without a floor) ends with edit and delete;
//   no row (building, floor, unit, space) has a details button or opens details when clicked;
// - edit opens the space form with the saved space (heading «ویرایش فضا - title»), keeps its access level, and the tree shows the
//   change at once — also when the space moves to another floor, out of «spaces without a floor», or to the other building;
// - delete asks first (cancel keeps it), removes the space, and shows the space errors (calendar, dependents, network) in the dialog;
// - en (dark), ar and a 360 px window; a view-only user sees no edit / delete, an editor does.
// Test data: spaces PW-TRACT-1 … PW-TRACT-4 on block A and the access level «PW Tree Level» (no doors), deleted again at the
// end (also when a check fails).
// Needs: dev server + backend, GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD (admin), GUARDIAN_UI_TEST_PASSWORD (pw_check_view_4,
// pw_check_edit_4). node tools/ui-check/building-tree-space-actions.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { BASE_URL, openSession } from './session.mjs';
import { chooseOption, selectedLabel, waitForOptions } from './searchable-select.mjs';

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
const API = process.env.GUARDIAN_API_URL ?? 'https://localhost:44318';
const locales = Object.fromEntries(['fa', 'en', 'ar'].map((language) => [language,
  JSON.parse(readFileSync(new URL(`../../src/i18n/locales/${language}.json`, import.meta.url), 'utf8'))]));
const fa = locales.fa;
const TEST_PASSWORD = process.env.GUARDIAN_UI_TEST_PASSWORD;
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

// ---------- setup ----------
const LEVEL_TITLE = 'PW Tree Level';
const { token } = await api('/api/core/Auth/Token', null, { userId: process.env.GUARDIAN_UI_USER, secret: process.env.GUARDIAN_UI_PASSWORD });
async function cleanup() {
  for (const [id] of rows(`SELECT LOWER(CAST(Id AS char(36))) FROM core.BuildingSpace WHERE SpaceNumber LIKE 'PW-TRACT-%'`)) {
    await api(`/api/core/BuildingSpace/Delete/${id}`, token, {});
  }
  rows(`DELETE core.GuardianControllerAccessLevel WHERE Title = '${LEVEL_TITLE}'`);
}
await cleanup();
const buildings = await api('/api/core/Building/Search', token, {});
const blockA = await api(`/api/core/Building/GetById/${buildings.find((building) => building.buildingNumber === 1).id}`, token);
const blockB = await api(`/api/core/Building/GetById/${buildings.find((building) => building.buildingNumber === 2).id}`, token);
const floor3 = blockA.floorsFullInfo.find((floor) => floor.title === 'طبقه 3');
const floor4 = blockA.floorsFullInfo.find((floor) => floor.title === 'طبقه 4');
const ownerUnit = floor3.unitsFullInfo[0];
const floorB = [...blockB.floorsFullInfo].sort((a, b) => a.floorActualNumber - b.floorActualNumber)[0];
// A bare access level (no doors), so saving the space needs no board.
const [[accessLevelId]] = rows(`INSERT core.GuardianControllerAccessLevel (Id, AccessLevelNumber, Title, IsActive)
  SELECT NEWID(), ISNULL(MAX(AccessLevelNumber), 0) + 1, '${LEVEL_TITLE}', 1 FROM core.GuardianControllerAccessLevel;
  SELECT LOWER(CAST(Id AS char(36))) FROM core.GuardianControllerAccessLevel WHERE Title = '${LEVEL_TITLE}'`);

const SPACES = {
  floor: { number: 'PW-TRACT-1', title: 'PW Tree Action Floor', floorId: floor3.id, ownerId: null, type: 2 },
  unit: { number: 'PW-TRACT-2', title: 'PW Tree Action Unit', floorId: floor3.id, ownerId: ownerUnit.id, type: 2 },
  loose: { number: 'PW-TRACT-3', title: 'PW Tree Action Loose', floorId: null, ownerId: null, type: 1 },
  doomed: { number: 'PW-TRACT-4', title: 'PW Tree Action Delete', floorId: floor3.id, ownerId: null, type: 2 },
};
for (const space of Object.values(SPACES)) {
  await api('/api/core/BuildingSpace/Add', token, {
    id: crypto.randomUUID(), buildingId: blockA.id, buildingFloorId: space.floorId, ownerBuildingUnitId: space.ownerId,
    spaceType: space.type, spaceNature: 1, spaceNumber: space.number, title: space.title, area: null, capacity: null,
    isChargeable: false, isReservable: false, isMembershipEnabled: false, accessLevelId: space === SPACES.floor ? accessLevelId : null,
    buildingSpaceElevatorFloors: [], isActive: true, description: null, settingsInJson: null,
  });
  space.id = rows(`SELECT LOWER(CAST(Id AS char(36))) FROM core.BuildingSpace WHERE SpaceNumber = '${space.number}'`)[0][0];
}
console.log(`block A floor 3 = ${floor3.id}, owner unit ${ownerUnit.title}, block B first floor ${floorB.title}, access level ${accessLevelId}`);

// ---------- helpers ----------
const typeLabel = (t, type) => t.buildingSpaces.spaceTypes[type];
const spaceText = (t, space, title = space.title) => fill(t.buildings.tree.spaceLabel, { title, type: typeLabel(t, space.type) });
const spaceRow = (page, space) => page.locator(`li[data-tree-space="${space.id}"]`);
const editButton = (page, t, space, title) => page.getByRole('button', { name: fill(t.buildings.tree.editSpace, { title: spaceText(t, space, title) }), exact: true });
const deleteButton = (page, t, space, title) => page.getByRole('button', { name: fill(t.buildings.tree.deleteSpace, { title: spaceText(t, space, title) }), exact: true });
const openDialogs = (page) => page.getByRole('dialog').count();
const settle = (page, ms = 500) => page.waitForTimeout(ms);
async function openTree(page, t) {
  const loaded = page.waitForResponse((r) => r.url().includes('/Building/Search'));
  await page.goto(`${BASE_URL}/buildings`, { waitUntil: 'commit' });
  await loaded;
  await page.getByRole('button', { name: t.buildings.tree.expandAll, exact: true }).click();
  await page.waitForFunction(() => document.querySelectorAll('li[data-tree-space]').length > 100, null, { timeout: 30000 });
  await settle(page);
}
/** Waits for the tree to read the building again after a change. */
const reread = (page, building) => page.waitForResponse((r) => r.url().includes(`/Building/GetById/${building.id}`));
async function section(name, run) {
  try {
    await run();
  } catch (error) {
    check(`${name}: finished without an error`, false, String(error.message).split('\n')[0]);
  }
}

try {
  // ===================================================================== fa, admin
  const { page, shot, close } = await openSession();
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  const updates = [];
  page.on('request', (request) => { if (request.url().includes('/BuildingSpace/Update')) updates.push(request); });
  try {
    await section('buttons', async () => {
      await openTree(page, fa);
      const rowCount = await page.locator('li[data-tree-space]').count();
      const editCount = await page.locator('li[data-tree-space] button[aria-label^="ویرایش فضای"]').count();
      const deleteCount = await page.locator('li[data-tree-space] button[aria-label^="حذف فضای"]').count();
      check(`every space row has an edit and a delete button (${rowCount} rows)`, editCount === rowCount && deleteCount === rowCount, `edit ${editCount}, delete ${deleteCount}`);
      check('no details anywhere in the tree: no eye button or link, no clickable row name',
        await page.locator('main a[href^="/buildings/"], main a[href^="/floors/"]').count() === 0
        && await page.locator('li[data-tree-space] button').count() === rowCount * 2
        && await page.locator('main button[title^="مشاهده"], main [aria-label^="مشاهده"]').count() === 0);
      for (const [where, space] of [['under its floor', SPACES.floor], ['under its unit', SPACES.unit], ['without a floor', SPACES.loose]]) {
        const labels = await spaceRow(page, space).locator('button').evaluateAll((nodes) => nodes.map((node) => node.getAttribute('aria-label')));
        check(`space ${where}: edit then delete, named after the space`, labels.length === 2
          && labels[0] === fill(fa.buildings.tree.editSpace, { title: spaceText(fa, space) })
          && labels[1] === fill(fa.buildings.tree.deleteSpace, { title: spaceText(fa, space) }), labels.join(' | '));
      }
      check('the space without a floor is in «spaces without a floor»', await page.locator('div', { hasText: fa.buildings.tree.spacesWithoutFloor })
        .locator(`li[data-tree-space="${SPACES.loose.id}"]`).count() >= 1);
      check(`the owned space is under unit ${ownerUnit.title}`, await page.locator(`#building-tree-unit-${ownerUnit.id} li[data-tree-space="${SPACES.unit.id}"]`).count() === 1);
      // Same place as on a unit row: at the row's end, on the line of the label.
      const unitEdit = page.locator(`li:has(> div button[aria-controls="building-tree-unit-${ownerUnit.id}"]) > div button[aria-label^="ویرایش واحد"]`).first();
      const spaceEdit = editButton(page, fa, SPACES.unit);
      const [unitBox, spaceBox, labelBox] = [await unitEdit.boundingBox(), await spaceEdit.boundingBox(), await spaceRow(page, SPACES.unit).locator('bdi').boundingBox()];
      check('the space buttons line up with the unit buttons (same column, same size)', Math.abs(unitBox.x - spaceBox.x) <= 2 && Math.abs(unitBox.width - spaceBox.width) <= 1,
        `unit x ${unitBox.x}, space x ${spaceBox.x}`);
      check('RTL: the buttons are at the row end (left of the label), on its line', spaceBox.x < labelBox.x && Math.abs((spaceBox.y + spaceBox.height / 2) - (labelBox.y + labelBox.height / 2)) <= 8);
      await spaceRow(page, SPACES.unit).scrollIntoViewIfNeeded();
      await shot('tree-space-actions-fa');
    });

    await section('a click on a row', async () => {
      await spaceRow(page, SPACES.floor).locator('bdi').click();
      await settle(page, 500);
      check('clicking a space opens no dialog (the tree shows no details)', await openDialogs(page) === 0);
      // A unit with spaces opens and closes with a click on its name, like a building or a floor.
      const unitToggle = page.locator(`button[aria-controls="building-tree-unit-${ownerUnit.id}"]`);
      const before = await unitToggle.getAttribute('aria-expanded');
      await unitToggle.locator('span', { hasText: fill(fa.buildings.tree.unitNumber, { number: new Intl.NumberFormat('fa', { useGrouping: false }).format(ownerUnit.title) }) }).first().click();
      await settle(page, 400);
      const after = await unitToggle.getAttribute('aria-expanded');
      check('clicking a unit\'s name closes its spaces, with no dialog', before === 'true' && after === 'false' && await openDialogs(page) === 0
        && await page.locator(`#building-tree-unit-${ownerUnit.id} li[data-tree-space]`).count() === 0, `${before} → ${after}`);
      await unitToggle.click();
      await settle(page, 400);
      check('a second click opens them again', await unitToggle.getAttribute('aria-expanded') === 'true'
        && await page.locator(`#building-tree-unit-${ownerUnit.id} li[data-tree-space="${SPACES.unit.id}"]`).count() === 1);
    });

    await section('edit', async () => {
      // --- cancel sends nothing
      await editButton(page, fa, SPACES.unit).click();
      await page.getByRole('dialog').waitFor();
      await settle(page, 800);
      await page.getByRole('dialog').getByRole('button', { name: fa.common.cancel, exact: true }).click();
      await settle(page);
      check('edit → cancel closes the form without a save', await openDialogs(page) === 0 && updates.length === 0);

      // --- the form opens with the saved space
      const loaded = page.waitForResponse((r) => r.url().includes(`/BuildingSpace/GetById/${SPACES.floor.id}`));
      await editButton(page, fa, SPACES.floor).click();
      await loaded;
      await settle(page, 600);
      const heading = (await page.locator('.dialog-content h4').first().textContent()).trim();
      check('edit opens the space form named after the space', heading === `${fa.buildingSpaces.editTitle} - ${SPACES.floor.title}`, heading);
      check('it holds the saved title and number', await page.inputValue('#spaceTitle') === SPACES.floor.title && await page.inputValue('#spaceNumber') === SPACES.floor.number);
      await page.getByRole('dialog').getByRole('tab', { name: fa.buildingSpaces.formSections.placement, exact: true }).click();
      await waitForOptions(page, '#spaceFloor', 2);
      check('placement: block A, floor 3', await selectedLabel(page, '#spaceBuilding') === blockA.title && await selectedLabel(page, '#spaceFloor') === floor3.title,
        `${await selectedLabel(page, '#spaceBuilding')} / ${await selectedLabel(page, '#spaceFloor')}`);
      await shot('tree-space-edit-dialog');

      // --- change the title and the floor; the tree shows it under floor 4 with the new title
      await chooseOption(page, '#spaceFloor', { label: floor4.title });
      await page.getByRole('dialog').getByRole('tab', { name: fa.buildingSpaces.formSections.details, exact: true }).click();
      await page.fill('#spaceTitle', 'PW Tree Action Edited');
      const saved = page.waitForResponse((r) => r.url().includes('/BuildingSpace/Update'));
      const again = reread(page, blockA);
      await page.getByRole('dialog').getByRole('button', { name: fa.buildingSpaces.save, exact: true }).click();
      const response = await saved;
      await again;
      await settle(page, 700);
      check('save → Update answers OK and the form closes', response.ok() && await openDialogs(page) === 0, String(response.status()));
      check('the tree shows the new title under floor 4 (and no longer under floor 3)',
        await page.locator(`#building-tree-floor-${floor4.id} li[data-tree-space="${SPACES.floor.id}"]`).count() === 1
        && await page.locator(`#building-tree-floor-${floor3.id} li[data-tree-space="${SPACES.floor.id}"]`).count() === 0
        && squash(await spaceRow(page, SPACES.floor).innerText()).includes(spaceText(fa, SPACES.floor, 'PW Tree Action Edited')));
      const [db] = rows(`SELECT Title, LOWER(CAST(BuildingFloorId AS char(36))), LOWER(CAST(AccessLevelId AS char(36))) FROM core.BuildingSpace WHERE Id = '${SPACES.floor.id}'`);
      check('DB: new title and floor, the access level is kept', db[0] === 'PW Tree Action Edited' && db[1] === floor4.id && db[2] === accessLevelId, db.join(' | '));
      SPACES.floor.title = 'PW Tree Action Edited';

      // --- a space without a floor gets one: it leaves «spaces without a floor»
      await editButton(page, fa, SPACES.loose).click();
      await page.waitForResponse((r) => r.url().includes(`/BuildingSpace/GetById/${SPACES.loose.id}`));
      await settle(page, 500);
      await page.getByRole('dialog').getByRole('tab', { name: fa.buildingSpaces.formSections.placement, exact: true }).click();
      await waitForOptions(page, '#spaceFloor', 2);
      await chooseOption(page, '#spaceFloor', { label: floor3.title });
      const againLoose = reread(page, blockA);
      await page.getByRole('dialog').getByRole('button', { name: fa.buildingSpaces.save, exact: true }).click();
      await againLoose;
      await settle(page, 700);
      check('a space given a floor moves from «spaces without a floor» to that floor',
        await page.locator(`#building-tree-floor-${floor3.id} li[data-tree-space="${SPACES.loose.id}"]`).count() === 1
        && await page.getByText(fa.buildings.tree.spacesWithoutFloor).locator('xpath=..').locator(`li[data-tree-space="${SPACES.loose.id}"]`).count() === 0);

      // --- move to the other building: both buildings are read again
      await editButton(page, fa, SPACES.loose).click();
      await page.waitForResponse((r) => r.url().includes(`/BuildingSpace/GetById/${SPACES.loose.id}`));
      await settle(page, 500);
      await page.getByRole('dialog').getByRole('tab', { name: fa.buildingSpaces.formSections.placement, exact: true }).click();
      await chooseOption(page, '#spaceBuilding', { label: blockB.title });
      await waitForOptions(page, '#spaceFloor', 2);
      await chooseOption(page, '#spaceFloor', { label: floorB.title });
      const rereadA = reread(page, blockA);
      const rereadB = reread(page, blockB);
      await page.getByRole('dialog').getByRole('button', { name: fa.buildingSpaces.save, exact: true }).click();
      await Promise.all([rereadA, rereadB]);
      await settle(page, 700);
      check('moved to block B: it leaves block A and shows under block B\'s floor',
        await page.locator(`#building-tree-floor-${floorB.id} li[data-tree-space="${SPACES.loose.id}"]`).count() === 1
        && await page.locator(`#building-tree-${blockA.id} li[data-tree-space="${SPACES.loose.id}"]`).count() === 0);
    });

    await section('delete', async () => {
      // --- cancel keeps it
      await deleteButton(page, fa, SPACES.doomed).click();
      const dialog = page.getByRole('dialog');
      await dialog.waitFor();
      const message = squash(await dialog.innerText());
      check('delete asks first, naming the space', message.includes(fill(fa.buildingSpaces.deleteConfirm, { title: SPACES.doomed.title })), message.slice(0, 120));
      await shot('tree-space-delete-confirm');
      await dialog.getByRole('button', { name: fa.common.cancel, exact: true }).click();
      await settle(page);
      check('cancel keeps the space', await openDialogs(page) === 0 && await spaceRow(page, SPACES.doomed).count() === 1
        && rows(`SELECT COUNT(*) FROM core.BuildingSpace WHERE Id = '${SPACES.doomed.id}'`)[0][0] === '1');

      // --- errors are shown in the dialog, the space stays (answers faked: no space here has a calendar or a dependent)
      for (const [code, expected] of [[4524, 'has-calendar'], [10, 'has-dependents'], [null, 'network-error']]) {
        await page.route(`**/BuildingSpace/Delete/${SPACES.unit.id}`, (route) => (code === null ? route.abort()
          : route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ errorCodes: [code], additionalInfo: null, stackTrace: null }) })));
        await deleteButton(page, fa, SPACES.unit).click();
        await page.getByRole('dialog').getByRole('button', { name: fa.common.delete, exact: true }).click();
        await settle(page, 700);
        const text = squash(await page.getByRole('dialog').innerText());
        check(`delete refused (${expected}): the message is in the dialog, which stays open`, text.includes(fa.buildingSpaces.errors[expected]) && await openDialogs(page) === 1, text.slice(0, 160));
        await page.getByRole('dialog').getByRole('button', { name: fa.common.cancel, exact: true }).click();
        await settle(page, 400);
        await page.unroute(`**/BuildingSpace/Delete/${SPACES.unit.id}`);
      }
      await deleteButton(page, fa, SPACES.unit).click();
      check('reopened, the dialog has no old error', !squash(await page.getByRole('dialog').innerText()).includes(fa.buildingSpaces.errors['network-error']));
      await page.getByRole('dialog').getByRole('button', { name: fa.common.cancel, exact: true }).click();
      await settle(page, 400);

      // --- real delete
      for (const [what, space] of [['a space of the floor', SPACES.doomed], ['a space of a unit', SPACES.unit]]) {
        await deleteButton(page, fa, space).click();
        const deleted = page.waitForResponse((r) => r.url().includes(`/BuildingSpace/Delete/${space.id}`));
        const again = reread(page, blockA);
        await page.getByRole('dialog').getByRole('button', { name: fa.common.delete, exact: true }).click();
        const response = await deleted;
        await again;
        await settle(page, 800);
        // A space a unit owns re-syncs the unit's people: the central device results dialog may open; close it.
        while (await openDialogs(page) > 0) {
          await page.keyboard.press('Escape');
          await settle(page, 400);
        }
        check(`delete ${what}: removed from the tree and the database`, response.ok() && await spaceRow(page, space).count() === 0
          && rows(`SELECT COUNT(*) FROM core.BuildingSpace WHERE Id = '${space.id}'`)[0][0] === '0', String(response.status()));
      }
      check('the unit row no longer counts the deleted space', !(await page.locator(`button[aria-controls="building-tree-unit-${ownerUnit.id}"]`).count())
        || await page.locator(`#building-tree-unit-${ownerUnit.id} li[data-tree-space]`).count() === ownerUnit.spacesFullInfo.length);
      check('no page errors (fa)', pageErrors.length === 0, pageErrors.join(' | '));
    });
  } finally {
    await close();
  }

  // ===================================================================== en dark, ar, 360 px
  for (const [language, locale, colorScheme] of [['en', 'en-US', 'dark'], ['ar', 'ar-SA', 'light']]) {
    await section(language, async () => {
      const t = locales[language];
      const session = await openSession({ locale, colorScheme });
      try {
        await session.page.evaluate((lang) => localStorage.setItem('i18nextLng', lang), language);
        await openTree(session.page, t);
        const edit = editButton(session.page, t, SPACES.floor);
        check(`${language}: the edit / delete buttons are named in ${language}`, await edit.count() === 1 && await deleteButton(session.page, t, SPACES.floor).count() === 1);
        const [buttonBox, labelBox] = [await edit.boundingBox(), await spaceRow(session.page, SPACES.floor).locator('bdi').boundingBox()];
        check(`${language}: the buttons are at the row end`, language === 'en' ? buttonBox.x > labelBox.x : buttonBox.x < labelBox.x);
        await edit.click();
        await session.page.waitForResponse((r) => r.url().includes(`/BuildingSpace/GetById/${SPACES.floor.id}`));
        await settle(session.page, 600);
        const heading = (await session.page.locator('.dialog-content h4').first().textContent()).trim();
        check(`${language}: the form opens named after the space`, heading === `${t.buildingSpaces.editTitle} - ${SPACES.floor.title}`, heading);
        await session.shot(`tree-space-actions-${language}`);
      } finally {
        await session.close();
      }
    });
  }
  await section('360 px', async () => {
    const session = await openSession();
    try {
      await session.page.setViewportSize({ width: 360, height: 800 });
      await openTree(session.page, fa);
      // The side menu stays open on a narrow window until it is closed; the tree is measured without it.
      const closeMenu = session.page.getByRole('button', { name: fa.menu.closeMainMenu, exact: true });
      if (await closeMenu.count()) await closeMenu.click();
      await settle(session.page);
      const row = spaceRow(session.page, SPACES.floor);
      await row.scrollIntoViewIfNeeded();
      const [rowBox, editBox, deleteBox] = [await row.boundingBox(), await editButton(session.page, fa, SPACES.floor).boundingBox(), await deleteButton(session.page, fa, SPACES.floor).boundingBox()];
      check('360 px: both buttons stay inside the row and the window', [editBox, deleteBox].every((box) => box.x >= rowBox.x - 1 && box.x + box.width <= rowBox.x + rowBox.width + 1 && box.x >= 0),
        `row ${Math.round(rowBox.x)}–${Math.round(rowBox.x + rowBox.width)}, edit ${Math.round(editBox.x)}, delete ${Math.round(deleteBox.x)}`);
      check('360 px: the page does not scroll sideways', await session.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
      await session.shot('tree-space-actions-360');
    } finally {
      await session.close();
    }
  });

  // ===================================================================== permissions
  if (!TEST_PASSWORD) {
    check('permission users: GUARDIAN_UI_TEST_PASSWORD is set', false);
  } else {
    for (const [user, canEdit] of [['pw_check_view_4', false], ['pw_check_edit_4', true]]) {
      await section(user, async () => {
        const session = await openSession({ user, password: TEST_PASSWORD });
        try {
          await openTree(session.page, fa);
          const spaces = await session.page.locator('li[data-tree-space]').count();
          const buttons = await session.page.locator('li[data-tree-space] button').count();
          check(`${user}: sees the spaces (${spaces}) ${canEdit ? 'with' : 'without'} edit / delete`, spaces > 100 && buttons === (canEdit ? spaces * 2 : 0), `buttons ${buttons}`);
          const unitWrites = await session.page.locator('button[aria-label^="ویرایش واحد"]').count();
          check(`${user}: unit rows ${canEdit ? 'have' : 'have no'} edit`, canEdit ? unitWrites > 0 : unitWrites === 0, `edit ${unitWrites}`);
        } finally {
          await session.close();
        }
      });
    }
  }
} finally {
  await cleanup();
  check('cleanup: no PW-TRACT space left', rows(`SELECT COUNT(*) FROM core.BuildingSpace WHERE SpaceNumber LIKE 'PW-TRACT-%'`)[0][0] === '0');
}

const failed = results.filter((result) => !result.ok);
console.log(failed.length ? `\n${failed.length} of ${results.length} checks FAILED` : `\n${results.length}/${results.length} passed`);
process.exitCode = failed.length ? 1 : 0;
