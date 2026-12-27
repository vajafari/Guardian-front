import { chooseOption } from './searchable-select.mjs';
// One model for every chooser (user request): grid pickers share PickerField (card) + PickerDialog (frame); trees and flat
// record lists share CheckTree; short multi-choice lists share the restyled MultiSelectDropdown.
// - elevator floor units / spaces: the card field, the unit / space grid picker (multiple), selected only, chips, save, DB;
// - the user-group form (add): locations tree and the flat lists in the same tree look, people in the card field;
// - the access level form: the units and spaces tree; the unit form: the elevator-floors tree (elevator checkbox = all its
//   floors, partial state);
// - a view-only user (sample_viewer) browses the person page's elevator-floors tree but cannot tick it;
// - the access level form's doors drop-down: search with a letter variant, chosen names on the button;
// - the picker dialogs have one frame: width, title + hint, footer with the count, cancel / confirm;
// - en (dark) and ar labels of the card field.
// Test data: elevator «PW Picker Elevator» on block A (deleted at the end). Needs: dev server + backend, six board doors or more
// (a shorter list has no search box), GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD (admin), SAMPLE_PASSWORD (sample_viewer: persons
// and elevators, view only). node tools/ui-check/pickers-unified.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { BASE_URL, openSession } from './session.mjs';

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
const API = process.env.GUARDIAN_API_URL ?? 'https://localhost:44318';
const locales = Object.fromEntries(['fa', 'en', 'ar'].map((language) => [language,
  JSON.parse(readFileSync(new URL(`../../src/i18n/locales/${language}.json`, import.meta.url), 'utf8'))]));
const fa = locales.fa;
const EMPTY_ID = '00000000-0000-0000-0000-000000000000';
const ELEVATOR_TITLE = 'PW Picker Elevator';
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
const settle = (page, ms = 500) => page.waitForTimeout(ms);
async function section(name, run) {
  try {
    await run();
  } catch (error) {
    check(`${name}: finished without an error`, false, String(error.message).split('\n')[0]);
  }
}

// ---------- setup ----------
const { token } = await api('/api/core/Auth/Token', null, { userId: process.env.GUARDIAN_UI_USER, secret: process.env.GUARDIAN_UI_PASSWORD });
function deleteElevator() {
  rows(`DECLARE @e TABLE (Id uniqueidentifier); INSERT @e SELECT Id FROM core.Elevator WHERE Title = N'${ELEVATOR_TITLE}';
    DELETE FROM core.BuildingUnitElevatorFloor WHERE ElevatorFloorId IN (SELECT Id FROM core.ElevatorFloor WHERE ElevatorId IN (SELECT Id FROM @e));
    DELETE FROM core.BuildingSpaceElevatorFloor WHERE ElevatorFloorId IN (SELECT Id FROM core.ElevatorFloor WHERE ElevatorId IN (SELECT Id FROM @e));
    DELETE FROM core.ElevatorFloorPerson WHERE ElevatorFloorId IN (SELECT Id FROM core.ElevatorFloor WHERE ElevatorId IN (SELECT Id FROM @e));
    DELETE FROM core.ElevatorFloor WHERE ElevatorId IN (SELECT Id FROM @e); DELETE FROM core.Elevator WHERE Id IN (SELECT Id FROM @e);`);
}
deleteElevator();
const buildings = await api('/api/core/Building/Search', token, {});
const blockA = buildings.find((building) => building.buildingNumber === 1);
const [locationId] = rows('SELECT TOP 1 LOWER(CAST(Id AS char(36))) FROM core.Location ORDER BY LocationNumber')[0];
await api('/api/core/Elevator/Save/0', token, {
  id: crypto.randomUUID(), title: ELEVATOR_TITLE, buildingId: blockA.id, floorCount: 2, locationId,
  elevatorFloors: [{ id: EMPTY_ID, title: 'PW PF1', actualFloorNumber: 1, hardwareFloorNumber: 1 }, { id: EMPTY_ID, title: 'PW PF2', actualFloorNumber: 2, hardwareFloorNumber: 2 }],
});
const [elevatorId] = rows(`SELECT LOWER(CAST(Id AS char(36))) FROM core.Elevator WHERE Title = N'${ELEVATOR_TITLE}'`)[0];
const [floorId] = rows(`SELECT LOWER(CAST(Id AS char(36))) FROM core.ElevatorFloor WHERE ElevatorId = '${elevatorId}' AND ActualFloorNumber = 1`)[0];
console.log(`elevator ${elevatorId}, floor ${floorId}`);

const dialogs = (page) => page.getByRole('dialog');
/** A save that touches access answers with device results: the central results dialog may open; close it. */
async function closeResults(page) {
  await settle(page, 600);
  for (let i = 0; i < 3 && await dialogs(page).count() > 0; i += 1) {
    await page.keyboard.press('Escape');
    await settle(page, 400);
  }
}
const topDialog = (page) => page.getByRole('dialog').last();
async function pickerFrame(page) {
  const dialog = topDialog(page);
  await settle(page, 700); // the dialog scales up while it opens
  const box = await dialog.locator('xpath=ancestor-or-self::*[contains(@class,"dialog-content")][1]').boundingBox().catch(() => null)
    ?? await page.locator('.dialog-content').last().boundingBox();
  const buttons = await dialog.locator(':scope button').evaluateAll((nodes) => nodes.slice(-2).map((node) => node.textContent.trim()));
  return { box, buttons, heading: (await dialog.locator('h4').first().textContent()).trim(), hint: (await dialog.locator('h4 + p').first().textContent().catch(() => '')).trim() };
}

try {
  // ===================================================================== elevator floor units / spaces (fa, admin)
  const { page, shot, close } = await openSession();
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  try {
    await section('elevator floor units', async () => {
      await page.goto(`${BASE_URL}/elevators/${elevatorId}`, { waitUntil: 'commit' });
      await page.getByRole('button', { name: fa.elevators.floorBuildingUnits.manageButton }).first().click();
      const field = page.locator('#elevatorFloorBuildingUnits');
      await field.waitFor();
      await page.waitForFunction(() => !document.querySelector('#elevatorFloorBuildingUnits')?.closest('[class*="opacity-60"]'), null, { timeout: 15000 }).catch(() => {});
      await settle(page, 800);
      check('units field: the card says no unit is chosen, its button reads «choose from table»',
        squash(await page.locator('#elevatorFloorBuildingUnitsSummary').innerText()) === fa.buildingPlacePicker.unitNone
        && squash(await field.innerText()) === fa.picker.open, squash(await field.innerText()));
      await shot('pickers-units-field-empty');
      const grid = page.waitForResponse((r) => r.url().includes('/BuildingUnit/GridView'));
      await field.click();
      await grid;
      await settle(page, 800);
      const frame = await pickerFrame(page);
      check('picker: titled like the field, with the multiple hint', frame.heading === fa.elevators.floorBuildingUnits.units && frame.hint === fa.buildingPlacePicker.unitMultipleHint, `${frame.heading} | ${frame.hint}`);
      check('picker: 1280 wide, footer cancel / confirm', Math.abs(frame.box.width - 1280) <= 2 && frame.buttons.join('|') === `${fa.common.cancel}|${fa.common.confirmTitle}`,
        `${frame.box.width} ${frame.buttons.join('|')}`);
      const boxes = topDialog(page).locator('tbody input[type=checkbox]');
      await boxes.nth(0).check();
      await boxes.nth(1).check();
      check('footer counts the ticked rows', squash(await topDialog(page).innerText()).includes(fill(fa.common.selectedCount, { count: 2 })));
      const narrowed = page.waitForResponse((r) => r.url().includes('/BuildingUnit/GridView'));
      await topDialog(page).getByRole('checkbox', { name: fa.picker.selectedOnly }).check();
      await narrowed;
      await settle(page, 600);
      check('«selected only» lists the 2 chosen units', await topDialog(page).locator('tbody tr').count() === 2, String(await topDialog(page).locator('tbody tr').count()));
      await shot('pickers-units-picker');
      await topDialog(page).getByRole('button', { name: fa.common.confirmTitle, exact: true }).click();
      await settle(page);
      const chips = page.locator('#elevatorFloorBuildingUnits').locator('xpath=ancestor::div[contains(@class,"rounded-xl")][1]').locator('li');
      check('confirm: two chips, the button now reads «change»', await chips.count() === 2 && squash(await field.innerText()) === fa.picker.change, `${await chips.count()}`);
      const removedName = squash(await chips.first().innerText());
      await chips.first().getByRole('button').click();
      check('× on a chip takes it out', await chips.count() === 1);
      await field.click();
      await page.waitForResponse((r) => r.url().includes('/BuildingUnit/GridView'));
      await settle(page, 800);
      check('reopened: only the remaining unit is ticked', await topDialog(page).locator('tbody input[type=checkbox]:checked').count() === 1);
      await page.keyboard.press('Escape');
      await settle(page);
      check('Escape closes the picker only', await dialogs(page).count() === 1);
      const saved = page.waitForResponse((r) => r.url().includes('/SaveElevatorFloorBuildingUnits'), { timeout: 120000 });
      await dialogs(page).getByRole('button', { name: fa.elevators.save }).click();
      const response = await saved;
      const body = response.request().postDataJSON();
      console.log('save units:', response.status(), JSON.stringify(body));
      await closeResults(page);
      const dbUnits = rows(`SELECT COUNT(*) FROM core.BuildingUnitElevatorFloor WHERE ElevatorFloorId IN (SELECT Id FROM core.ElevatorFloor WHERE ElevatorId = '${elevatorId}')`)[0][0];
      check('save sends the one unit; the database has it', response.ok() && body.buildingUnitIds.length === 1 && dbUnits === '1', `db ${dbUnits}, removed ${removedName}`);
      await page.getByRole('button', { name: fa.elevators.floorBuildingUnits.manageButton }).first().click();
      await settle(page, 1500);
      const chipText = squash(await page.locator('#elevatorFloorBuildingUnits').locator('xpath=ancestor::div[contains(@class,"rounded-xl")][1]').locator('li').innerText().catch(() => ''));
      check('reopened dialog names the saved unit in its chip', chipText.length > 0 && chipText !== '…', chipText);
      await page.keyboard.press('Escape');
      await settle(page);
    });

    await section('elevator floor spaces', async () => {
      await page.getByRole('button', { name: fa.elevators.floorBuildingSpaces.manageButton }).first().click();
      const field = page.locator('#elevatorFloorBuildingSpaces');
      await field.waitFor();
      await settle(page, 1000);
      const grid = page.waitForResponse((r) => r.url().includes('/BuildingSpace/GridView'));
      await field.click();
      await grid;
      await settle(page, 800);
      const headers = await topDialog(page).locator('thead').innerText();
      check('space picker offers shared and exclusive spaces (the nature column is there)', headers.includes(fa.buildingSpaces.fields.spaceNature), squash(headers).slice(0, 160));
      await topDialog(page).locator('tbody input[type=checkbox]').first().check();
      await topDialog(page).getByRole('button', { name: fa.common.confirmTitle, exact: true }).click();
      await settle(page);
      const saved = page.waitForResponse((r) => r.url().includes('/SaveElevatorFloorBuildingSpaces'), { timeout: 120000 });
      await dialogs(page).getByRole('button', { name: fa.elevators.save }).click();
      const response = await saved;
      await closeResults(page);
      check('spaces saved', response.ok() && rows(`SELECT COUNT(*) FROM core.BuildingSpaceElevatorFloor WHERE ElevatorFloorId IN (SELECT Id FROM core.ElevatorFloor WHERE ElevatorId = '${elevatorId}')`)[0][0] === '1', String(response.status()));
    });

    // ===================================================================== user group form (add)
    await section('user group form', async () => {
      await page.goto(`${BASE_URL}/user-groups`, { waitUntil: 'commit' });
      await page.getByRole('button', { name: fa.userGroups.addButton }).click();
      const dialog = dialogs(page);
      await dialog.waitFor();
      await chooseOption(dialog, '#userGroupAccessType', { value: '4' });
      await settle(page, 1500);
      for (const id of ['userGroupLocations', 'userGroupAccesses', 'userGroupBuildings', 'userGroupContractors']) {
        const tree = dialog.locator(`fieldset#${id}`);
        check(`add form: ${id} is the shared tree with its search box`, await tree.count() === 1
          && await tree.getByRole('textbox', { name: id === 'userGroupLocations' ? fa.locations.searchLabel : fa.checkTree.search, exact: true }).isVisible(), String(await tree.count()));
      }
      const buildingTree = dialog.locator('fieldset#userGroupBuildings');
      await buildingTree.getByRole('textbox', { name: fa.checkTree.search }).fill('بلوك a'); // Arabic kaf, lower-case Latin
      await settle(page, 300);
      const shown = await buildingTree.locator('li[data-tree-node]').allInnerTexts();
      check('a flat list searches with letter variants', shown.length >= 1 && shown.every((text) => text.includes('بلوک A')), shown.join(' | '));
      await buildingTree.locator('li[data-tree-node] input[type=checkbox]').first().check();
      check('ticking shows «1 selected»', squash(await buildingTree.innerText()).includes(fill(fa.common.selectedCount, { count: 1 })));
      const people = dialog.locator('#userGroupPersons');
      check('people: the card field with «choose from table»', squash(await people.innerText()) === fa.picker.open
        && squash(await dialog.locator('#userGroupPersonsSummary').innerText()) === fa.personPicker.none);
      await people.click();
      await settle(page, 1500);
      const frame = await pickerFrame(page);
      check('people picker: same frame (1280, title, hint, cancel / confirm)', Math.abs(frame.box.width - 1280) <= 2 && frame.heading === fa.userGroups.fields.persons
        && frame.hint === fa.personPicker.multipleHint && frame.buttons.join('|') === `${fa.common.cancel}|${fa.common.confirmTitle}`, `${frame.box.width} ${frame.heading}`);
      await topDialog(page).locator('tbody input[type=checkbox]').first().check();
      await topDialog(page).getByRole('button', { name: fa.common.confirmTitle, exact: true }).click();
      await settle(page);
      check('people: a chip for the chosen person', await dialog.locator('#userGroupPersons').locator('xpath=ancestor::div[contains(@class,"rounded-xl")][1]').locator('li').count() === 1);
      await shot('pickers-user-group-add');
      await page.keyboard.press('Escape');
      await settle(page);
    });

    // ===================================================================== unit form trees
    await section('unit form trees', async () => {
      await page.goto(`${BASE_URL}/building-units`, { waitUntil: 'commit' });
      await page.getByRole('button', { name: fa.buildingUnits.addButton }).click();
      const dialog = dialogs(page);
      await dialog.waitFor();
      await settle(page, 1200);
      await dialog.getByRole('tab', { name: fa.buildingUnits.formSections.elevatorFloors, exact: true }).click();
      await settle(page, 1000);
      const floorsTree = dialog.locator('fieldset#unitElevatorFloors');
      const branch = floorsTree.locator('li[role=group]').filter({ has: page.locator('bdi', { hasText: ELEVATOR_TITLE }) }).first();
      const head = branch.locator('input[type=checkbox]').first();
      await head.check();
      const floors = branch.locator('ul input[type=checkbox]');
      check('elevator checkbox chooses all its floors', await floors.count() === 2 && await floors.evaluateAll((nodes) => nodes.every((node) => node.checked)));
      await floors.first().uncheck();
      check('one floor cleared: the elevator checkbox is partial', await head.evaluate((node) => node.indeterminate && !node.checked));
      await head.click();
      check('the partial elevator checkbox chooses the rest', await floors.evaluateAll((nodes) => nodes.every((node) => node.checked)));
      await head.click();
      check('and clears them all', await floors.evaluateAll((nodes) => nodes.every((node) => !node.checked)));
      await floorsTree.getByRole('textbox', { name: fa.checkTree.search }).fill('PW PF2');
      await settle(page, 300);
      const found = await floorsTree.locator('li[data-tree-node]').allInnerTexts();
      check('searching a floor keeps its elevator with that floor', squash(found.join(' ')).includes('PW PF2') && !squash(found.join(' ')).includes('PW PF1'), squash(found.join(' | ')).slice(0, 160));
      await shot('pickers-unit-floors-tree');
      await page.keyboard.press('Escape');
      await settle(page);
    });

    // ===================================================================== access level form: tree and drop-down of records
    await section('multi drop-down', async () => {
      await page.goto(`${BASE_URL}/access-levels`, { waitUntil: 'commit' });
      await page.getByRole('button', { name: fa.accessLevels.addButton }).click();
      const dialog = dialogs(page);
      await dialog.waitFor();
      await settle(page, 1500);
      const button = dialog.locator('#accessLevelDoors');
      check('doors drop-down: placeholder «انتخاب کنید»', squash(await button.innerText()) === fa.searchableSelect.placeholder, squash(await button.innerText()));
      await button.click();
      const search = dialog.getByRole('textbox', { name: fa.searchableSelect.search });
      check('doors list: a long list has the search box', await search.isVisible());
      const items = dialog.locator('[role=listbox] label');
      const texts = (await items.allInnerTexts()).map(squash);
      // The last word of a door («برد یک — درب لابی A») written with the Arabic kaf and ye.
      const target = texts.find((text) => /[یک]/.test(text.split('—').at(-1))) ?? texts[0];
      const word = target.split('—').at(-1).trim().split(' ').find((part) => /[یک]/.test(part)) ?? target;
      await search.fill(word.replaceAll('ی', 'ي').replaceAll('ک', 'ك'));
      await settle(page, 300);
      const found = (await items.allInnerTexts()).map(squash);
      check('search with Arabic letters narrows the list and counts the matches', found.length >= 1 && found.length < texts.length && found.includes(target)
        && squash(await dialog.innerText()).includes(fill(fa.searchableSelect.matchCount, { count: found.length })), `${word}: ${found.length} / ${texts.length}`);
      const chosen = found[0];
      await dialog.locator('[role=listbox] input[type=checkbox]').first().check();
      await page.keyboard.press('Escape');
      await settle(page, 300);
      check('Escape closes the list only; the button names the chosen door', await dialogs(page).count() === 1 && await dialog.locator('[role=listbox]').count() === 0
        && squash(await button.innerText()).includes(chosen), squash(await button.innerText()));
      await shot('pickers-doors-dropdown');
      await dialog.getByRole('tab', { name: fa.accessLevels.tabs.places, exact: true }).click();
      const placesTree = dialog.locator('fieldset#accessLevelPlaces');
      check('units and spaces tree: search box always there, named for buildings', await placesTree.getByRole('textbox', { name: fa.buildings.tree.searchLabel, exact: true }).isVisible());
      await page.keyboard.press('Escape');
      await settle(page);
    });
    check('no page errors (fa)', pageErrors.length === 0, pageErrors.join(' | '));
  } finally {
    await close();
  }

  // ===================================================================== view-only person page tree
  await section('view-only tree', async () => {
    if (!process.env.SAMPLE_PASSWORD) throw new Error('SAMPLE_PASSWORD is not set');
    const session = await openSession({ user: 'sample_viewer', password: process.env.SAMPLE_PASSWORD });
    try {
      const [personId] = rows('SELECT TOP 1 LOWER(CAST(Id AS char(36))) FROM core.Person WHERE IsActive = 1 ORDER BY PersonNumberOnDevice')[0];
      await session.page.goto(`${BASE_URL}/persons/${personId}/edit`, { waitUntil: 'commit' });
      await session.page.getByRole('tab', { name: fa.persons.tabs.elevatorFloors }).click();
      const tree = session.page.locator('fieldset#personElevatorFloors');
      await tree.waitFor({ timeout: 20000 });
      const boxes = tree.locator('input[type=checkbox]');
      await boxes.first().waitFor({ timeout: 20000 });
      check('view-only: the tree\'s checkboxes are read-only', await boxes.count() > 0 && await boxes.evaluateAll((nodes) => nodes.every((node) => node.disabled)));
      const search = tree.getByRole('textbox', { name: fa.checkTree.search, exact: true });
      check('view-only: the search box and expand buttons still work', await search.isEnabled() && await tree.getByRole('button', { name: fa.locations.expandAll }).isEnabled());
      await session.shot('pickers-viewonly-tree');
    } finally {
      await session.close();
    }
  });

  // ===================================================================== en / ar
  for (const [language, locale, colorScheme] of [['en', 'en-US', 'dark'], ['ar', 'ar-SA', 'light']]) {
    await section(language, async () => {
      const t = locales[language];
      const session = await openSession({ locale, colorScheme });
      try {
        await session.page.evaluate((lang) => localStorage.setItem('i18nextLng', lang), language);
        await session.page.goto(`${BASE_URL}/elevators/${elevatorId}`, { waitUntil: 'commit' });
        await session.page.getByRole('button', { name: t.elevators.floorBuildingUnits.manageButton }).first().click();
        const field = session.page.locator('#elevatorFloorBuildingUnits');
        await field.waitFor();
        await settle(session.page, 1200);
        check(`${language}: the card field's button reads «${t.picker.change}» (a unit is chosen)`, squash(await field.innerText()) === t.picker.change, squash(await field.innerText()));
        await session.shot(`pickers-units-field-${language}`);
      } finally {
        await session.close();
      }
    });
  }
} finally {
  deleteElevator();
  check('cleanup: test elevator removed', rows(`SELECT COUNT(*) FROM core.Elevator WHERE Title = N'${ELEVATOR_TITLE}'`)[0][0] === '0');
}

const failed = results.filter((result) => !result.ok);
console.log(failed.length ? `\n${failed.length} of ${results.length} checks FAILED` : `\n${results.length}/${results.length} passed`);
process.exitCode = failed.length ? 1 : 0;
