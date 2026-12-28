// Edit dialogs/pages name the object being edited: "ویرایش آسانسور - <title>". Opens the first row's edit dialog of many pages.
// Nothing is saved or deleted (delete buttons only open a confirm that is closed again).
// node tools/ui-check/edit-title-names.mjs   (env GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD)
import { readFileSync } from 'node:fs';
import { BASE_URL, openSession } from './session.mjs';

const locales = Object.fromEntries(['fa', 'en'].map((language) => [language, JSON.parse(readFileSync(new URL(`../../src/i18n/locales/${language}.json`, import.meta.url), 'utf8'))]));
const get = (obj, path) => path.split('.').reduce((o, k) => o?.[k], obj);
// route -> key of the dialog's edit heading (several when the rows of a page open different forms)
const PAGES = [
  ['/elevators', 'elevators.editTitle'], ['/devices', 'devices.board.editTitle', 'buildingDoors.editTitle'], ['/doors', 'buildingDoors.editTitle'],
  ['/cameras', 'cameras.editTitle'],
  ['/calendars', 'calendars.editTitle'], ['/calendar-templates', 'calendarTemplates.editTitle'], ['/access-levels', 'accessLevels.editTitle'],
  ['/io-ports', 'ioPorts.editTitle'], ['/relays', 'relays.editTitle'], ['/wiegands', 'wiegands.editTitle'], ['/access-groups', 'accessGroups.editTitle'],
  ['/parkings', 'parkings.editTitle'], ['/park-place-groups', 'parkPlaceGroups.editTitle'], ['/positions', 'positions.editTitle'],
  ['/field-of-studies', 'fieldOfStudies.editTitle'], ['/contractors', 'contractors.editTitle'], ['/users', 'users.editTitle'], ['/user-groups', 'userGroups.editTitle'],
  ['/cars', 'cars.editTitle'], ['/building-spaces', 'buildingSpaces.editTitle'], ['/temp-access-persons', 'tempAccessPersons.editTitle'],
  ['/fin/cash-accounts', 'cashAccounts.editTitle'], ['/fin/cheques', 'cheques.editTitle'],
  ['/fin/service-billing-types', 'serviceBillingTypes.editTitle'], ['/contracts', 'contracts.editTitle'],
];
let failures = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failures += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`);
};
const t = locales.fa;
const { page, shot, close } = await openSession({ locale: 'fa-IR' });
const untested = [];
try {
  for (const [route, ...keys] of PAGES) {
    const headings = keys.map((key) => get(t, key));
    const gridResponse = page.waitForResponse((r) => /GridView|\/Search|GetAll/.test(r.url()) && r.url().includes('/api/'), { timeout: 8000 }).catch(() => null);
    await page.goto(`${BASE_URL}${route}`, { waitUntil: 'commit' });
    await gridResponse;
    await page.waitForTimeout(1500);
    const rows = page.locator('table tbody tr');
    if (await rows.count() === 0 || (await rows.first().locator('td').count()) < 2) { untested.push(`${route} (no rows)`); continue; }
    const buttons = rows.first().locator('td').last().locator('button');
    const n = await buttons.count();
    let found = null;
    for (let i = 0; i < n && !found; i += 1) {
      await buttons.nth(i).click();
      await page.waitForTimeout(500);
      const dialogHeading = await page.locator('[role=dialog] h4, .dialog h4, .ReactModal__Content h4').first().textContent({ timeout: 1500 }).catch(() => null);
      if (headings.some((heading) => dialogHeading?.startsWith(heading))) found = dialogHeading.trim();
      else { await page.keyboard.press('Escape'); await page.waitForTimeout(300); }
    }
    if (!found) { untested.push(`${route} (edit dialog not reached)`); continue; }
    const suffix = found.slice(headings.find((heading) => found.startsWith(heading)).length);
    check(`${route}: "${found}"`, suffix.startsWith(' - ') && suffix.length > 3 && !suffix.includes('undefined') && !suffix.includes('null'));
    if (route === '/elevators') await shot('edit-title-elevator');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
  }
} finally {
  await close();
}
console.log('not covered:', untested.join(' ; ') || '-');
console.log(failures ? `\n${failures} FAILED` : '\nall passed');
process.exitCode = failures ? 1 : 0;
