import { chooseOption } from './searchable-select.mjs';
// Live check of the calendar date fields in forms and of dates on detail pages.
// Adds a person "PW Date Check" (left in the dev DB: persons cannot be deleted), edits its birthday, checks the DB
// and the detail page, then the date fields of a report page, in fa (Solar Hijri), ar and en.
// Needs: dev server, backend, GUARDIAN_UI_USER/PASSWORD (admin).
// node tools/ui-check/date-forms.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { BASE_URL, openSession } from './session.mjs';

const fa = JSON.parse(readFileSync(new URL('../../src/i18n/locales/fa.json', import.meta.url), 'utf8'));
const en = JSON.parse(readFileSync(new URL('../../src/i18n/locales/en.json', import.meta.url), 'utf8'));
const ar = JSON.parse(readFileSync(new URL('../../src/i18n/locales/ar.json', import.meta.url), 'utf8'));
const dates = await import(new URL('../../src/utils/dateTime.ts', import.meta.url));
const LAST_NAME = 'PW Date Check';
const results = [];

function check(name, ok, detail = '') {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`);
}

function sql(query) {
  return execFileSync('sqlcmd', ['-S', '.', '-U', 'sa', '-P', 'master', '-d', process.env.GUARDIAN_UI_DB ?? 'Guardian', '-C', '-h', '-1', '-W', '-f', '65001',
    '-Q', `SET NOCOUNT ON; ${query}`], { encoding: 'utf8' }).trim();
}

const validity = (locator) => locator.evaluate((input) => ({
  valid: input.validity.valid, missing: input.validity.valueMissing, message: input.validationMessage,
}));

// ---------- fa: add person with a Solar Hijri start date ----------
{
  const t = fa;
  const { page, shot, close } = await openSession();
  const grid = page.waitForResponse((r) => r.url().includes('/Person/GridView'));
  await page.goto(`${BASE_URL}/persons`, { waitUntil: 'commit' });
  await grid;
  // Adding a person opens the person page (/persons/new), the same form as editing.
  await page.getByRole('button', { name: t.persons.addButton }).click();
  const dialog = page.locator('main');
  await page.locator('#editPersonFirstName').waitFor();
  const start = dialog.locator('#editPersonStartDate');
  check('fa: start date defaults to today in Solar Hijri',
    (await start.inputValue()) === dates.formatIsoDate(dates.todayIsoDate(), 'fa'), await start.inputValue());

  await dialog.locator('#editPersonFirstName').fill('PW');
  await dialog.locator('#editPersonLastName').fill(LAST_NAME);
  await chooseOption(dialog, '#editPersonGender', { value: '1' });
  await page.waitForFunction(() => document.getElementById('editPersonNumberOnDevice')?.value !== '', null, { timeout: 5000 }).catch(() => {});
  if (!(await dialog.locator('#editPersonNumberOnDevice').inputValue())) {
    await dialog.locator('#editPersonNumberOnDevice').fill(String(900000 + Math.floor(Math.random() * 99999)));
  }

  // Required: an empty date blocks the submit.
  let added = false;
  const onRequest = (r) => { if (r.url().includes('/Person/Add')) added = true; };
  page.on('request', onRequest);
  await start.fill('');
  await page.getByRole('button', { name: t.persons.save, exact: true }).click();
  await page.waitForTimeout(500);
  const empty = await validity(start);
  check('fa: empty required date blocks the submit', empty.missing && !added, JSON.stringify(empty));

  // A date that does not exist (Mehr has 30 days) is invalid and blocks the submit.
  await start.fill('۱۴۰۴/۰۷/۳۱');
  await page.getByRole('button', { name: t.persons.save, exact: true }).click();
  await page.waitForTimeout(500);
  const invalid = await validity(start);
  check('fa: non-existent Solar Hijri date is rejected with the translated message',
    !invalid.valid && invalid.message === t.datePicker.invalidDate && !added && (await start.getAttribute('aria-invalid')) === 'true',
    JSON.stringify(invalid));
  page.off('request', onRequest);

  // Picker inside the dialog: Escape closes only the picker.
  const field = dialog.locator('.date-input:has(#editPersonStartDate)');
  await field.getByRole('button', { name: t.datePicker.openCalendar }).click();
  const picker = page.getByRole('dialog', { name: t.datePicker.chooseDate });
  await picker.waitFor();
  await shot('date-forms-fa-dialog-picker');
  await page.keyboard.press('Escape');
  check('fa: Escape closes the picker and keeps the form open', !(await picker.isVisible()) && await start.isVisible());

  // Pick 1404/01/01 = 2025-03-21 with the month/year selects.
  await field.getByRole('button', { name: t.datePicker.openCalendar }).click();
  await picker.waitFor();
  await chooseOption(picker, picker.getByLabel(t.datePicker.year, { exact: true }), { value: '1404' });
  await chooseOption(picker, picker.getByLabel(t.datePicker.month, { exact: true }), { value: '1' });
  await picker.locator('button[data-day="2025-03-21"]').click();
  check('fa: picking Farvardin 1 1404 fills the field and closes the picker',
    (await start.inputValue()) === '۱۴۰۴/۰۱/۰۱' && !(await picker.isVisible()) && (await start.getAttribute('aria-invalid')) === null,
    await start.inputValue());

  const request = page.waitForRequest((r) => r.url().includes('/Person/Add'));
  const response = page.waitForResponse((r) => r.url().includes('/Person/Add'));
  await page.getByRole('button', { name: t.persons.save, exact: true }).click();
  const payload = (await request).postDataJSON();
  const status = (await response).status();
  check('fa: Person/Add sends startDate 2025-03-21', payload.startDate === '2025-03-21' && status === 200, `${payload.startDate} ${status}`);
  await page.waitForURL((url) => url.pathname === '/persons', { timeout: 15000 }).catch(() => {});
  // The backend assigns its own id: find the newest test person.
  const saved = sql(`SELECT TOP 1 CONVERT(varchar(10), StartDate, 23) + '|' + CONVERT(varchar(36), Id) FROM core.Person WHERE LastName = N'${LAST_NAME}' ORDER BY InsertedAt DESC`);
  const [dbStart, id] = saved.split('|');
  check('fa: DB StartDate is 2025-03-21', dbStart === '2025-03-21', saved);

  // There is no separate person preview: its old address opens the person's form, which shows the date in Solar Hijri.
  const person = page.waitForResponse((r) => r.url().includes('/Person/'));
  await page.goto(`${BASE_URL}/persons/${id}`, { waitUntil: 'commit' });
  await person;
  await page.waitForURL(`**/persons/${id}/edit`, { timeout: 10000 }).catch(() => {});
  check('fa: /persons/:id opens the person\'s form', page.url().endsWith(`/persons/${id}/edit`), page.url());

  // Edit: type a birthday in Solar Hijri with Latin digits.
  const birthday = page.locator('#editPersonBirthday');
  await birthday.waitFor();
  await page.locator('#editPersonStartDate').waitFor();
  check('fa: edit page loads the start date', (await page.locator('#editPersonStartDate').inputValue()) === '۱۴۰۴/۰۱/۰۱',
    await page.locator('#editPersonStartDate').inputValue());
  await birthday.fill('1370/6/31');
  await birthday.blur();
  check('fa: typed 1370/6/31 is shown as ۱۳۷۰/۰۶/۳۱', (await birthday.inputValue()) === '۱۳۷۰/۰۶/۳۱', await birthday.inputValue());
  const update = page.waitForRequest((r) => r.url().includes('/Person/Update'));
  const updated = page.waitForResponse((r) => r.url().includes('/Person/Update'));
  await page.getByRole('button', { name: t.persons.save, exact: true }).click();
  const updatePayload = (await update).postDataJSON();
  check('fa: Person/Update sends birthday 1991-09-22 and keeps startDate',
    updatePayload.birthday === '1991-09-22' && updatePayload.startDate === '2025-03-21' && (await updated).status() === 200,
    `${updatePayload.birthday} ${updatePayload.startDate}`);
  await page.waitForURL(/\/persons$/, { timeout: 10000 }).catch(() => {});
  check('fa: saving returns to the persons list', new URL(page.url()).pathname === '/persons', page.url());
  check('fa: DB Birthday is 1991-09-22', sql(`SELECT CONVERT(varchar(10), Birthday, 23) FROM core.Person WHERE Id = '${id}'`) === '1991-09-22');
  await page.goto(`${BASE_URL}/persons/${id}/edit`, { waitUntil: 'commit' });
  await page.locator('#editPersonBirthday').waitFor();
  await page.waitForTimeout(800);
  check('fa: form shows birthday ۱۳۷۰/۰۶/۳۱ again', (await page.locator('#editPersonBirthday').inputValue()) === '۱۳۷۰/۰۶/۳۱',
    await page.locator('#editPersonBirthday').inputValue());
  await shot('date-forms-fa-detail');

  // Report page: native date inputs replaced; footer year in Solar Hijri.
  await page.goto(`${BASE_URL}/fin/reports/ledger`, { waitUntil: 'commit' });
  const from = page.locator('#ledgerDateFrom');
  await from.waitFor();
  await from.fill('۱۴۰۴/۰۱/۰۱');
  check('fa: report date field is a calendar text field', (await from.getAttribute('type')) === 'text' && (await from.inputValue()) === '۱۴۰۴/۰۱/۰۱');
  const year = dates.formatDigits(dates.isoToCalendar(dates.todayIsoDate(), 'persian').year, 'fa');
  check('fa: footer shows the Solar Hijri year', (await page.locator('footer').innerText()).includes(year), await page.locator('footer').innerText());
  await shot('date-forms-fa-ledger');
  globalThis.personId = id;
  await close();
}

// ---------- en and ar: the same person ----------
for (const [language, t, locale, expectedStart, expectedBirthday] of [
  ['en', en, 'en-US', '2025/03/21', '1991/09/22'],
  ['ar', ar, 'ar-SA', '1446/09/21', '1412/03/13'],
]) {
  const { page, shot, close } = await openSession({ locale, colorScheme: language === 'en' ? 'dark' : 'light' });
  const id = globalThis.personId;
  await page.goto(`${BASE_URL}/persons/${id}/edit`, { waitUntil: 'commit' });
  const field = page.locator('#editPersonBirthday');
  await field.waitFor();
  await page.waitForTimeout(800);
  const start = dates.normalizeDigits(await page.locator('#editPersonStartDate').inputValue());
  check(`${language}: edit page shows start ${expectedStart} and birthday ${expectedBirthday}`,
    start === expectedStart && dates.normalizeDigits(await field.inputValue()) === expectedBirthday, `${start} ${await field.inputValue()}`);
  await page.locator('.date-input:has(#editPersonBirthday)').getByRole('button', { name: t.datePicker.openCalendar }).click();
  await page.getByRole('dialog', { name: t.datePicker.chooseDate }).waitFor();
  await shot(`date-forms-${language}-edit-picker`);
  await close();
}

const failed = results.filter((result) => !result.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
