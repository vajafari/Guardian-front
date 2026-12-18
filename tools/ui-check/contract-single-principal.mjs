// Live check of the contract form's one-principal rule (backend 4624, since 1405/09/27): a usage contract (rent, owner use)
// has one «طرف اصلی»; once the people list has one, «طرف اصلی» leaves the role choices, a hint says why and the share box is
// off; removing the principal brings the choice back; an ownership contract keeps several principals with shares; a list
// with two principals turned into a usage contract is stopped before the request; the backend's 4624 is shown with its own
// text; a real rent save and its edit, a real purchase save with shares; en (dark) and ar texts; 390 px.
// Test data (removed before and after the run): contracts numbered «PW-SP-…».
// Needs GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD (admin); GUARDIAN_UI_DB names the database (default Guardian).
// node tools/ui-check/contract-single-principal.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { BASE_URL, openSession } from './session.mjs';
import { chooseOption, optionValues } from './searchable-select.mjs';
import { findPerson, personRowIn, pickerDialog } from './person-picker-helpers.mjs';

const L = Object.fromEntries(['fa', 'en', 'ar'].map((language) => [language,
  JSON.parse(readFileSync(new URL(`../../src/i18n/locales/${language}.json`, import.meta.url), 'utf8'))]));
const fa = L.fa;
const DB = process.env.GUARDIAN_UI_DB ?? 'Guardian';
const results = [];
const pageErrors = [];

function check(name, ok, detail = '') {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`);
}
function sql(query) {
  return execFileSync('sqlcmd', ['-S', '.', '-U', 'sa', '-P', 'master', '-d', DB, '-C', '-h', '-1', '-W', '-s', '|', '-f', '65001',
    '-Q', `SET NOCOUNT ON; ${query}`], { encoding: 'utf8' }).trim();
}
const NUMBER = 'PW-SP-';
const cleanup = () => sql(`DELETE core.ContractPerson WHERE ContractId IN (SELECT Id FROM core.Contract WHERE ContractNumber LIKE '${NUMBER}%');
  DELETE core.ContractPaymentDetail WHERE ContractId IN (SELECT Id FROM core.Contract WHERE ContractNumber LIKE '${NUMBER}%');
  DELETE core.Contract WHERE ContractNumber LIKE '${NUMBER}%'`);

// A unit without a usage contract, and three active persons without any contract.
const [unitId, unitTitle, buildingId] = sql(`SELECT TOP 1 LOWER(CAST(u.Id AS char(36))), u.Title, LOWER(CAST(f.BuildingId AS char(36)))
  FROM core.BuildingUnit u JOIN core.BuildingFloor f ON f.Id = u.BuildingFloorId
  WHERE NOT EXISTS (SELECT 1 FROM core.Contract c WHERE c.BuildingUnitId = u.Id AND c.ContractType IN (2, 4))
  ORDER BY f.BuildingId, u.Title`).split('|');
const people = sql(`SELECT TOP 3 LOWER(CAST(p.Id AS char(36))), p.FirstName, p.LastName FROM core.Person p
  WHERE p.IsActive = 1 AND NOT EXISTS (SELECT 1 FROM core.ContractPerson cp WHERE cp.PersonId = p.Id)
  ORDER BY p.PersonNumberOnDevice DESC`).split(/\r?\n/).map((line) => {
  const [id, first, last] = line.split('|');
  return { id, first, last, name: `${first} ${last}` };
});
cleanup();

const peopleTab = (dialog, t = fa) => dialog.getByRole('tab', { name: t.contracts.formTabs.people });
const shareBox = (dialog, t = fa) => dialog.getByLabel(t.contracts.contractPersons.shareAmount, { exact: true });
const personRows = (dialog, t = fa) => dialog.getByRole('region', { name: t.contracts.contractPersons.title }).locator('tbody tr');
const hint = (dialog, t = fa) => dialog.getByText(t.contracts.contractPersons.singlePrincipalHint, { exact: true });
/** The role drop-down of the new-row editor: a SearchableSelect without an id, named by its aria-label. */
const roleButton = (dialog, t = fa) => dialog.locator(`button[aria-haspopup=listbox][aria-label="${t.contracts.contractPersons.role}"]`);

async function openContracts(page) {
  const loaded = page.waitForResponse((response) => response.url().includes('Contract/GridView'));
  await page.goto(`${BASE_URL}/contracts`, { waitUntil: 'commit' });
  await loaded;
}
async function openAdd(page, t = fa) {
  await openContracts(page);
  await page.getByRole('button', { name: t.contracts.addButton }).click();
  const dialog = page.getByRole('dialog').filter({ has: page.locator('#contractTitle') });
  await dialog.locator('#contractTitle').waitFor();
  return dialog;
}
/** Chooses the contract type (on the «مشخصات» tab, opened first). */
async function setType(dialog, type, t = fa) {
  await dialog.getByRole('tab', { name: t.contracts.formTabs.details }).click();
  await chooseOption(dialog, '#contractType', { value: String(type) });
}
const roles = async (dialog, t = fa) => (await optionValues(dialog, roleButton(dialog, t))).map(Number);
const chosenRole = async (dialog, t = fa) => Number(await roleButton(dialog, t).getAttribute('data-value'));
const chooseRole = (dialog, role, t = fa) => chooseOption(dialog, roleButton(dialog, t), { value: String(role) });
async function addPerson(page, dialog, person, role, share = '', t = fa) {
  await dialog.locator('#contractNewPerson').click();
  const picker = pickerDialog(page, t.contracts.contractPersons.person);
  await picker.waitFor();
  await findPerson(picker, t, person);
  await personRowIn(picker, person).first().locator('input.grid-view-checkbox').check();
  await picker.getByRole('button', { name: t.common.confirmTitle, exact: true }).click();
  await picker.waitFor({ state: 'detached' });
  if (role !== undefined) await chooseRole(dialog, role, t);
  if (share !== '') await shareBox(dialog, t).fill(share);
  const before = await personRows(dialog, t).count().catch(() => 0);
  await dialog.getByRole('button', { name: t.common.add, exact: true }).click();
  await personRows(dialog, t).nth(before).waitFor();
}
async function chooseUnit(page, dialog) {
  await chooseOption(dialog, '#contractBuilding', { value: buildingId });
  const loaded = page.waitForResponse((response) => response.url().includes('BuildingUnit/GridView'));
  await dialog.locator('#contractTarget').click();
  await loaded;
  const picker = pickerDialog(page, fa.buildingPlacePicker.unitTitle);
  await picker.locator('tbody tr.grid-view-row').first().waitFor();
  // the filter row: the selection cell, then floor and title (the building column is left out of the picker)
  const titleFilter = picker.locator('tr.grid-view-filters td').nth(2).locator('input').first();
  const filtered = page.waitForResponse((response) => response.url().includes('BuildingUnit/GridView'));
  await titleFilter.fill(unitTitle);
  await titleFilter.press('Enter');
  await filtered;
  await page.waitForTimeout(300);
  const latin = (text) => text.replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0));
  const rows = picker.locator('tbody tr.grid-view-row');
  for (let index = 0; index < await rows.count(); index += 1) {
    const cells = (await rows.nth(index).locator('td').allInnerTexts()).map((text) => latin(text.trim()));
    if (cells.includes(unitTitle)) {
      await rows.nth(index).dblclick();
      await picker.waitFor({ state: 'detached' });
      return true;
    }
  }
  return false;
}
/** Closes the device results dialog a save may open (none while AutoSync is off). */
async function closeDeviceResults(page) {
  const results = page.getByRole('dialog').filter({ hasText: fa.deviceResults.title });
  try {
    await results.waitFor({ timeout: 2000 });
  } catch {
    return;
  }
  await results.getByRole('button', { name: fa.deviceResults.close }).click();
  await results.waitFor({ state: 'detached' });
}
async function fillIdentity(dialog, number) {
  await dialog.locator('#contractTitle').fill(`PW single principal ${number}`);
  await dialog.locator('#contractNumber').fill(number);
  await dialog.locator('#contractStartDate').fill('1405/10/01');
  await dialog.locator('#contractStartDate').press('Tab');
}

try {
  check('test data: a unit without a usage contract and three people without contracts', !!unitId && people.length === 3 && people.every((p) => p.id),
    `${unitTitle} / ${people.map((p) => p.name).join(', ')}`);
  const [p1, p2, p3] = people;

  // ---------- fa, rent: one principal ----------
  {
    const { page, shot, close } = await openSession();
    page.on('pageerror', (error) => pageErrors.push(error.message));
    let dialog = await openAdd(page);
    await setType(dialog, 2);
    await peopleTab(dialog).click();
    check('rent, empty list: «طرف اصلی» is offered and chosen, no hint', (await roles(dialog)).includes(1) && await chosenRole(dialog) === 1
      && await hint(dialog).count() === 0, JSON.stringify(await roles(dialog)));
    check('rent: the share box is off even for a principal (shares are only for ownership)', await shareBox(dialog).isDisabled());
    await addPerson(page, dialog, p1, 1);
    check('rent: the first person is added as «طرف اصلی»', (await personRows(dialog).nth(0).innerText()).includes(fa.contracts.contractPersonRoles['1']));
    const afterPrincipal = await roles(dialog);
    check('rent with a principal: «طرف اصلی» leaves the role list (نماینده، عضو خانواده، ساکن غیر خانواده، کارمند remain)',
      JSON.stringify(afterPrincipal) === JSON.stringify([11, 21, 22, 23]), JSON.stringify(afterPrincipal));
    check('rent with a principal: the role shown is the first allowed one (نماینده)', await chosenRole(dialog) === 11);
    check('rent with a principal: the hint is shown', await hint(dialog).isVisible());
    await shot('contract-single-principal-hint-fa');
    await addPerson(page, dialog, p2, 21);
    check('rent: the second person is added as «عضو خانواده»', (await personRows(dialog).nth(1).innerText()).includes(fa.contracts.contractPersonRoles['21']));
    await personRows(dialog).nth(0).getByRole('button').click();
    check('removing the principal brings «طرف اصلی» back and hides the hint', (await roles(dialog)).includes(1) && await hint(dialog).count() === 0);

    // ---------- ownership: several principals with shares ----------
    await setType(dialog, 1);
    await peopleTab(dialog).click();
    check('purchase: only «طرف اصلی» and «نماینده» are offered', JSON.stringify(await roles(dialog)) === JSON.stringify([1, 11]));
    // the family member of the rent list is not allowed in a purchase: start again
    await dialog.getByRole('button', { name: fa.common.cancel, exact: true }).click();
    dialog = await openAdd(page);
    await setType(dialog, 1);
    await chooseOption(dialog, '#contractShareUnit', { value: '1' });
    await peopleTab(dialog).click();
    await chooseRole(dialog, 1);
    check('purchase principal: the share box is on', await shareBox(dialog).isEnabled());
    await addPerson(page, dialog, p1, 1, '3');
    check('purchase with a principal: «طرف اصلی» is still offered, no hint', (await roles(dialog)).includes(1) && await hint(dialog).count() === 0);
    await addPerson(page, dialog, p2, 1, '3');
    check('purchase: two principals with 3 + 3 dang in the list', (await personRows(dialog).count()) === 2
      && (await personRows(dialog).allInnerTexts()).every((text) => text.includes(fa.contracts.contractPersonRoles['1'])));

    // ---------- two principals turned into a usage contract: stopped before the request ----------
    await setType(dialog, 2);
    await fillIdentity(dialog, `${NUMBER}X`);
    check('a unit can be chosen on the grid', await chooseUnit(page, dialog), unitTitle);
    let sent = false;
    const onRequest = (request) => { if (/Contract\/Aggregate/i.test(request.url())) sent = true; };
    page.on('request', onRequest);
    await dialog.locator('button[type=submit]').click();
    await page.waitForTimeout(700);
    page.off('request', onRequest);
    const alertText = await dialog.locator('[role=alert], .alert').first().innerText().catch(() => '');
    check('two principals in a rent: the save is not sent and the error text is shown',
      !sent && alertText.includes(fa.contracts.errors['usage-contract-single-principal']), alertText);
    check('two principals in a rent: the people tab is opened', await peopleTab(dialog).getAttribute('aria-selected') === 'true');
    check('two principals in a rent: the hint is shown', await hint(dialog).isVisible());
    await shot('contract-single-principal-stopped-fa');

    // ---------- the backend's 4624 is mapped to its own text ----------
    await personRows(dialog).nth(1).getByRole('button').click();
    await page.route('**/api/core/Contract/AggregateSave', (route) => route.fulfill({
      status: 500, contentType: 'application/json', body: JSON.stringify({ errorCodes: [4624], additionalInfo: '', stackTrace: '' }),
    }));
    await dialog.locator('button[type=submit]').click();
    await dialog.getByText(fa.contracts.errors['usage-contract-single-principal'], { exact: true }).waitFor({ timeout: 5000 }).catch(() => {});
    check('backend 4624 → «قرارداد استفاده … فقط یک طرف اصلی دارد …»',
      await dialog.getByText(fa.contracts.errors['usage-contract-single-principal'], { exact: true }).isVisible());
    await page.unroute('**/api/core/Contract/AggregateSave');
    await dialog.getByRole('button', { name: fa.common.cancel, exact: true }).click();

    // ---------- real rent save: one principal + family member, then edit ----------
    dialog = await openAdd(page);
    await setType(dialog, 2);
    await fillIdentity(dialog, `${NUMBER}R`);
    await chooseUnit(page, dialog);
    await peopleTab(dialog).click();
    await addPerson(page, dialog, p1, 1);
    await addPerson(page, dialog, p2, 21);
    await addPerson(page, dialog, p3, 22);
    const saved = page.waitForResponse((r) => /Contract\/AggregateSave/i.test(r.url()) && r.request().method() === 'POST');
    await dialog.locator('button[type=submit]').click();
    const saveStatus = (await saved).status();
    await dialog.waitFor({ state: 'detached', timeout: 10000 }).catch(() => {});
    await closeDeviceResults(page);
    const rentRoles = sql(`SELECT cp.PersonRole FROM core.ContractPerson cp JOIN core.Contract c ON c.Id = cp.ContractId
      WHERE c.ContractNumber = '${NUMBER}R' ORDER BY cp.PersonRole`).split(/\s+/).join(',');
    check('real rent save: answered 200, saved with roles 1, 21, 22', saveStatus === 200 && rentRoles === '1,21,22', `${saveStatus} ${rentRoles}`);

    await openContracts(page);
    const rentId = sql(`SELECT LOWER(CAST(Id AS char(36))) FROM core.Contract WHERE ContractNumber = '${NUMBER}R'`);
    const byId = page.waitForResponse((r) => r.url().includes(`Contract/GetById/${rentId}`) || r.url().toLowerCase().includes(`contract/getbyid/${rentId}`));
    const row = page.locator('tr.grid-view-row').filter({ hasText: `${NUMBER}R` });
    const numberFilter = page.locator('tr.grid-view-filters td').nth(1).locator('input').first();
    const filtered = page.waitForResponse((response) => response.url().includes('Contract/GridView'));
    await numberFilter.fill(`${NUMBER}R`);
    await numberFilter.press('Enter');
    await filtered;
    await row.first().waitFor({ timeout: 10000 });
    // the row's first action button is «ویرایش» (pencil)
    await row.first().locator('td.grid-view-row-actions button, td:last-child button').first().click();
    await byId.catch(() => {});
    dialog = page.getByRole('dialog').filter({ has: page.locator('#contractTitle') });
    await dialog.locator('#contractTitle').waitFor();
    await peopleTab(dialog).click();
    check('edit of the saved rent: «طرف اصلی» is not offered, the hint is shown',
      !(await roles(dialog)).includes(1) && await hint(dialog).isVisible(), JSON.stringify(await roles(dialog)));
    await shot('contract-single-principal-edit-fa');
    const updated = page.waitForResponse((r) => /Contract\/AggregateUpdate/i.test(r.url()) && r.request().method() === 'POST');
    await dialog.locator('button[type=submit]').click();
    check('edit of the saved rent: saving it unchanged works', (await updated).status() === 200);
    await dialog.waitFor({ state: 'detached', timeout: 10000 }).catch(() => {});
    await closeDeviceResults(page);

    // ---------- real purchase save with two principals and shares ----------
    dialog = await openAdd(page);
    await setType(dialog, 1);
    await chooseOption(dialog, '#contractShareUnit', { value: '1' });
    await fillIdentity(dialog, `${NUMBER}P`);
    await chooseUnit(page, dialog);
    await peopleTab(dialog).click();
    await addPerson(page, dialog, p1, 1, '3');
    await addPerson(page, dialog, p2, 1, '3');
    const savedPurchase = page.waitForResponse((r) => /Contract\/AggregateSave/i.test(r.url()) && r.request().method() === 'POST');
    await dialog.locator('button[type=submit]').click();
    const purchaseStatus = (await savedPurchase).status();
    await dialog.waitFor({ state: 'detached', timeout: 10000 }).catch(() => {});
    await closeDeviceResults(page);
    const purchaseRows = sql(`SELECT CONCAT(cp.PersonRole, ':', CAST(cp.ShareAmount AS int)) FROM core.ContractPerson cp JOIN core.Contract c ON c.Id = cp.ContractId
      WHERE c.ContractNumber = '${NUMBER}P'`).split(/\s+/).sort().join(',');
    check('real purchase save: two principals with 3 dang each', purchaseStatus === 200 && purchaseRows === '1:3,1:3', `${purchaseStatus} ${purchaseRows}`);

    // ---------- 390 px ----------
    await page.setViewportSize({ width: 390, height: 800 });
    dialog = await openAdd(page);
    await setType(dialog, 2);
    await peopleTab(dialog).click();
    await addPerson(page, dialog, p1, 1);
    const hintBox = await hint(dialog).boundingBox();
    const dialogBox = await dialog.boundingBox();
    check('390 px: the hint wraps inside the dialog', !!hintBox && !!dialogBox && hintBox.x >= dialogBox.x - 1
      && hintBox.x + hintBox.width <= dialogBox.x + dialogBox.width + 1);
    await shot('contract-single-principal-390-fa');
    check('no page errors (fa)', pageErrors.length === 0, pageErrors.join(' | '));
    await close();
  }

  // ---------- en (dark) and ar ----------
  for (const [language, locale, scheme] of [['en', 'en-US', 'dark'], ['ar', 'ar-SA', 'light']]) {
    const t = L[language];
    const { page, shot, close } = await openSession({ locale, colorScheme: scheme });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const dialog = await openAdd(page, t);
    await setType(dialog, 2, t);
    await peopleTab(dialog, t).click();
    await addPerson(page, dialog, people[0], 1, '', t);
    check(`${language}: the hint is in ${language} and «${t.contracts.contractPersonRoles['1']}» is not offered`,
      await hint(dialog, t).isVisible() && !(await roles(dialog, t)).includes(1));
    check(`${language}: page direction`, await page.evaluate(() => document.documentElement.dir) === (language === 'en' ? 'ltr' : 'rtl'));
    await shot(`contract-single-principal-${language}`);
    check(`no page errors (${language})`, errors.length === 0, errors.join(' | '));
    await close();
  }
} finally {
  cleanup();
}

const failed = results.filter((result) => !result.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
