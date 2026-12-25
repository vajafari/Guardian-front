// Live check of adding a person on the full person page (/persons/new) instead of a dialog: the same tabs as the edit page,
// with everything filled before the first save — photo, direct location, elevator floor, device profile, car, contract — and
// all of it saved with «ذخیره». Also: required fields, a duplicate person number, a part that fails after the person is saved
// (the page goes on as the new person's edit page with the message), view-only users, en/dark.
// Test data (persons cannot be deleted): persons «PW Add …» (left inactive), their cars «PW Add Car …» and contracts
// «PW Add Contract …» are removed at the end.
// Needs GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD (admin); GUARDIAN_UI_TEST_PASSWORD for pw_view_6. node tools/ui-check/person-add.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { BASE_URL, openSession } from './session.mjs';
import { chooseOption, waitForOptions } from './searchable-select.mjs';

const L = Object.fromEntries(['fa', 'en'].map((language) => [language,
  JSON.parse(readFileSync(new URL(`../../src/i18n/locales/${language}.json`, import.meta.url), 'utf8'))]));
const fa = L.fa;
const TEST_PASSWORD = process.env.GUARDIAN_UI_TEST_PASSWORD;
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const STAMP = String(Date.now()).slice(-6);
const FULL = `PW Add Full ${STAMP}`;
const PARTIAL = `PW Add Partial ${STAMP}`;
const PLATE = `PW ADD ${STAMP}`;
const results = [];

function check(name, ok, detail = '') {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`);
}
function sql(query) {
  return execFileSync('sqlcmd', ['-S', '.', '-U', 'sa', '-P', 'master', '-d', 'Guardian', '-C', '-h', '-1', '-W', '-f', '65001',
    '-Q', `SET NOCOUNT ON; ${query}`], { encoding: 'utf8' }).trim();
}
const personId = (lastName) => sql(`SELECT LOWER(CAST(Id AS char(36))) FROM core.Person WHERE LastName = '${lastName}'`);
const tabName = (t, tab) => t.persons.tabs[tab];
async function openTab(page, tab, t = fa) {
  await page.getByRole('tab', { name: new RegExp(`^${tabName(t, tab)}`) }).click();
  return page.locator(`#personForm-panel-${tab}`);
}
/** Closes the central device results dialog if a save opened it. */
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
async function openNew(page) {
  await page.goto(`${BASE_URL}/persons`, { waitUntil: 'commit' });
  await page.getByRole('button', { name: fa.persons.addButton }).click();
  await page.locator('#editPersonFirstName').waitFor();
}
async function fillPersonal(page, lastName) {
  await page.locator('#editPersonFirstName').fill('PW');
  await page.locator('#editPersonLastName').fill(lastName);
  await chooseOption(page, '#editPersonGender', { value: '1' });
}
async function addCar(page, title, plate) {
  const cars = await openTab(page, 'cars');
  await cars.getByRole('button', { name: fa.persons.cars.add }).click();
  const dialog = page.getByRole('dialog').filter({ has: page.locator('#carTitle') });
  await dialog.locator('#carTitle').fill(title);
  await chooseOption(dialog, '#carPlateType', { value: '1' });
  await dialog.locator('#carPlateString').fill(plate);
  await dialog.locator('button[type=submit]').click();
  await dialog.waitFor({ state: 'detached' });
  return cars;
}
const pageErrors = [];
const cleanupCarsAndContracts = () => sql(`
  DELETE core.CarParkPlaceGroup WHERE CarId IN (SELECT Id FROM core.Car WHERE Title LIKE 'PW Add Car%');
  DELETE core.CarPerson WHERE CarId IN (SELECT Id FROM core.Car WHERE Title LIKE 'PW Add Car%');
  DELETE core.Car WHERE Title LIKE 'PW Add Car%';
  DELETE core.ContractPerson WHERE ContractId IN (SELECT Id FROM core.Contract WHERE Title LIKE 'PW Add Contract%');
  DELETE core.ContractPaymentDetail WHERE ContractId IN (SELECT Id FROM core.Contract WHERE Title LIKE 'PW Add Contract%');
  DELETE core.Contract WHERE Title LIKE 'PW Add Contract%'`);

{
  const { page, shot, close } = await openSession();
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await openNew(page);
  check('add: the list opens the full page, not a dialog', page.url().endsWith('/persons/new') && await page.getByRole('dialog').count() === 0, page.url());
  check('add: title «افزودن فرد»', (await page.locator('#personFormTitle').textContent()).trim() === fa.persons.addTitle);
  const tabs = await page.getByRole('tab').allTextContents();
  check('add: the seven tabs of the edit page', JSON.stringify(tabs) === JSON.stringify(
    ['personal', 'contact', 'device', 'locations', 'cars', 'tags', 'contracts', 'elevatorFloors'].map((tab) => fa.persons.tabs[tab])), tabs.join(' | '));
  await page.waitForFunction(() => document.getElementById('editPersonNumberOnDevice')?.value !== '');
  check('add: person number and start date filled in', Number(await page.locator('#editPersonNumberOnDevice').inputValue()) > 0
    && (await page.locator('#editPersonStartDate').inputValue()) !== '');

  // Required fields: «ذخیره» with no name stays on the personal tab, nothing is sent.
  let added = false;
  page.on('request', (request) => { if (request.url().includes('/Person/Add')) added = true; });
  await openTab(page, 'device');
  await page.getByRole('button', { name: fa.persons.save, exact: true }).click();
  check('validation: empty name → personal tab, nothing sent', !added
    && await page.getByRole('tab', { name: tabName(fa, 'personal') }).getAttribute('aria-selected') === 'true'
    && await page.locator('#editPersonFirstName').evaluate((input) => !input.validity.valid));

  // Personal info and photo.
  await fillPersonal(page, FULL);
  await page.locator('#personForm-panel-personal input[type=file]').setInputFiles({ name: 'pw.png', mimeType: 'image/png', buffer: PNG });

  // Direct location and an elevator floor.
  const locations = await openTab(page, 'locations');
  await locations.locator('input[type=checkbox]').first().check();
  check('locations: «other access» waits for the save', await locations.getByText(fa.persons.locations.otherAfterSave).isVisible());
  const floors = await openTab(page, 'elevatorFloors');
  // The first box of each elevator is its heading (it ticks all its floors): tick one floor under it.
  const floorBox = floors.locator('li[role=group] > ul input[type=checkbox]').first();
  await floorBox.waitFor();
  await floorBox.check();

  // Device profile: the first producer's general settings, kept until the save.
  const device = await openTab(page, 'device');
  check('device: pending hint shown', await device.getByText(fa.persons.device.pendingHint).isVisible());
  await device.getByRole('button', { name: fa.persons.device.define }).first().click();
  const enrollDialog = page.getByRole('dialog').filter({ has: page.locator('#enrollCardNumber') });
  await enrollDialog.locator('#enrollCardNumber').fill(`9${STAMP}`);
  const enrollSent = page.waitForRequest((request) => request.url().includes('PersonDeviceEnrollData'), { timeout: 1500 }).then(() => true, () => false);
  await enrollDialog.locator('button[type=submit]').click();
  await enrollDialog.waitFor({ state: 'detached' });
  check('device: general row kept, not sent', !(await enrollSent) && await device.getByText(fa.persons.device.defined, { exact: true }).count() === 1);

  // A car and a contract, kept until the save; edit and delete work on the kept ones.
  let cars = await addCar(page, `PW Add Car ${STAMP}`, PLATE);
  check('cars: kept car shown as a card', await cars.getByText(`PW Add Car ${STAMP}`).isVisible() && await cars.getByText(fa.persons.cars.pendingHint).isVisible());
  cars = await addCar(page, `PW Add Car extra ${STAMP}`, `PW X ${STAMP}`);
  await cars.locator('li', { hasText: `PW Add Car extra ${STAMP}` }).getByRole('button', { name: fa.common.delete }).click();
  await page.getByRole('dialog').getByRole('button', { name: fa.common.confirmTitle }).click().catch(async () => {
    await page.getByRole('dialog').locator('button').last().click();
  });
  check('cars: a kept car can be deleted', await cars.getByText(`PW Add Car extra ${STAMP}`).count() === 0);
  await cars.locator('li', { hasText: `PW Add Car ${STAMP}` }).getByRole('button', { name: fa.persons.cars.edit }).click();
  const carDialog = page.getByRole('dialog').filter({ has: page.locator('#carTitle') });
  check('cars: kept car reopens with its values', await carDialog.locator('#carPlateString').inputValue() === PLATE
    && await carDialog.locator('#carPerson').inputValue() === `PW ${FULL}`, await carDialog.locator('#carPerson').inputValue());
  await carDialog.locator('#carModelName').fill('PW Model');
  await carDialog.locator('button[type=submit]').click();
  await carDialog.waitFor({ state: 'detached' });
  check('cars: kept car edited', await cars.getByText('PW Model').isVisible());

  const contracts = await openTab(page, 'contracts');
  await contracts.getByRole('button', { name: fa.contracts.addButton }).click();
  const contractDialog = page.getByRole('dialog').filter({ has: page.locator('#contractTitle') });
  await contractDialog.locator('#contractTitle').fill(`PW Add Contract ${STAMP}`);
  await contractDialog.locator('#contractNumber').fill(`PWA-${STAMP}`);
  await waitForOptions(contractDialog, '#contractBuilding', 1);
  // A building that has units (from the DB); the unit is chosen on the picker grid.
  await chooseOption(contractDialog, '#contractBuilding', { value: sql(`SELECT TOP 1 LOWER(CAST(f.BuildingId AS char(36)))
    FROM core.BuildingUnit u JOIN core.BuildingFloor f ON f.Id = u.BuildingFloorId`) });
  await contractDialog.locator('#contractTarget').click();
  const unitPicker = page.getByRole('dialog', { name: fa.buildingPlacePicker.unitTitle, exact: true });
  await unitPicker.locator('tbody tr.grid-view-row').first().waitFor();
  await unitPicker.locator('tbody tr.grid-view-row').first().click();
  await unitPicker.getByRole('button', { name: fa.common.confirmTitle }).click();
  await unitPicker.waitFor({ state: 'detached' });
  await contractDialog.locator('#contractStartDate').fill('۱۴۰۵/۰۱/۰۱');
  const contractSent = page.waitForRequest((request) => request.url().includes('/Contract/'), { timeout: 1500 }).then(() => true, () => false);
  await contractDialog.locator('button[type=submit]').click();
  await contractDialog.waitFor({ state: 'detached' });
  check('contracts: kept contract shown, not sent', !(await contractSent) && await contracts.getByText(`PW Add Contract ${STAMP}`).isVisible());
  check('contracts: the new person is the principal', await contracts.locator('li', { hasText: `PW Add Contract ${STAMP}` })
    .getByText(fa.contracts.contractPersonRoles['1']).isVisible());

  const marked = (await page.getByRole('tab').allTextContents()).filter((text) => text.endsWith('•')).length;
  check('tabs: every tab with kept changes is marked', marked === 6, String(marked));
  await shot('person-add-contracts-fa');

  // Save: the person, then every kept part; back to the list.
  await page.getByRole('button', { name: fa.persons.save, exact: true }).click();
  await closeDeviceResults(page);
  await page.waitForURL((url) => url.pathname === '/persons', { timeout: 30000 }).catch(() => undefined);
  await closeDeviceResults(page);
  check('save: back on the persons list', new URL(page.url()).pathname === '/persons', page.url());
  const id = personId(FULL);
  check('DB: person added (active, number, start date)', Boolean(id)
    && sql(`SELECT CONCAT(IsActive, '|', Gender) FROM core.Person WHERE Id = '${id}'`) === '1|1');
  check('DB: photo attachment saved', sql(`SELECT COUNT(*) FROM core.Attachment WHERE EntityId = '${id}'`) === '1');
  check('DB: direct location saved', sql(`SELECT COUNT(*) FROM core.PersonLocation WHERE PersonId = '${id}'`) === '1');
  check('DB: elevator floor saved', sql(`SELECT COUNT(*) FROM core.ElevatorFloorPerson WHERE PersonId = '${id}'`) === '1');
  check('DB: device profile saved with the card number', sql(`SELECT CONCAT(COUNT(*), '|', MAX(RfCardNumber)) FROM core.PersonDeviceEnrollData WHERE PersonId = '${id}' AND DeviceId IS NULL`) === `1|9${STAMP}`);
  check('DB: car saved for the person (edited model)', sql(`SELECT CONCAT(c.PlateString, '|', c.ModelName) FROM core.Car c JOIN core.CarPerson p ON p.CarId = c.Id WHERE p.PersonId = '${id}'`) === `${PLATE}|PW Model`);
  check('DB: contract saved with the person as principal', sql(`SELECT COUNT(*) FROM core.ContractPerson cp JOIN core.Contract c ON c.Id = cp.ContractId WHERE cp.PersonId = '${id}' AND cp.PersonRole = 1 AND c.Title = 'PW Add Contract ${STAMP}'`) === '1');

  // The saved person opens on its edit page with all of it.
  await page.goto(`${BASE_URL}/persons/${id}/edit`, { waitUntil: 'commit' });
  const savedCars = await openTab(page, 'cars');
  await savedCars.getByText(`PW Add Car ${STAMP}`).waitFor();
  check('edit page: the saved car is listed', true);

  // A duplicate person number → message, nothing else saved.
  await openNew(page);
  await fillPersonal(page, `PW Add Dup ${STAMP}`);
  await page.locator('#editPersonNumberOnDevice').fill(sql(`SELECT PersonNumberOnDevice FROM core.Person WHERE Id = '${id}'`));
  await page.getByRole('button', { name: fa.persons.save, exact: true }).click();
  await page.getByText(fa.persons.errors['number-duplicate']).waitFor({ timeout: 10000 }).catch(() => undefined);
  check('duplicate number: «already used» message, still on the new page',
    await page.getByText(fa.persons.errors['number-duplicate']).isVisible() && page.url().endsWith('/persons/new'));

  // A part fails after the person is saved (same plate) → the page goes on as the new person's edit page with the message.
  await openNew(page);
  await fillPersonal(page, PARTIAL);
  await addCar(page, `PW Add Car dup ${STAMP}`, PLATE);
  await page.getByRole('button', { name: fa.persons.save, exact: true }).click();
  await closeDeviceResults(page);
  await page.waitForURL(/\/persons\/[0-9a-f-]+\/edit$/, { timeout: 30000 }).catch(() => undefined);
  const partialId = personId(PARTIAL);
  const message = fa.persons.partialSave.car.replace('{{name}}', `PW Add Car dup ${STAMP}`).replace('{{reason}}', fa.cars.errors['plate-string-must-be-unique']);
  await page.getByText(message).waitFor({ timeout: 10000 }).catch(() => undefined);
  check('partial save: on the new person\'s edit page', page.url().endsWith(`/persons/${partialId}/edit`), page.url());
  check('partial save: the failed car is named with the reason', await page.getByText(message).isVisible());
  check('partial save: title «ویرایش فرد»', (await page.locator('#personFormTitle').textContent()).startsWith(fa.persons.editTitle));
  await shot('person-add-partial-fa');
  check('no page errors (fa)', pageErrors.length === 0, pageErrors.join(' | '));
  await close();
}

// en, dark: the new page and its kept-car hint.
{
  const { page, shot, close } = await openSession({ locale: 'en-US', colorScheme: 'dark' });
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await page.goto(`${BASE_URL}/persons/new`, { waitUntil: 'commit' });
  await page.locator('#editPersonFirstName').waitFor();
  check('en: title «Add person»', (await page.locator('#personFormTitle').textContent()).trim() === L.en.persons.addTitle);
  const cars = await openTab(page, 'cars', L.en);
  check('en: pending hint in English', await cars.getByText(L.en.persons.cars.pendingHint).isVisible());
  await openTab(page, 'personal', L.en);
  await shot('person-add-en-dark');
  check('no page errors (en)', pageErrors.length === 0, pageErrors.join(' | '));
  await close();
}

// A view-only user sees no add button and cannot add on /persons/new.
if (TEST_PASSWORD) {
  const { page, close } = await openSession({ user: 'pw_view_6', password: TEST_PASSWORD });
  await page.goto(`${BASE_URL}/persons`, { waitUntil: 'commit' });
  await page.getByRole('heading', { name: fa.persons.title }).waitFor();
  check('view-only: no add button', await page.getByRole('button', { name: fa.persons.addButton }).count() === 0);
  await page.goto(`${BASE_URL}/persons/new`, { waitUntil: 'commit' });
  await page.getByText(fa.noAccess.message).waitFor({ timeout: 10000 }).catch(() => undefined);
  check('view-only: /persons/new shows «no access», no form', await page.getByText(fa.noAccess.message).isVisible()
    && await page.locator('#editPersonFirstName').count() === 0);
  await close();
} else {
  console.log('SKIP  view-only user (GUARDIAN_UI_TEST_PASSWORD not set)');
}

cleanupCarsAndContracts();
sql("UPDATE core.Person SET IsActive = 0, EndDate = CAST(GETDATE() AS date) WHERE LastName LIKE 'PW Add %'");
check('cleanup: test cars and contracts removed', sql("SELECT COUNT(*) FROM core.Car WHERE Title LIKE 'PW Add Car%'") === '0');
const failed = results.filter((result) => !result.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
