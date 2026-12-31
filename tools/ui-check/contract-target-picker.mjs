// Live check of the contract form's subject: the building is a searchable drop-down, the unit or the space is chosen on a
// grid with single selection (BuildingPlacePickerField), not a drop-down. Add with a unit, edit to a space, the picker opens
// with the current choice ticked, cancel / Escape keep the choice, a building or kind change clears it, a missing choice
// stops the save on the field, en (dark), ar, 390 px.
// Test data (removed before and after the run): contracts titled «PW Picker Contract…».
// Needs GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD (admin). node tools/ui-check/contract-target-picker.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { BASE_URL, openSession } from './session.mjs';
import { chooseOption, openSelect, optionValues, selectedValue, waitForOptions } from './searchable-select.mjs';

const locales = Object.fromEntries(['fa', 'en', 'ar'].map((language) => [language,
  JSON.parse(readFileSync(new URL(`../../src/i18n/locales/${language}.json`, import.meta.url), 'utf8'))]));
const fa = locales.fa;
const results = [];
const pageErrors = [];

function check(name, ok, detail = '') {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`);
}
function sql(query) {
  return execFileSync('sqlcmd', ['-S', '.', '-U', 'sa', '-P', 'master', '-d', process.env.GUARDIAN_UI_DB ?? 'Guardian', '-C', '-h', '-1', '-W', '-f', '65001',
    '-Q', `SET NOCOUNT ON; ${query}`], { encoding: 'utf8' }).trim();
}
const TITLE = 'PW Picker Contract';
const cleanup = () => sql(`DELETE core.ContractPerson WHERE ContractId IN (SELECT Id FROM core.Contract WHERE Title LIKE '${TITLE}%');
  DELETE core.ContractPaymentDetail WHERE ContractId IN (SELECT Id FROM core.Contract WHERE Title LIKE '${TITLE}%');
  DELETE core.Contract WHERE Title LIKE '${TITLE}%'`);
const [bigBuilding, otherBuilding] = sql(`SELECT TOP 2 LOWER(CAST(b.Id AS char(36))) FROM core.Building b
  ORDER BY (SELECT COUNT(*) FROM core.BuildingSpace s WHERE s.BuildingId = b.Id AND s.SpaceNature = 1) DESC`).split(/\s+/);
const count = (query) => Number(sql(query));
const unitCount = count(`SELECT COUNT(*) FROM core.BuildingUnit u JOIN core.BuildingFloor f ON f.Id = u.BuildingFloorId WHERE f.BuildingId = '${bigBuilding}'`);
const spaceCount = count(`SELECT COUNT(*) FROM core.BuildingSpace WHERE BuildingId = '${bigBuilding}' AND SpaceNature = 1`);
cleanup();

const gridRows = (response) => response.json().then((body) => ({ rows: body.rows ?? body.Rows ?? [], total: body.totalRows ?? body.TotalRows }));
async function closeDeviceResults(page) {
  const dialog = page.getByRole('dialog').filter({ hasText: fa.deviceResults.title });
  try {
    await dialog.waitFor({ timeout: 4000 });
  } catch {
    return;
  }
  await dialog.getByRole('button', { name: fa.deviceResults.close }).click();
  await dialog.waitFor({ state: 'detached' });
}
async function openContracts(page) {
  const loaded = page.waitForResponse((response) => response.url().includes('Contract/GridView'));
  await page.goto(`${BASE_URL}/contracts`, { waitUntil: 'commit' });
  await loaded;
}
async function openAdd(page, t) {
  await openContracts(page);
  await page.getByRole('button', { name: t.contracts.addButton }).click();
  const dialog = page.getByRole('dialog').filter({ has: page.locator('#contractTitle') });
  await dialog.locator('#contractTitle').waitFor();
  return dialog;
}
const pickerDialog = (page, title) => page.getByRole('dialog', { name: title, exact: true });
const fieldText = (dialog) => dialog.locator('#contractTargetSummary').innerText();
const persianDigitsToLatin = (text) => text.replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0));
async function openPicker(page, dialog, kind, t = fa) {
  const endpoint = kind === 'unit' ? 'BuildingUnit/GridView' : 'BuildingSpace/GridView';
  const loaded = page.waitForResponse((response) => response.url().includes(endpoint));
  await dialog.locator('#contractTarget').click();
  const response = await loaded;
  const picker = pickerDialog(page, t.buildingPlacePicker[`${kind}Title`]);
  await picker.waitFor();
  await picker.locator('tbody tr.grid-view-row').first().waitFor();
  return { picker, response };
}

try {
  {
    const { page, shot, close } = await openSession();
    page.on('pageerror', (error) => pageErrors.push(error.message));
    let dialog = await openAdd(page, fa);
    const p = fa.buildingPlacePicker;

    // ---- building: searchable drop-down ----
    check('subject: no native select for building, unit or space', await dialog.locator('select#contractBuilding, select#contractUnit, select#contractSpace').count() === 0);
    check('subject: before a building the field asks for the building, its button is disabled',
      (await fieldText(dialog)).includes(p.chooseBuildingFirst)
      && await dialog.locator('#contractTarget').evaluate((button) => button.className.includes('pointer-events-none') && button.className.includes('cursor-not-allowed')));
    const buildingButton = dialog.locator('#contractBuilding');
    check('building: the button asks to choose', (await buildingButton.innerText()).trim() === fa.searchableSelect.placeholder);
    await waitForOptions(dialog, '#contractBuilding', 2);
    await buildingButton.focus();
    await page.keyboard.press('ArrowDown');
    const list = page.locator('[role=listbox]').last();
    // A list has a search box from six options (DROPDOWN_SEARCH_MIN_OPTIONS); the focus goes there, otherwise to the list itself.
    const focusRole = Number(await buildingButton.getAttribute('data-option-count')) >= 6 ? 'combobox' : 'listbox';
    check('building: ArrowDown opens the list, the focus in its search box or in the short list', await list.isVisible()
      && await page.evaluate(() => document.activeElement?.getAttribute('role')) === focusRole, await page.evaluate(() => document.activeElement?.outerHTML.slice(0, 80)));
    await page.keyboard.press('Escape');
    check('building: Escape closes the list only, the contract dialog stays', await list.count() === 0 && await dialog.isVisible());
    const buildingValues = await optionValues(dialog, '#contractBuilding');
    check('building: the list holds every building', buildingValues.length === count('SELECT COUNT(*) FROM core.Building'), String(buildingValues.length));
    await chooseOption(dialog, '#contractBuilding', { value: bigBuilding });
    check('building: chosen — value and title on the button', await selectedValue(dialog, '#contractBuilding') === bigBuilding
      && (await buildingButton.innerText()).trim() !== fa.searchableSelect.placeholder);
    check('subject: with a building the field says no unit is chosen and offers the grid',
      (await fieldText(dialog)).includes(p.unitNone) && (await dialog.locator('#contractTarget').innerText()).includes(fa.picker.open));
    await shot('contract-target-empty-fa');

    // ---- unit picker ----
    let { picker, response } = await openPicker(page, dialog, 'unit');
    let data = await gridRows(response);
    check('unit picker: the units of the chosen building only (all of them, over pages)',
      data.total === unitCount && data.rows.every((row) => row.BuildingId === bigBuilding), `${data.total} / ${unitCount}`);
    check('unit picker: no building column; a radio per row', await picker.locator('thead').getByText(fa.buildingUnits.fields.building, { exact: true }).count() === 0
      && await picker.locator('tbody input[type=radio]').count() === data.rows.length);
    check('unit picker: confirm is disabled until a row is chosen', await picker.getByRole('button', { name: fa.common.confirmTitle }).evaluate((b) => b.className.includes('cursor-not-allowed') || b.disabled));
    const secondRow = picker.locator('tbody tr.grid-view-row').nth(1);
    const unitTitle = persianDigitsToLatin((await secondRow.locator('td').nth(2).innerText()).trim());
    await secondRow.click();
    check('unit picker: a row click ticks its radio and names the choice', await secondRow.locator('input[type=radio]').isChecked()
      && (await picker.innerText()).includes(fa.picker.chosen.replace('{{name}}', unitTitle)), unitTitle);
    await shot('contract-target-unit-picker-fa');
    await picker.getByRole('button', { name: fa.common.confirmTitle }).click();
    await picker.waitFor({ state: 'detached' });
    const unitId = data.rows[1].Id;
    check('unit: the field shows the unit and its floor', (await fieldText(dialog)).includes(unitTitle) && (await fieldText(dialog)).includes(data.rows[1].FloorTitle),
      await fieldText(dialog));
    check('unit: the button now says «تغییر»', (await dialog.locator('#contractTarget').innerText()).includes(fa.picker.change));

    ({ picker } = await openPicker(page, dialog, 'unit'));
    check('unit picker: reopens with the chosen unit ticked', await picker.locator('tbody tr.grid-view-row').nth(1).locator('input[type=radio]').isChecked());
    await picker.locator('tbody tr.grid-view-row').nth(3).click();
    await picker.getByRole('button', { name: fa.common.cancel }).click();
    check('unit picker: cancel keeps the earlier choice', (await fieldText(dialog)).includes(unitTitle));
    ({ picker } = await openPicker(page, dialog, 'unit'));
    await page.keyboard.press('Escape');
    await picker.waitFor({ state: 'detached' });
    check('unit picker: Escape closes the picker only', await dialog.isVisible() && (await fieldText(dialog)).includes(unitTitle));

    // ---- kind change clears; space picker ----
    await dialog.getByRole('radio', { name: fa.contracts.targetTypes.space }).check();
    check('kind: switching to space clears the choice', (await fieldText(dialog)).includes(p.spaceNone));
    ({ picker, response } = await openPicker(page, dialog, 'space'));
    data = await gridRows(response);
    check('space picker: the exclusive spaces of the building only', data.total === spaceCount
      && data.rows.every((row) => row.BuildingId === bigBuilding && row.SpaceNature === 1), `${data.total} / ${spaceCount}`);
    const spaceRow = picker.locator('tbody tr.grid-view-row').first();
    await spaceRow.dblclick();
    await picker.waitFor({ state: 'detached' });
    check('space picker: a double click chooses and closes', (await fieldText(dialog)).includes(data.rows[0].Title), await fieldText(dialog));
    const spaceId = data.rows[0].Id;

    // ---- building change clears ----
    await chooseOption(dialog, '#contractBuilding', { value: otherBuilding });
    check('building change clears the chosen space', (await fieldText(dialog)).includes(p.spaceNone));
    await chooseOption(dialog, '#contractBuilding', { value: bigBuilding });

    // ---- required ----
    await dialog.locator('#contractTitle').fill(`${TITLE} 1`);
    await dialog.locator('#contractNumber').fill('PW-PICK-1');
    await dialog.locator('#contractStartDate').fill('1405/01/01');
    await dialog.locator('#contractStartDate').press('Tab');
    let saved = false;
    const onRequest = (request) => { if (/Contract\/(Aggregate)?(Save|Add)/i.test(request.url())) saved = true; };
    page.on('request', onRequest);
    await dialog.locator('button[type=submit]').click();
    await page.waitForTimeout(600);
    page.off('request', onRequest);
    const message = await dialog.locator('#contractTarget').locator('xpath=ancestor::div[contains(@class,"relative")][1]/input').evaluate((input) => input.validationMessage);
    check('required: without a space the save is not sent and the field says «یک فضا را از جدول انتخاب کنید.»', !saved && message === p.spaceRequired, message);
    check('required: the field turns red', await dialog.locator('#contractTargetSummary').evaluate((element) => element.closest('.rounded-xl').className.includes('border-error')));
    await shot('contract-target-required-fa');

    // ---- save with a unit ----
    await dialog.getByRole('radio', { name: fa.contracts.targetTypes.unit }).check();
    ({ picker } = await openPicker(page, dialog, 'unit'));
    await picker.locator('tbody tr.grid-view-row').nth(1).dblclick();
    await picker.waitFor({ state: 'detached' });
    check('required: the red mark goes once a unit is chosen', !(await dialog.locator('#contractTargetSummary').evaluate((element) => element.parentElement.className.includes('border-error'))));
    const responded = page.waitForResponse((r) => /Contract\/Aggregate/i.test(r.url()) && r.request().method() === 'POST');
    await dialog.locator('button[type=submit]').click();
    const saveResponse = await responded;
    check('add: the contract is saved', saveResponse.status() === 200, String(saveResponse.status()));
    await closeDeviceResults(page);
    await dialog.waitFor({ state: 'detached' });
    const stored = sql(`SELECT CONCAT(LOWER(CAST(BuildingUnitId AS char(36))), '|', LOWER(CAST(BuildingSpaceId AS char(36)))) FROM core.Contract WHERE Title = '${TITLE} 1'`);
    check('add: the database has the chosen unit and no space', stored === `${unitId}|`, stored);

    // ---- edit: opens with the unit, change to a space ----
    await openContracts(page);
    const row = page.locator('tbody tr.grid-view-row').filter({ hasText: `${TITLE} 1` });
    await page.locator('thead').getByRole('textbox').first().fill(`${TITLE} 1`).catch(() => {});
    await page.keyboard.press('Enter');
    await row.waitFor();
    await row.getByRole('button').first().click();
    dialog = page.getByRole('dialog').filter({ has: page.locator('#contractTitle') });
    await dialog.locator('#contractTitle').waitFor();
    check('edit: the building and the unit are shown', await selectedValue(dialog, '#contractBuilding') === bigBuilding && (await fieldText(dialog)).includes(unitTitle), await fieldText(dialog));
    ({ picker } = await openPicker(page, dialog, 'unit'));
    check('edit: the picker opens with the saved unit ticked', await picker.locator('tbody tr.grid-view-row').nth(1).locator('input[type=radio]').isChecked());
    await picker.getByRole('button', { name: fa.common.cancel }).click();
    await dialog.getByRole('radio', { name: fa.contracts.targetTypes.space }).check();
    ({ picker } = await openPicker(page, dialog, 'space'));
    await picker.locator('tbody tr.grid-view-row').first().dblclick();
    await picker.waitFor({ state: 'detached' });
    const updated = page.waitForResponse((r) => /Contract\/Aggregate/i.test(r.url()) && r.request().method() === 'POST');
    await dialog.locator('button[type=submit]').click();
    check('edit: saved', (await updated).status() === 200);
    await closeDeviceResults(page);
    const edited = sql(`SELECT CONCAT(LOWER(CAST(BuildingUnitId AS char(36))), '|', LOWER(CAST(BuildingSpaceId AS char(36)))) FROM core.Contract WHERE Title = '${TITLE} 1'`);
    check('edit: the database now has the space and no unit', edited === `|${spaceId}`, edited);
    check('no page errors (fa)', pageErrors.length === 0, pageErrors.join(' | '));
    await close();
  }

  // ---------- en dark, ar, narrow ----------
  for (const [language, locale, colorScheme, width] of [['en', 'en-US', 'dark', 1280], ['ar', 'ar', 'light', 1280], ['fa', 'fa-IR', 'light', 390]]) {
    const t = locales[language];
    const { page, shot, close } = await openSession({ locale, colorScheme });
    await page.setViewportSize({ width, height: 860 });
    await page.evaluate((lng) => localStorage.setItem('guardian.language', lng), language);
    const dialog = await openAdd(page, t);
    check(`${language} ${width}: the field asks for the building first`, (await fieldText(dialog)).includes(t.buildingPlacePicker.chooseBuildingFirst));
    const list = await openSelect(dialog, '#contractBuilding');
    const box = await list.boundingBox();
    check(`${language} ${width}: the building list opens inside the window`, box && box.x >= 0 && box.x + box.width <= width + 1);
    await page.keyboard.press('Escape');
    await chooseOption(dialog, '#contractBuilding', { value: bigBuilding });
    const { picker } = await openPicker(page, dialog, 'unit', t);
    check(`${language} ${width}: the picker title and hint are translated`, (await picker.innerText()).includes(t.buildingPlacePicker.unitHint));
    await shot(`contract-target-picker-${language}-${width}`);
    await picker.locator('tbody tr.grid-view-row').first().click();
    await picker.getByRole('button', { name: t.common.confirmTitle }).click();
    await picker.waitFor({ state: 'detached' });
    const fits = await dialog.evaluate((element) => element.scrollWidth <= element.clientWidth + 1);
    check(`${language} ${width}: the chosen unit is shown; no sideways overflow`, !(await fieldText(dialog)).includes(t.buildingPlacePicker.unitNone) && fits);
    await shot(`contract-target-field-${language}-${width}`);
    await close();
  }
} finally {
  cleanup();
}
const failed = results.filter((result) => !result.ok).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
