import { chooseOption } from './searchable-select.mjs';
// Live check of the park place group picker of the car form: a multi-select grid opened from the «تردد و پارکینگ» tab.
// Add: the ticked groups are saved with the new car. Edit: the saved groups open ticked, others can be ticked, saved ones
// unticked, all removed. Cancel and Escape drop the picker's changes and leave the car form open. Also from the person's
// cars tab, and en/dark.
// Test data (removed before and after the run): groups «PW Group A/B/C» in the first parking, car «PW Park Car» of the
// active person with the lowest number on device. GUARDIAN_UI_DB names the database (default Guardian).
// Needs GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD (admin). node tools/ui-check/car-park-place-groups.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { BASE_URL, openSession } from './session.mjs';
import { choosePeople } from './person-picker-helpers.mjs';

const L = Object.fromEntries(['fa', 'en'].map((language) => [language,
  JSON.parse(readFileSync(new URL(`../../src/i18n/locales/${language}.json`, import.meta.url), 'utf8'))]));
const fa = L.fa;
const results = [];

function check(name, ok, detail = '') {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`);
}
function sql(query) {
  return execFileSync('sqlcmd', ['-S', '.', '-U', 'sa', '-P', 'master', '-d', process.env.GUARDIAN_UI_DB ?? 'Guardian', '-C', '-h', '-1', '-W', '-f', '65001',
    '-Q', `SET NOCOUNT ON; ${query}`], { encoding: 'utf8' }).trim();
}
const cleanup = () => sql(`DELETE core.CarParkPlaceGroup WHERE CarId IN (SELECT Id FROM core.Car WHERE Title LIKE 'PW Park%')
    OR ParkPlaceGroupId IN (SELECT Id FROM core.ParkPlaceGroup WHERE Title LIKE 'PW Group%');
  DELETE core.CarPerson WHERE CarId IN (SELECT Id FROM core.Car WHERE Title LIKE 'PW Park%');
  DELETE core.Car WHERE Title LIKE 'PW Park%';
  DELETE core.ParkPlaceGroup WHERE Title LIKE 'PW Group%'`);
/** Titles of the groups saved for the car, sorted, joined with "," ('' when none). */
const savedGroups = () => sql(`SELECT STRING_AGG(g.Title, ',') WITHIN GROUP (ORDER BY g.Title) FROM core.CarParkPlaceGroup x
  JOIN core.ParkPlaceGroup g ON g.Id = x.ParkPlaceGroupId JOIN core.Car c ON c.Id = x.CarId WHERE c.Title = 'PW Park Car'`)
  .replace('NULL', '');

cleanup();
const parkingId = sql('SELECT TOP 1 Id FROM core.Parking ORDER BY InsertedAt');
sql(['A', 'B', 'C'].map((letter, index) => `INSERT core.ParkPlaceGroup (Id, Title, SimultaneousCarCount, Priority, ParkingId, InsertedAt)
  VALUES (NEWID(), N'PW Group ${letter}', ${index + 1}, ${index + 50}, '${parkingId}', SYSDATETIME())`).join(';'));
const buildingTitle = sql(`SELECT b.Title FROM core.Parking p JOIN core.Building b ON b.Id = p.BuildingId WHERE p.Id = '${parkingId}'`);
const person = sql(`SELECT TOP 1 CONCAT(Id, '|', FirstName, ' ', LastName, '|', FirstName, '|', LastName) FROM core.Person
  WHERE IsActive = 1 AND FirstName <> '' AND LastName <> '' ORDER BY PersonNumberOnDevice`).split('|');
const pageErrors = [];

const carDialog = (page) => page.getByRole('dialog').filter({ has: page.locator('#carTitle') });
const pickerOf = (page, language = fa) => page.getByRole('dialog', { name: language.cars.fields.parkPlaceGroups, exact: true });
const rowBox = (picker, title) => picker.locator('tbody tr', { hasText: title }).locator('input[type=checkbox]');
const chips = async (dialog) => (await dialog.locator(`ul[aria-label="${fa.cars.fields.parkPlaceGroups}"] li`).allTextContents()).join(',');
const summary = (dialog) => dialog.locator('#carParkPlaceGroupsSummary').textContent();
const ticked = async (picker) => {
  const titles = [];
  for (const letter of ['A', 'B', 'C']) if (await rowBox(picker, `PW Group ${letter}`).isChecked()) titles.push(`PW Group ${letter}`);
  return titles.join(',');
};

/** The grid holds hundreds of cars: keep only the test car on its first page (a text filter searches on Enter). */
async function filterTestCars(page, language = fa) {
  const filtered = page.waitForResponse((response) => response.url().includes('Car/GridView'));
  await page.locator('thead').getByRole('textbox', { name: language.cars.fields.title }).fill('PW Park');
  await page.keyboard.press('Enter');
  await filtered;
}
async function openPicker(page, dialog, language = fa) {
  await dialog.getByRole('tab', { name: language.cars.formSections.traffic }).click();
  await dialog.locator('#carParkPlaceGroups').click();
  const picker = pickerOf(page, language);
  // Hundreds of groups sit in the grid: a title filter (searched on Enter) keeps the test groups on its first page.
  await picker.locator('thead').getByRole('textbox', { name: language.parkPlaceGroups.fields.title }).fill('PW Group');
  await page.keyboard.press('Enter');
  await picker.locator('tbody tr', { hasText: 'PW Group C' }).waitFor();
  return picker;
}
async function save(dialog, page) {
  const response = page.waitForResponse((r) => /Car\/(AddPersonCar|UpdatePersonCar)/.test(r.url()), { timeout: 8000 }).catch(() => null);
  await dialog.locator('button[type=submit]').click();
  const result = await response;
  await dialog.waitFor({ state: 'detached' });
  return result;
}

{
  const { page, shot, close } = await openSession();
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await page.goto(`${BASE_URL}/cars`, { waitUntil: 'commit' });
  await page.waitForResponse((response) => response.url().includes('Car/GridView'));
  await filterTestCars(page);

  // Add: nothing chosen yet; cancel drops the ticks; confirm keeps them; save stores them.
  await page.getByRole('button', { name: fa.cars.addButton }).click();
  let dialog = carDialog(page);
  await dialog.locator('#carTitle').fill('PW Park Car');
  await choosePeople(page, fa, dialog.locator('#carPerson'), fa.cars.fields.person, [{ first: person[2], last: person[3] }]);
  await dialog.locator('#carPlateString').fill('13');
  await chooseOption(dialog, '#carPlateString-1', { value: 'ب' });
  await dialog.locator('#carPlateString-2').fill('246');
  await dialog.locator('#carPlateString-3').fill('58');
  let picker = await openPicker(page, dialog);
  check('add: summary says no group before choosing', await summary(dialog) === fa.cars.parkPlaceGroupPicker.none);
  check('add: picker opens with nothing ticked', await ticked(picker) === '');
  const parkingTitle = await picker.locator('tbody tr', { hasText: 'PW Group A' }).locator('td').nth(2).textContent();
  check('picker: parking column shows the parking title', Boolean(parkingTitle) && parkingTitle !== '—', parkingTitle);
  const shownBuilding = (await picker.locator('tbody tr', { hasText: 'PW Group A' }).locator('td').nth(3).textContent()).trim();
  check('picker: building column shows the building of the parking', shownBuilding === buildingTitle, `${shownBuilding} / ${buildingTitle}`);
  await rowBox(picker, 'PW Group A').check();
  await rowBox(picker, 'PW Group B').check();
  check('picker: selection count shown', await picker.getByText(fa.gridView.selectionCount.replace('{{count}}', '2')).isVisible());
  await picker.getByRole('button', { name: fa.common.cancel, exact: true }).click();
  await picker.waitFor({ state: 'detached' });
  check('cancel: picker ticks dropped, car form still open', await summary(dialog) === fa.cars.parkPlaceGroupPicker.none
    && await dialog.locator('#carParkPlaceGroupsSummary').isVisible(), await summary(dialog));

  picker = await openPicker(page, dialog);
  check('reopen after cancel: nothing ticked', await ticked(picker) === '');
  await rowBox(picker, 'PW Group A').check();
  await rowBox(picker, 'PW Group B').check();
  await shot('car-park-groups-picker-fa');
  await picker.getByRole('button', { name: fa.common.confirmTitle, exact: true }).click();
  await picker.waitFor({ state: 'detached' });
  check('confirm: two groups listed in the form', await chips(dialog) === 'PW Group A,PW Group B'
    && await summary(dialog) === fa.common.selectedCount.replace('{{count}}', '2'), await chips(dialog));
  await shot('car-park-groups-form-fa');
  let saved = await save(dialog, page);
  check('add: both ticked groups saved with the new car', saved?.status() === 200 && savedGroups() === 'PW Group A,PW Group B', savedGroups());

  // Edit: saved groups open ticked; untick one, tick another; «selected only» narrows the grid.
  const editRow = async () => {
    await page.locator('tr', { hasText: 'PW Park Car' }).getByRole('button', { name: fa.cars.editTitle, exact: true }).click();
    const opened = carDialog(page);
    await opened.locator('#carTitle').waitFor();
    return opened;
  };
  await page.locator('tr', { hasText: 'PW Park Car' }).waitFor();
  dialog = await editRow();
  picker = await openPicker(page, dialog);
  check('edit: form lists the saved groups', await chips(dialog) === 'PW Group A,PW Group B', await chips(dialog));
  check('edit: picker opens with the saved groups ticked', await ticked(picker) === 'PW Group A,PW Group B', await ticked(picker));
  await rowBox(picker, 'PW Group A').uncheck();
  await rowBox(picker, 'PW Group C').check();
  await picker.getByRole('checkbox', { name: fa.picker.selectedOnly }).check();
  const shownRows = await picker.locator('tbody tr').allTextContents();
  check('picker: «selected only» shows just the ticked groups', shownRows.length === 2
    && shownRows.some((text) => text.includes('PW Group B')) && shownRows.some((text) => text.includes('PW Group C')), String(shownRows.length));

  // Escape closes the picker only, without its changes.
  await page.keyboard.press('Escape');
  await picker.waitFor({ state: 'detached' });
  const formOpen = await dialog.locator('#carTitle').count() === 1;
  check('Escape: picker closed, car form still open, groups unchanged', formOpen && await chips(dialog) === 'PW Group A,PW Group B',
    `form open: ${formOpen}, chips: ${await chips(dialog)}`);

  picker = await openPicker(page, dialog);
  await rowBox(picker, 'PW Group A').uncheck();
  await rowBox(picker, 'PW Group C').check();
  await picker.getByRole('button', { name: fa.common.confirmTitle, exact: true }).click();
  await picker.waitFor({ state: 'detached' });
  check('edit: form shows the new choice', await chips(dialog) === 'PW Group B,PW Group C', await chips(dialog));
  saved = await save(dialog, page);
  check('edit: unticked group removed, new group added', saved?.status() === 200 && savedGroups() === 'PW Group B,PW Group C', savedGroups());

  // Edit again: untick every group → none saved.
  dialog = await editRow();
  picker = await openPicker(page, dialog);
  check('edit again: picker opens with B and C ticked', await ticked(picker) === 'PW Group B,PW Group C', await ticked(picker));
  await rowBox(picker, 'PW Group B').uncheck();
  await rowBox(picker, 'PW Group C').uncheck();
  await picker.getByRole('button', { name: fa.common.confirmTitle, exact: true }).click();
  await picker.waitFor({ state: 'detached' });
  check('edit again: form says no group', await summary(dialog) === fa.cars.parkPlaceGroupPicker.none && await chips(dialog) === '');
  saved = await save(dialog, page);
  check('edit again: all groups removed', saved?.status() === 200 && savedGroups() === '', savedGroups());

  // The person's cars tab opens the same form; its picker works there too (not saved).
  await page.goto(`${BASE_URL}/persons/${person[0]}/edit`, { waitUntil: 'commit' });
  await page.getByRole('tab', { name: fa.persons.tabs.cars }).click();
  await page.getByRole('button', { name: fa.persons.cars.add }).click();
  dialog = carDialog(page);
  await dialog.locator('#carTitle').waitFor();
  picker = await openPicker(page, dialog);
  await rowBox(picker, 'PW Group C').check();
  await picker.getByRole('button', { name: fa.common.confirmTitle, exact: true }).click();
  await picker.waitFor({ state: 'detached' });
  check('person cars tab: picker fills the form', await chips(dialog) === 'PW Group C', await chips(dialog));
  await dialog.getByRole('button', { name: fa.common.cancel, exact: true }).click();
  await dialog.waitFor({ state: 'detached' });
  check('person cars tab: cancelling the form saves nothing', sql("SELECT COUNT(*) FROM core.Car WHERE Title LIKE 'PW Park%'") === '1');
  check('no page errors (fa)', pageErrors.length === 0, pageErrors.join(' | '));
  await close();
}

// en, dark: picker headers in English, no horizontal overflow.
{
  const { page, shot, close } = await openSession({ locale: 'en-US', colorScheme: 'dark' });
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await page.goto(`${BASE_URL}/cars`, { waitUntil: 'commit' });
  await page.waitForResponse((response) => response.url().includes('Car/GridView'));
  await filterTestCars(page, L.en);
  await page.getByRole('button', { name: L.en.cars.addButton }).click();
  const dialog = carDialog(page);
  await dialog.locator('#carTitle').waitFor();
  const picker = await openPicker(page, dialog, L.en);
  const headers = await picker.locator('thead th').allTextContents();
  check('en: picker columns in English', [L.en.parkPlaceGroups.fields.parking, L.en.parkings.fields.building].every((title) => headers.some((text) => text.includes(title))), headers.join(' | '));
  check('en: picker has no horizontal page overflow', await picker.evaluate((element) => element.getBoundingClientRect().right <= window.innerWidth + 1));
  await rowBox(picker, 'PW Group B').check();
  await shot('car-park-groups-picker-en-dark');
  await picker.getByRole('button', { name: L.en.common.confirmTitle, exact: true }).click();
  await picker.waitFor({ state: 'detached' });
  await shot('car-park-groups-form-en-dark');
  check('no page errors (en)', pageErrors.length === 0, pageErrors.join(' | '));
  await close();
}

cleanup();
check('cleanup: test cars and groups removed', sql(`SELECT COUNT(*) FROM core.Car WHERE Title LIKE 'PW Park%'`) === '0'
  && sql(`SELECT COUNT(*) FROM core.ParkPlaceGroup WHERE Title LIKE 'PW Group%'`) === '0');
const failed = results.filter((result) => !result.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
