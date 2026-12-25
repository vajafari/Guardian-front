// Live check of the car form (/cars): its tabs and titled sections, the plate typed in parts for every plate type, its
// validation messages, the saved PlateString ("12 ب 345 67": printed order, Latin digits, one space), reopening, a saved
// plate that does not fit its type, the duplicate-plate error, plates shown left to right in the grid, en/dark.
// Test data (removed before and after the run): cars «PW Plate …» of the person with device number 3.
// Needs GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD (admin). node tools/ui-check/car-form.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { BASE_URL, openSession } from './session.mjs';
import { optionTexts, waitForOptions, chooseOption, optionValues } from './searchable-select.mjs';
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
  return execFileSync('sqlcmd', ['-S', '.', '-U', 'sa', '-P', 'master', '-d', 'Guardian', '-C', '-h', '-1', '-W', '-f', '65001',
    '-Q', `SET NOCOUNT ON; ${query}`], { encoding: 'utf8' }).trim();
}
const savedPlate = (title) => sql(`SELECT CONCAT(PlateType, '|', PlateString) FROM core.Car WHERE Title = N'${title}'`);
const cleanup = () => sql(`DELETE core.CarParkPlaceGroup WHERE CarId IN (SELECT Id FROM core.Car WHERE Title LIKE 'PW Plate%');
  DELETE core.CarPerson WHERE CarId IN (SELECT Id FROM core.Car WHERE Title LIKE 'PW Plate%');
  DELETE core.Car WHERE Title LIKE 'PW Plate%'`);
const [personFirst, personLast] = sql("SELECT CONCAT(FirstName, '|', LastName) FROM core.Person WHERE PersonNumberOnDevice = 3").split('|');
const personRow = { first: personFirst, last: personLast };
const errorText = (key, part, length) => fa.cars.plate.errors[key].replace('{{part}}', fa.cars.plate.parts[part]).replace('{{length}}', String(length ?? ''));

cleanup();
const pageErrors = [];

/** The grid holds hundreds of cars: keep only the test cars on its first page (a text filter searches on Enter). */
async function filterTestCars(page, t = fa) {
  const filtered = page.waitForResponse((response) => response.url().includes('Car/GridView'));
  await page.locator('thead').getByRole('textbox', { name: t.cars.fields.title }).fill('PW Plate');
  await page.keyboard.press('Enter');
  await filtered;
}
async function openAdd(page) {
  await page.getByRole('button', { name: fa.cars.addButton }).click();
  const dialog = page.getByRole('dialog');
  await dialog.locator('#carTitle').waitFor();
  return dialog;
}
async function save(dialog, page) {
  const response = page.waitForResponse((r) => /Car\/(AddPersonCar|UpdatePersonCar)/.test(r.url()), { timeout: 8000 }).catch(() => null);
  await dialog.locator('button[type=submit]').click();
  return response;
}
/** The message the browser would show for the first invalid field of the form, and that field's id. */
const firstInvalid = (dialog) => dialog.locator('form').evaluate((form) => {
  const field = [...form.elements].find((element) => element.willValidate && !element.checkValidity());
  return field ? { id: field.id || field.previousElementSibling?.id, message: field.validationMessage } : null;
});
/** True when the parts of "12 ب 345 67" inside the element appear left to right on screen, in printed order. */
const inPrintedOrder = (locator) => locator.evaluate((element) => {
  const text = element.firstChild;
  const left = (needle) => {
    const start = text.textContent.indexOf(needle);
    const range = document.createRange();
    range.setStart(text, start);
    range.setEnd(text, start + needle.length);
    return range.getBoundingClientRect().left;
  };
  return left('12') < left('ب') && left('ب') < left('345') && left('345') < left('67');
});
const PLATE_TEXT = /12 ب\u200E? 345 67/;
async function typeNational(dialog, [series, letter, serial, province]) {
  await dialog.locator('#carPlateString').fill(series);
  await chooseOption(dialog, '#carPlateString-1', { value: letter });
  await dialog.locator('#carPlateString-2').fill(serial);
  await dialog.locator('#carPlateString-3').fill(province);
}

{
  const { page, shot, close } = await openSession();
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await page.goto(`${BASE_URL}/cars`, { waitUntil: 'commit' });
  await page.waitForResponse((response) => response.url().includes('Car/GridView'));
  await filterTestCars(page);
  let dialog = await openAdd(page);

  const legends = await dialog.locator('[role=tabpanel]:not([hidden]) legend').allTextContents();
  const tabs = await dialog.getByRole('tab').allTextContents();
  check('form: details and traffic tabs, details in two titled sections', JSON.stringify(tabs) === JSON.stringify(
    [fa.cars.formSections.details, fa.cars.formSections.traffic]) && JSON.stringify(legends) === JSON.stringify(
    [fa.cars.formSections.car, fa.cars.formSections.plate]), `${tabs.join(' | ')} / ${legends.join(' | ')}`);
  check('plate: national by default with four parts', await dialog.locator('#carPlateType').getAttribute('data-value') === '0'
    && await dialog.locator('#carPlateString').count() === 1 && await dialog.locator('#carPlateString-3').count() === 1);
  check('plate: label points at the first part', await dialog.locator('label[for="carPlateString"]').count() === 1);
  check('plate: «ایران» shown next to the province code', await dialog.getByText(fa.cars.plate.iran, { exact: true }).isVisible());
  const letters = await dialog.locator('#carPlateString-1 option').allTextContents();
  check('plate: national letters (no گ, D, S; ژ marked for disabled)', letters.includes('ب') && letters.includes('الف')
    && !letters.includes('گ') && !letters.includes('D') && letters.some((text) => text.startsWith('ژ ♿')), `${letters.length - 1} letters`);

  // Persian digits become Latin, a full part moves on to the next one.
  await dialog.locator('#carPlateString').pressSequentially('۱۲');
  check('plate: Persian digits typed → Latin', await dialog.locator('#carPlateString').inputValue() === '12');
  check('plate: full part moves to the letter', await dialog.locator('#carPlateString-1').evaluate((element) => element === document.activeElement));
  await dialog.locator('#carPlateString-2').pressSequentially('3a4');
  check('plate: letters dropped from a digit part', await dialog.locator('#carPlateString-2').inputValue() === '34');

  // Validation through native validity, in the user's language.
  await dialog.locator('#carTitle').fill('PW Plate National');
  await choosePeople(page, fa, dialog.locator('#carPerson'), fa.cars.fields.person, [personRow]);
  let invalid = await firstInvalid(dialog);
  check('validation: missing letter → «choose from the list»', invalid?.id === 'carPlateString-1' && invalid.message === errorText('choice', 'letter'), JSON.stringify(invalid));
  await chooseOption(dialog, '#carPlateString-1', { value: 'ب' });
  invalid = await firstInvalid(dialog);
  check('validation: two of three digits → «must be 3 digits»', invalid?.id === 'carPlateString-2' && invalid.message === errorText('length', 'serial', 3), JSON.stringify(invalid));
  await dialog.locator('#carPlateString-2').fill('045');
  invalid = await firstInvalid(dialog);
  check('validation: leading zero → «cannot start with zero»', invalid?.id === 'carPlateString-2' && invalid.message === errorText('leading-zero', 'serial'), JSON.stringify(invalid));
  await dialog.locator('#carPlateString-2').fill('345');
  invalid = await firstInvalid(dialog);
  check('validation: empty province → «enter the province code»', invalid?.id === 'carPlateString-3' && invalid.message === errorText('required', 'province'), JSON.stringify(invalid));
  const blocked = await save(dialog, page);
  check('validation: submit blocked while a part is invalid (no request)', blocked === null);
  await dialog.locator('#carPlateString-3').fill('67');
  const savedAs = dialog.locator('p', { hasText: fa.cars.plate.savedAs }).locator('bdi');
  check('plate: complete plate shows the saved string', PLATE_TEXT.test(await savedAs.textContent()));
  check('plate: saved string shown in printed order in RTL', await inPrintedOrder(savedAs));
  await shot('car-form-national-fa');
  const added = await save(dialog, page);
  check('save: national plate saved as "12 ب 345 67"', added?.status() === 200 && savedPlate('PW Plate National') === '0|12 ب 345 67', savedPlate('PW Plate National'));
  await dialog.waitFor({ state: 'detached' });

  // The grid keeps the printed order in RTL.
  const gridCell = page.locator('td bdi[dir="ltr"]', { hasText: PLATE_TEXT });
  await gridCell.waitFor();
  check('grid: plate shown in printed order in RTL', await inPrintedOrder(gridCell));

  // Reopen, then walk through the other plate types on the same car.
  const editRow = async () => {
    await page.locator('tr', { hasText: 'PW Plate National' }).getByRole('button', { name: fa.cars.editTitle, exact: true }).click();
    const opened = page.getByRole('dialog');
    await opened.locator('#carTitle').waitFor();
    return opened;
  };
  dialog = await editRow();
  check('reopen: parts filled from the saved plate', await dialog.locator('#carPlateString').inputValue() === '12'
    && await dialog.locator('#carPlateString-1').getAttribute('data-value') === 'ب' && await dialog.locator('#carPlateString-2').inputValue() === '345'
    && await dialog.locator('#carPlateString-3').inputValue() === '67');
  await chooseOption(dialog, '#carPlateType', { value: '3' });
  check('temporary passage: digits kept, letter fixed to گ', await dialog.locator('#carPlateString').inputValue() === '12'
    && await dialog.locator('#carPlateString-2').inputValue() === '345' && await dialog.locator('#carPlateString-1').count() === 0
    && /12 گ\u200E? 345 67/.test(await dialog.locator('p', { hasText: fa.cars.plate.savedAs }).locator('bdi').textContent()));
  await chooseOption(dialog, '#carPlateType', { value: '6' });
  const diplomaticLetters = await optionValues(dialog, '#carPlateString-1');
  check('diplomatic: D / S letters, digits kept', JSON.stringify(diplomaticLetters) === JSON.stringify(['—', 'D', 'S'])
    && await dialog.locator('#carPlateString-3').inputValue() === '67');
  await chooseOption(dialog, '#carPlateString-1', { value: 'D' });
  let saved = await save(dialog, page);
  await dialog.waitFor({ state: 'detached' });
  check('diplomatic: saved as "12 D 345 67"', saved?.status() === 200 && savedPlate('PW Plate National') === '6|12 D 345 67', savedPlate('PW Plate National'));

  const cases = [
    { type: '2', name: 'motorcycle', fill: [['#carPlateString', '123'], ['#carPlateString-1', '45678']], expected: '2|123 45678' },
    { type: '4', name: 'free zone', select: [['#carPlateString', 'کیش']], fill: [['#carPlateString-1', '01234']], expected: '4|کیش 01234' },
    { type: '5', name: 'historic', fill: [['#carPlateString', '12345']], expected: '5|12345' },
    { type: '7', name: 'protocol', fill: [['#carPlateString', '1234']], expected: '7|1234' },
    { type: '1', name: 'free text', fill: [['#carPlateString', 'PW-FREE 1']], expected: '1|PW-FREE 1' },
  ];
  for (const testCase of cases) {
    dialog = await editRow();
    await chooseOption(dialog, '#carPlateType', { value: testCase.type });
    for (const [selector, value] of testCase.select ?? []) await chooseOption(dialog, selector, { value });
    for (const [selector, value] of testCase.fill) await dialog.locator(selector).fill(value);
    if (testCase.type === '2') {
      invalid = await firstInvalid(dialog);
      check('motorcycle: two rows, city code then number', invalid === null
        && await dialog.locator('#carPlateString').evaluate((city) => city.getBoundingClientRect().bottom <= document.getElementById('carPlateString-1').getBoundingClientRect().top));
      await shot('car-form-motorcycle-fa');
      await dialog.locator('#carPlateString').fill('023');
      invalid = await firstInvalid(dialog);
      check('motorcycle: city code cannot start with zero', invalid?.message === errorText('leading-zero', 'city'), JSON.stringify(invalid));
      await dialog.locator('#carPlateString').fill('123');
    }
    if (testCase.type === '4') await shot('car-form-free-zone-fa');
    saved = await save(dialog, page);
    await dialog.waitFor({ state: 'detached' });
    check(`${testCase.name}: saved as "${testCase.expected.split('|')[1]}"`, saved?.status() === 200 && savedPlate('PW Plate National') === testCase.expected,
      savedPlate('PW Plate National'));
  }

  // A saved plate that does not fit its type (typed as free text, then the type changed in the DB).
  sql("UPDATE core.Car SET PlateType = 0, PlateString = N'PW OLD' WHERE Title = 'PW Plate National'");
  await page.reload({ waitUntil: 'commit' });
  await page.waitForResponse((response) => response.url().includes('Car/GridView'));
  await filterTestCars(page);
  dialog = await editRow();
  check('unreadable plate: warning names the old plate, parts empty',
    await dialog.getByText(fa.cars.plate.unreadable.replace('{{plate}}', 'PW OLD')).isVisible() && await dialog.locator('#carPlateString').inputValue() === '');
  await typeNational(dialog, ['12', 'ب', '345', '67']);
  saved = await save(dialog, page);
  await dialog.waitFor({ state: 'detached' });
  check('unreadable plate: typed again and saved', savedPlate('PW Plate National') === '0|12 ب 345 67');

  // Same plate on another car → the backend's duplicate error.
  dialog = await openAdd(page);
  await dialog.locator('#carTitle').fill('PW Plate Duplicate');
  await choosePeople(page, fa, dialog.locator('#carPerson'), fa.cars.fields.person, [personRow]);
  await typeNational(dialog, ['12', 'ب', '345', '67']);
  saved = await save(dialog, page);
  check('duplicate plate: «already used» message', await dialog.getByText(fa.cars.errors['plate-string-must-be-unique']).isVisible(), String(saved?.status()));
  await dialog.getByRole('button', { name: fa.common.cancel }).click();

  // The easy access car form lists the car with its plate in printed order.
  await page.goto(`${BASE_URL}/easy-access-cars`, { waitUntil: 'commit' });
  await page.getByRole('button', { name: fa.easyAccessCars.addButton }).click();
  const easyDialog = page.getByRole('dialog');
  await waitForOptions(easyDialog, '#easyAccessCarCar', 1);
  const optionText = (await optionTexts(easyDialog, '#easyAccessCarCar')).find((text) => text.includes('PW Plate National')) ?? '';
  check('easy access car: plate in the car list, isolated left to right',
    optionText.includes('\u206612 ب\u200E 345 67\u2069'), JSON.stringify(optionText));
  await easyDialog.getByRole('button', { name: fa.common.cancel }).click().catch(() => page.keyboard.press('Escape'));
  check('no page errors (fa)', pageErrors.length === 0, pageErrors.join(' | '));
  await close();
}

// en, dark: the plate stays left to right, sections in English.
{
  const { page, shot, close } = await openSession({ locale: 'en-US', colorScheme: 'dark' });
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await page.goto(`${BASE_URL}/cars`, { waitUntil: 'commit' });
  await page.waitForResponse((response) => response.url().includes('Car/GridView'));
  await page.getByRole('button', { name: L.en.cars.addButton }).click();
  const dialog = page.getByRole('dialog');
  await dialog.locator('#carTitle').waitFor();
  check('en: sections in English', (await dialog.locator('[role=tabpanel]:not([hidden]) legend').allTextContents())[1] === L.en.cars.formSections.plate);
  await typeNational(dialog, ['12', 'ب', '345', '67']);
  check('en: plate box is left to right', await dialog.locator('#carPlateString').evaluate((series) => {
    const province = document.getElementById('carPlateString-3');
    return series.getBoundingClientRect().left < province.getBoundingClientRect().left;
  }));
  check('en: saved string in printed order', await inPrintedOrder(dialog.locator('p', { hasText: L.en.cars.plate.savedAs }).locator('bdi')));
  check('en: no horizontal overflow in the dialog', await dialog.evaluate((element) => element.scrollWidth <= element.clientWidth + 1));
  await shot('car-form-en-dark');
  await close();
}

cleanup();
check('cleanup: test cars removed', sql("SELECT COUNT(*) FROM core.Car WHERE Title LIKE 'PW Plate%'") === '0');
const failed = results.filter((result) => !result.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
