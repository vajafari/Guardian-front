import { chooseOption, selectedValue } from './searchable-select.mjs';
// Live check of the car form's «تردد و پارکینگ» tab: three titled sections (parking, entry, notes) like the details tab, and
// «فعال» on the details tab beside the colour; the park place groups in the shared picker card (count, chips, the picker button on the summary line); the tag number beside the way the
// car is recognised («روش شناسایی خودرو», tag or plate by default) with its hint, the auto-open checkbox under them, all the height of a field; a car saved with these values and
// shown again on edit; en (dark), ar, 390 px.
// Test data (removed before and after the run): car «PW Traffic Car» of the person with device number 3.
// Needs GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD (admin). node tools/ui-check/car-traffic-tab.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { BASE_URL, openSession } from './session.mjs';
import { choosePeople } from './person-picker-helpers.mjs';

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
  return execFileSync('sqlcmd', ['-S', '.', '-U', 'sa', '-P', 'master', '-d', 'Guardian', '-C', '-h', '-1', '-W', '-f', '65001',
    '-Q', `SET NOCOUNT ON; ${query}`], { encoding: 'utf8' }).trim();
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const cleanup = () => sql(`DELETE core.CarParkPlaceGroup WHERE CarId IN (SELECT Id FROM core.Car WHERE Title = 'PW Traffic Car');
  DELETE core.CarPerson WHERE CarId IN (SELECT Id FROM core.Car WHERE Title = 'PW Traffic Car');
  DELETE core.Car WHERE Title = 'PW Traffic Car'`);
const [personFirst, personLast] = sql("SELECT CONCAT(FirstName, '|', LastName) FROM core.Person WHERE PersonNumberOnDevice = 3").split('|');
const firstGroup = sql('SELECT TOP 1 Title FROM core.ParkPlaceGroup ORDER BY Title');
cleanup();

const visibleLegends = (dialog) => dialog.locator('[role=tabpanel]:not([hidden]) legend').allTextContents();
/** Boxes of the traffic tab's controls. */
const layout = (dialog) => dialog.evaluate((element) => {
  const rect = (selector) => element.querySelector(selector)?.getBoundingClientRect();
  const tag = rect('#carTagNumber');
  const way = rect('#carVerificationStyle');
  const autoOpen = element.querySelector('#carTagNumber').closest('fieldset').querySelector('label:has(input[type=checkbox])').getBoundingClientRect();
  const picker = rect('#carParkPlaceGroups');
  const summary = rect('#carParkPlaceGroupsSummary');
  const box = element.querySelector('#carParkPlaceGroupsSummary').closest('.rounded-xl').getBoundingClientRect();
  return {
    tagBesideWay: Math.abs(tag.bottom - way.bottom) <= 2 && Math.abs(tag.left - way.left) > 50,
    autoOpenUnderTag: autoOpen.top >= tag.bottom && Math.abs(autoOpen.left - tag.left) <= 2 && Math.abs(autoOpen.width - tag.width) <= 2,
    autoOpenHeight: Math.round(autoOpen.height), tagHeight: Math.round(tag.height), wayHeight: Math.round(way.height),
    pickerInCard: picker.top >= box.top && picker.bottom <= box.bottom && Math.abs((picker.top + picker.bottom) / 2 - (summary.top + summary.bottom) / 2) <= 4,
    fits: element.scrollWidth <= element.clientWidth + 1,
  };
});
async function openAdd(page, t) {
  const loaded = page.waitForResponse((response) => response.url().includes('Car/GridView'));
  await page.goto(`${BASE_URL}/cars`, { waitUntil: 'commit' });
  await loaded;
  await page.getByRole('button', { name: t.cars.addButton }).click();
  const dialog = page.getByRole('dialog').filter({ has: page.locator('#carTitle') });
  await dialog.locator('#carTitle').waitFor();
  await dialog.getByRole('tab', { name: t.cars.formSections.traffic, exact: true }).click();
  return dialog;
}

try {
  // ---------- fa, light ----------
  {
    const { page, shot, close } = await openSession();
    page.on('pageerror', (error) => pageErrors.push(error.message));
    const dialog = await openAdd(page, fa);
    const s = fa.cars.formSections;
    check('traffic tab: three titled sections — parking, entry, notes', same(await visibleLegends(dialog), [s.parking, s.entry, s.notes]), (await visibleLegends(dialog)).join(' | '));
    check('traffic tab: no «فعال» checkbox any more', await dialog.locator('[role=tabpanel]:not([hidden])').getByLabel(fa.cars.fields.isActive).count() === 0);
    let box = await layout(dialog);
    check('entry: tag number and «روش شناسایی خودرو» side by side, «باز شدن خودکار درب» under the tag, all as high as a field',
      box.tagBesideWay && box.autoOpenUnderTag && Math.abs(box.autoOpenHeight - box.tagHeight) <= 2 && Math.abs(box.wayHeight - box.tagHeight) <= 2, JSON.stringify(box));
    check('entry: a new car is recognised by tag or plate, the hint says what the choice does', await selectedValue(dialog, '#carVerificationStyle') === '3'
      && await dialog.getByText(fa.cars.verificationStyleHint, { exact: true }).isVisible());
    check('parking: the picker button in the card, on the line of the summary', box.pickerInCard, JSON.stringify(box));
    check('parking: an empty box says no group is chosen', await dialog.locator('#carParkPlaceGroupsSummary').innerText() === fa.cars.parkPlaceGroupPicker.none);
    check('no sideways overflow', box.fits);
    await shot('car-traffic-empty-fa');

    // choose a group → chip in the box
    await dialog.locator('#carParkPlaceGroups').click();
    const picker = page.getByRole('dialog', { name: fa.cars.fields.parkPlaceGroups, exact: true });
    await picker.locator('thead').getByRole('textbox', { name: fa.parkPlaceGroups.fields.title }).fill(firstGroup);
    await page.keyboard.press('Enter');
    const row = picker.locator('tbody tr', { hasText: firstGroup }).first();
    await row.waitFor();
    await row.locator('input[type=checkbox]').check();
    await picker.getByRole('button', { name: fa.common.confirmTitle, exact: true }).click();
    await picker.waitFor({ state: 'detached', timeout: 5000 });
    const chips = await dialog.locator(`ul[aria-label="${fa.cars.fields.parkPlaceGroups}"] li`).allTextContents();
    check('parking: the chosen group is a chip inside the box, with the count', chips.includes(firstGroup)
      && (await dialog.locator('#carParkPlaceGroupsSummary').innerText()).includes('1'), chips.join(','));

    // fill and save
    await dialog.locator('#carTagNumber').fill('PW-TAG-77');
    await chooseOption(dialog, '#carVerificationStyle', { value: '1' });
    await dialog.getByLabel(fa.cars.fields.autoOpenDoor).check();
    await dialog.locator('#carDescription').fill('PW traffic description');
    await shot('car-traffic-filled-fa');
    await dialog.getByRole('tab', { name: fa.cars.formSections.details, exact: true }).click();
    // «فعال» is on the details tab now, a tile beside the colour, as high as the field, on by default for a new car
    const active = dialog.getByLabel(fa.cars.fields.isActive);
    const activeBox = await dialog.evaluate((element) => {
      const color = element.querySelector('#carColor').getBoundingClientRect();
      const tile = element.querySelector('#carColor').closest('fieldset').querySelector('label:has(input[type=checkbox])').getBoundingClientRect();
      const title = element.querySelector('#carTitle').getBoundingClientRect();
      const section = element.querySelector('#carColor').closest('fieldset').getBoundingClientRect();
      // the last field of the section: under the title / model / colour row, in the title's column, inside the box
      return { lastRow: tile.top >= color.bottom - 1, underTitle: Math.abs(tile.right - title.right) <= 2 && Math.abs(tile.width - title.width) <= 2,
        inside: tile.bottom <= section.bottom, height: Math.round(tile.height), colorHeight: Math.round(color.height) };
    });
    check('details tab: «فعال» checked for a new car, the last field of «مالک و مشخصات خودرو», a field-high tile', await active.isChecked()
      && activeBox.lastRow && activeBox.underTitle && activeBox.inside && Math.abs(activeBox.height - activeBox.colorHeight) <= 2, JSON.stringify(activeBox));
    await active.uncheck();
    await shot('car-details-active-fa');
    await dialog.locator('#carTitle').fill('PW Traffic Car');
    await choosePeople(page, fa, dialog.locator('#carPerson'), fa.cars.fields.person, [{ first: personFirst, last: personLast }]);
    await chooseOption(dialog, '#carPlateType', { value: '1' });
    await dialog.locator('#carPlateString').fill('PW-TRF 1');
    const saved = page.waitForResponse((r) => /Car\/AddPersonCar/.test(r.url()), { timeout: 10000 });
    await dialog.locator('button[type=submit]').click();
    check('save: Car/AddPersonCar 200', (await saved).status() === 200);
    await dialog.waitFor({ state: 'detached' });
    const db = sql(`SELECT CONCAT(TagNumber, '|', VerificationStyle, '|', AutoOpenDoor, '|', IsActive, '|', CarDescription, '|',
      (SELECT COUNT(*) FROM core.CarParkPlaceGroup g WHERE g.CarId = c.Id)) FROM core.Car c WHERE Title = 'PW Traffic Car'`);
    check('DB: tag, recognised by the tag only, auto open, inactive, description and the group saved', db === 'PW-TAG-77|1|1|0|PW traffic description|1', db);

    // reopen on edit
    const filtered = page.waitForResponse((response) => response.url().includes('Car/GridView'));
    await page.locator('thead').getByRole('textbox', { name: fa.cars.fields.title }).fill('PW Traffic');
    await page.keyboard.press('Enter');
    await filtered;
    await page.locator('tr', { hasText: 'PW Traffic Car' }).getByRole('button', { name: fa.cars.editTitle, exact: true }).click();
    const edit = page.getByRole('dialog').filter({ has: page.locator('#carTitle') });
    await edit.getByRole('tab', { name: fa.cars.formSections.traffic, exact: true }).click();
    await edit.locator(`ul[aria-label="${fa.cars.fields.parkPlaceGroups}"] li`).first().waitFor({ timeout: 10000 });
    check('edit: the saved values come back on the traffic tab', await edit.locator('#carTagNumber').inputValue() === 'PW-TAG-77'
      && await selectedValue(edit, '#carVerificationStyle') === '1'
      && await edit.getByLabel(fa.cars.fields.autoOpenDoor).isChecked()
      && await edit.locator('#carDescription').inputValue() === 'PW traffic description'
      && (await edit.locator(`ul[aria-label="${fa.cars.fields.parkPlaceGroups}"] li`).allTextContents()).includes(firstGroup));
    await shot('car-traffic-edit-fa');
    await edit.getByRole('tab', { name: fa.cars.formSections.details, exact: true }).click();
    check('edit: «فعال» comes back unchecked on the details tab', !await edit.getByLabel(fa.cars.fields.isActive).isChecked());
    await close();
  }

  // ---------- en (dark), ar, narrow ----------
  for (const [language, locale, colorScheme] of [['en', 'en-US', 'dark'], ['ar', 'ar-SA', 'light']]) {
    const t = locales[language];
    const { page, shot, close } = await openSession({ locale, colorScheme });
    page.on('pageerror', (error) => pageErrors.push(error.message));
    await page.evaluate((lng) => localStorage.setItem('guardian.language', lng), language);
    const dialog = await openAdd(page, t);
    const s = t.cars.formSections;
    const box = await layout(dialog);
    check(`${language}: section titles translated`, same(await visibleLegends(dialog), [s.parking, s.entry, s.notes]), (await visibleLegends(dialog)).join(' | '));
    check(`${language}: same layout, no overflow`, box.tagBesideWay && box.autoOpenUnderTag && box.pickerInCard && box.fits, JSON.stringify(box));
    await shot(`car-traffic-${language}`);
    await close();
  }
  {
    const { page, shot, close } = await openSession();
    await page.setViewportSize({ width: 390, height: 800 });
    const dialog = await openAdd(page, fa);
    const stacked = await dialog.evaluate((element) => {
      const tag = element.querySelector('#carTagNumber').getBoundingClientRect();
      const way = element.querySelector('#carVerificationStyle').getBoundingClientRect();
      const autoOpen = element.querySelector('#carTagNumber').closest('fieldset').querySelector('label:has(input[type=checkbox])').getBoundingClientRect();
      return { under: way.top >= tag.bottom - 1 && autoOpen.top >= way.bottom - 1, fits: element.scrollWidth <= element.clientWidth + 1 };
    });
    check('390 px: the fields go one under the other, nothing overflows', stacked.under && stacked.fits, JSON.stringify(stacked));
    await shot('car-traffic-narrow');
    await close();
  }
} finally {
  cleanup();
}

check('cleanup: test car removed', sql("SELECT COUNT(*) FROM core.Car WHERE Title = 'PW Traffic Car'") === '0');
check('no page errors', pageErrors.length === 0, pageErrors.slice(0, 3).join(' | '));
const failed = results.filter((result) => !result.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exitCode = failed.length ? 1 : 0;
