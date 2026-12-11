// Live check of calendar dates in grids: cell formatting per language (fa → Solar Hijri, ar → Umm al-Qura,
// en → Gregorian), time-zone conversion, the date range filter popover and the filter values sent to the backend.
// Needs: dev server, backend, GUARDIAN_UI_USER/PASSWORD (admin), and the four PW attendance rows
// (AttendanceUniqueId PW-DATE-A..D, UTC 2025-03-19 20:29, 2025-03-19 20:30, 2025-03-20 20:29:30, 2025-03-20 20:30).
// node tools/ui-check/dates.mjs
import { readFileSync } from 'node:fs';
import { BASE_URL, openSession } from './session.mjs';

const locales = Object.fromEntries(['fa', 'en', 'ar'].map((language) => [language,
  JSON.parse(readFileSync(new URL(`../../src/i18n/locales/${language}.json`, import.meta.url), 'utf8'))]));
const dates = await import(new URL('../../src/utils/dateTime.ts', import.meta.url));
const results = [];

function check(name, ok, detail = '') {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`);
}

const latin = (text) => dates.normalizeDigits(text).replace(/[‎‏⁦-⁩]/g, '').trim();
// Text as read, without the invisible direction marks that keep a "date time" in order.
const bidiFree = (text) => text.replace(/[‎‏⁦-⁩]/g, '').trim();
const textOf = async (locator) => bidiFree(await locator.innerText());
const fill = (template, values) => Object.entries(values).reduce((text, [key, value]) => text.replace(`{{${key}}}`, value), template);

async function columnTexts(page, header) {
  const headers = await page.locator('table thead tr').first().locator('th').allInnerTexts();
  const index = headers.findIndex((text) => text.trim() === header);
  if (index < 0) return null;
  const texts = await page.locator('table tbody tr.grid-view-row').evaluateAll(
    (rows, column) => rows.map((row) => row.children[column]?.textContent ?? ''), index);
  return texts.map(bidiFree);
}

/**
 * Whether the first "yyyy/MM/dd HH:mm" in the element is drawn date first, then time, from left to right
 * (null when there is none). With `bare` the same text is measured again without its direction marks, as a control.
 */
async function dateLeftOfTime(locator, bare = false) {
  return locator.evaluate((element, measureBare) => {
    const digit = '[0-9۰-۹٠-٩]';
    const pattern = new RegExp(`(${digit}{4}/${digit}{2}/${digit}{2})\\s+(${digit}{2}:${digit}{2})`);
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      let text = node;
      let probe = null;
      if (measureBare) {
        probe = document.createElement('span');
        probe.textContent = node.textContent.replace(/[‎‏⁦-⁩]/g, '');
        element.append(probe);
        text = probe.firstChild;
      }
      const match = pattern.exec(text.textContent);
      if (!match) { probe?.remove(); continue; }
      const box = (start, length) => {
        const range = document.createRange();
        range.setStart(text, start);
        range.setEnd(text, start + length);
        return range.getBoundingClientRect();
      };
      const date = box(match.index, match[1].length);
      const time = box(match.index + match[0].length - match[2].length, match[2].length);
      probe?.remove();
      return date.right <= time.left + 0.5;
    }
    return null;
  }, bare);
}

async function openAttendance(page) {
  const response = page.waitForResponse((r) => r.url().includes('/Attendance/GridViewData'));
  await page.goto(`${BASE_URL}/attendance`, { waitUntil: 'commit' });
  const rows = await (await response).json();
  await page.waitForTimeout(400);
  return rows;
}

const nextGridRequest = (page, path) => page.waitForRequest((r) => r.url().includes(path), { timeout: 8000 });
const conditionOf = (request) => new URL(request.url()).searchParams.get('C') ?? '';

/** The one-field range filter of a column and its popover. */
function rangeFilter(page, t, header) {
  const name = fill(t.gridView.filterColumn, { column: header });
  const trigger = page.locator('button.grid-view-filter-trigger').and(page.getByRole('button', { name }));
  const popover = page.getByRole('dialog', { name, exact: true });
  const startLabel = fill(t.gridView.rangeStart, { column: header });
  const endLabel = fill(t.gridView.rangeEnd, { column: header });
  return {
    trigger,
    popover,
    from: popover.getByLabel(startLabel, { exact: true }),
    to: popover.getByLabel(endLabel, { exact: true }),
    fromCalendar: popover.locator(`.date-input:has(input[aria-label="${startLabel}"])`).getByRole('button', { name: t.datePicker.openCalendar }),
    toCalendar: popover.locator(`.date-input:has(input[aria-label="${endLabel}"])`).getByRole('button', { name: t.datePicker.openCalendar }),
    apply: popover.getByRole('button', { name: t.gridView.applyFilter }),
    open: async () => {
      await trigger.click();
      await popover.waitFor();
    },
  };
}

// ---------- fa, Tehran ----------
{
  const t = locales.fa;
  const { page, shot, close } = await openSession();
  await openAttendance(page);
  const header = t.attendanceReports.fields.dateTime;
  const cells = await columnTexts(page, header);
  check('fa: attendance cells in Solar Hijri, Tehran time',
    JSON.stringify(cells) === JSON.stringify(['۱۴۰۴/۰۱/۰۱ ۰۰:۰۰', '۱۴۰۳/۱۲/۳۰ ۲۳:۵۹', '۱۴۰۳/۱۲/۳۰ ۰۰:۰۰', '۱۴۰۳/۱۲/۲۹ ۲۳:۵۹']),
    JSON.stringify(cells));
  const firstCell = page.locator('table tbody tr.grid-view-row').first().locator('td', { hasText: '۱۴۰۴/۰۱/۰۱' });
  check('fa: a date-time cell reads date first, then time (date on the left)', await dateLeftOfTime(firstCell) === true);
  check('fa: control: without the isolate the same text would show the time first', await dateLeftOfTime(firstCell, true) === false);

  const range = rangeFilter(page, t, header);
  check('fa: the range filter is one field showing "all"', (await page.locator('.grid-view-filter-trigger').count()) === 1
    && await textOf(range.trigger) === t.gridView.allValues, await range.trigger.innerText());
  await range.open();
  check('fa: the popover opens on the column with focus in "from"', await range.from.evaluate((el) => el === document.activeElement));
  await shot('dates-fa-range-popover');

  // Typing does not apply anything until Apply.
  let sent = false;
  const onRequest = (r) => { if (r.url().includes('/Attendance/GridViewData')) sent = true; };
  page.on('request', onRequest);
  await range.from.fill('۱۴۰۳/۱۲/۳۰ ۰۰:۰۰');
  await range.to.fill('1403/12/30 23:59');
  await page.waitForTimeout(1200);
  page.off('request', onRequest);
  check('fa: typed values are not sent before Apply', !sent);

  let request = nextGridRequest(page, '/Attendance/GridViewData');
  await range.apply.click();
  let condition = conditionOf(await request);
  check('fa: Apply sends [day start, next minute) as server time',
    condition.includes('AttendanceDateTime=2025-03-20T00:00:00¤12') && condition.includes('AttendanceDateTime=2025-03-21T00:00:00¤13'),
    condition);
  await page.waitForTimeout(600);
  const filtered = await columnTexts(page, header);
  check('fa: filtered rows are exactly the two of 1403/12/30 (23:59:30 included)',
    JSON.stringify(filtered) === JSON.stringify(['۱۴۰۳/۱۲/۳۰ ۲۳:۵۹', '۱۴۰۳/۱۲/۳۰ ۰۰:۰۰']), JSON.stringify(filtered));
  check('fa: the range field shows each date before its time', await dateLeftOfTime(range.trigger) === true);
  check('fa: popover closed, the field shows the range and keeps focus',
    !(await range.popover.isVisible()) && await textOf(range.trigger) === '۱۴۰۳/۱۲/۳۰ ۰۰:۰۰ – ۱۴۰۳/۱۲/۳۰ ۲۳:۵۹'
      && await range.trigger.evaluate((el) => el === document.activeElement), await range.trigger.innerText());
  await shot('dates-fa-range-applied');

  // Reopen: values are kept; an end before the start is refused.
  await range.open();
  const fromStyle = await range.from.evaluate((input) => ({ dir: input.dir, align: getComputedStyle(input).textAlign }));
  check('fa: date-time field is left-to-right (date, then time) and still right-aligned', fromStyle.dir === 'ltr' && fromStyle.align === 'right',
    JSON.stringify(fromStyle));
  check('fa: reopened popover shows the applied values', (await range.from.inputValue()) === '۱۴۰۳/۱۲/۳۰ ۰۰:۰۰'
    && (await range.to.inputValue()) === '۱۴۰۳/۱۲/۳۰ ۲۳:۵۹');
  sent = false;
  page.on('request', onRequest);
  await range.to.fill('۱۴۰۳/۱۲/۰۱ ۰۰:۰۰');
  await range.apply.click();
  await page.waitForTimeout(1200);
  page.off('request', onRequest);
  const toMessage = await range.to.evaluate((input) => input.validationMessage);
  check('fa: an end before the start blocks Apply with the translated message',
    !sent && await range.popover.isVisible() && toMessage === fill(t.datePicker.beforeMin, { date: '۱۴۰۳/۱۲/۳۰ ۰۰:۰۰' }), toMessage);
  await range.to.fill('۱۴۰۳/۱۳/۰۱');
  check('fa: an invalid typed date is marked', (await range.to.getAttribute('aria-invalid')) === 'true'
    && (await range.to.evaluate((input) => input.validationMessage)) === t.datePicker.invalidDateTime);

  // Calendar inside the popover: clicking in it keeps the popover open; Escape closes one layer at a time.
  await range.fromCalendar.click();
  const picker = page.getByRole('dialog', { name: t.datePicker.chooseDateTime });
  await picker.waitFor();
  const month = await picker.getByLabel(t.datePicker.month, { exact: true }).evaluate((select) => select.selectedOptions[0].text);
  const weekdays = await picker.locator('thead th').allInnerTexts();
  check('fa: calendar opens on Esfand 1403 with a Saturday-first week', month === 'اسفند' && weekdays[0] === 'ش', `${month} ${weekdays[0]}`);
  const dayCount = await picker.locator('tbody button').evaluateAll((buttons) => buttons.filter((b) => b.getAttribute('aria-label').includes('اسفند')).length);
  check('fa: Esfand 1403 (leap year) has 30 days', dayCount === 30, String(dayCount));
  await picker.locator('button[data-day="2025-03-19"]').click();
  await picker.locator('input[type="time"]').fill('08:30');
  check('fa: picking a day and time inside the popover keeps it open', await range.popover.isVisible()
    && (await range.from.inputValue()) === '۱۴۰۳/۱۲/۲۹ ۰۸:۳۰', await range.from.inputValue());
  await shot('dates-fa-range-calendar');
  await page.keyboard.press('Escape');
  check('fa: first Escape closes only the calendar', !(await picker.isVisible()) && await range.popover.isVisible());
  await page.keyboard.press('Escape');
  check('fa: second Escape closes the popover without applying',
    !(await range.popover.isVisible()) && await textOf(range.trigger) === '۱۴۰۳/۱۲/۳۰ ۰۰:۰۰ – ۱۴۰۳/۱۲/۳۰ ۲۳:۵۹');

  // The clear button next to the field removes the range.
  request = nextGridRequest(page, '/Attendance/GridViewData');
  await page.locator('.grid-view-filter-clear').click();
  condition = conditionOf(await request);
  check('fa: clear removes the range', !condition.includes('AttendanceDateTime') && await textOf(range.trigger) === t.gridView.allValues,
    condition);

  // Persons: date-only column; keyboard only.
  const personsResponse = page.waitForResponse((r) => r.url().includes('/Person/GridView'));
  await page.goto(`${BASE_URL}/persons`, { waitUntil: 'commit' });
  const persons = await (await personsResponse).json();
  await page.waitForTimeout(500);
  const personRows = persons.rows ?? persons.Rows ?? Object.values(persons).find(Array.isArray) ?? [];
  const startHeader = t.persons.fields.startDate;
  const startCells = await columnTexts(page, startHeader);
  const expected = personRows.map((row) => (row.StartDate ? dates.formatApiDate(row.StartDate, 'fa') : '—'));
  check('fa: persons StartDate cells in Solar Hijri', startCells !== null && JSON.stringify(startCells) === JSON.stringify(expected),
    `${JSON.stringify(startCells?.slice(0, 3))} vs ${JSON.stringify(expected.slice(0, 3))}`);
  const updatedCells = await columnTexts(page, t.persons.deviceColumns.UpdatedAt);
  if (updatedCells) {
    const expectedUpdated = personRows.map((row) => (row.UpdatedAt ? dates.formatApiDateTime(row.UpdatedAt, 'fa') : '—'));
    check('fa: persons UpdatedAt cells as Solar Hijri date and time', JSON.stringify(updatedCells) === JSON.stringify(expectedUpdated),
      `${updatedCells[0]} vs ${expectedUpdated[0]}`);
  }
  const startRange = rangeFilter(page, t, startHeader);
  await startRange.trigger.focus();
  await page.keyboard.press('Enter');
  await startRange.popover.waitFor();
  await page.waitForTimeout(200);
  await page.keyboard.press('ArrowDown'); // opens the calendar of the focused "from" field
  const datePicker = page.getByRole('dialog', { name: t.datePicker.chooseDate });
  await datePicker.waitFor();
  const today = dates.todayIsoDate();
  check('fa: keyboard focus starts on today', (await page.evaluate(() => document.activeElement?.getAttribute('data-day'))) === today);
  await page.keyboard.press('ArrowLeft'); // RTL: the next day is on the left
  await page.keyboard.press('ArrowDown'); // one week later
  const target = dates.dayNumberToIso(dates.isoToDayNumber(today) + 8);
  check('fa: ArrowLeft (RTL) and ArrowDown move to the next day and next week',
    (await page.evaluate(() => document.activeElement?.getAttribute('data-day'))) === target);
  await page.keyboard.press('Enter');
  check('fa: Enter picks the day and returns to the field',
    (await startRange.from.inputValue()) === dates.formatIsoDate(target, 'fa') && !(await datePicker.isVisible())
      && await startRange.from.evaluate((el) => el === document.activeElement), await startRange.from.inputValue());
  request = nextGridRequest(page, '/Person/GridView');
  await page.keyboard.press('Enter'); // submits the popover form = Apply
  condition = conditionOf(await request);
  check('fa: Enter applies; a date column is filtered with a plain date', condition.includes(`StartDate=${target}¤12`)
    && !(await startRange.popover.isVisible()), condition);
  await close();
}

// ---------- en, Tehran, dark ----------
{
  const t = locales.en;
  const { page, shot, close } = await openSession({ locale: 'en-US', colorScheme: 'dark' });
  await openAttendance(page);
  const header = t.attendanceReports.fields.dateTime;
  const cells = await columnTexts(page, header);
  check('en: attendance cells in Gregorian',
    JSON.stringify(cells) === JSON.stringify(['2025/03/21 00:00', '2025/03/20 23:59', '2025/03/20 00:00', '2025/03/19 23:59']), JSON.stringify(cells));
  check('en: a date-time cell reads date, then time',
    await dateLeftOfTime(page.locator('table tbody tr.grid-view-row').first().locator('td', { hasText: '2025/03/21' })) === true);
  const range = rangeFilter(page, t, header);
  await range.open();
  await range.fromCalendar.click();
  const picker = page.getByRole('dialog', { name: t.datePicker.chooseDateTime });
  await picker.waitFor();
  await picker.getByLabel(t.datePicker.year, { exact: true }).selectOption('2025');
  await picker.getByLabel(t.datePicker.month, { exact: true }).selectOption('3');
  const weekdays = await picker.locator('thead th').evaluateAll((ths) => ths.map((th) => th.getAttribute('abbr')));
  check('en: Gregorian calendar, week starts on Sunday, March 2025 starts on Saturday',
    weekdays[0] === 'Sunday' && (await picker.locator('tbody tr').first().locator('button').nth(6).getAttribute('data-day')) === '2025-03-01',
    weekdays.join(','));
  await picker.locator('button[data-day="2025-03-20"]').click();
  check('en: picked value shown as 2025/03/20 00:00', (await range.from.inputValue()) === '2025/03/20 00:00', await range.from.inputValue());
  await shot('dates-en-dark-range-calendar');
  await picker.getByRole('button', { name: t.datePicker.done }).click();
  const request = nextGridRequest(page, '/Attendance/GridViewData');
  await range.apply.click();
  check('en: Apply sends the start only', conditionOf(await request).includes('AttendanceDateTime=2025-03-20T00:00:00¤12'));
  check('en: field shows "From 2025/03/20 00:00"', await textOf(range.trigger) === 'From 2025/03/20 00:00', await range.trigger.innerText());
  await shot('dates-en-dark-range-applied');
  await close();
}

// ---------- ar, Tehran ----------
{
  const t = locales.ar;
  const { page, shot, close } = await openSession({ locale: 'ar-SA' });
  await openAttendance(page);
  const header = t.attendanceReports.fields.dateTime;
  const cells = (await columnTexts(page, header))?.map(latin);
  check('ar: attendance cells in Umm al-Qura',
    JSON.stringify(cells) === JSON.stringify(['1446/09/21 00:00', '1446/09/20 23:59', '1446/09/20 00:00', '1446/09/19 23:59']), JSON.stringify(cells));
  check('ar: a date-time cell reads date first, then time (date on the left)',
    await dateLeftOfTime(page.locator('table tbody tr.grid-view-row').first().locator('td', { hasText: /21 00:00|٢١/ })) === true);
  const range = rangeFilter(page, t, header);
  await range.open();
  await range.to.fill('1446/09/20 23:59');
  const request = nextGridRequest(page, '/Attendance/GridViewData');
  await range.apply.click();
  check('ar: Hijri end sent as 2025-03-21T00:00:00 (exclusive)', conditionOf(await request).includes('AttendanceDateTime=2025-03-21T00:00:00¤13'));
  await range.open();
  await range.toCalendar.click();
  const picker = page.getByRole('dialog', { name: t.datePicker.chooseDateTime });
  await picker.waitFor();
  const month = await picker.getByLabel(t.datePicker.month, { exact: true }).evaluate((select) => select.selectedOptions[0].text);
  check('ar: calendar opens on the Hijri month (Ramadan 1446)', month === dates.monthNames('ar')[8], month);
  await shot('dates-ar-range-calendar');
  await close();
}

// ---------- fa, London (outside the server's zone) ----------
{
  const t = locales.fa;
  const { page, close } = await openSession({ timezoneId: 'Europe/London' });
  await openAttendance(page);
  const header = t.attendanceReports.fields.dateTime;
  const cells = await columnTexts(page, header);
  check('London: instants shown in the browser zone (UTC+0)',
    JSON.stringify(cells) === JSON.stringify(['۱۴۰۳/۱۲/۳۰ ۲۰:۳۰', '۱۴۰۳/۱۲/۳۰ ۲۰:۲۹', '۱۴۰۳/۱۲/۲۹ ۲۰:۳۰', '۱۴۰۳/۱۲/۲۹ ۲۰:۲۹']), JSON.stringify(cells));
  const range = rangeFilter(page, t, header);
  await range.open();
  await range.from.fill('۱۴۰۳/۱۲/۳۰ ۰۰:۰۰');
  const request = nextGridRequest(page, '/Attendance/GridViewData');
  await range.apply.click();
  const condition = conditionOf(await request);
  check('London: local midnight sent as the server wall time (03:30 Tehran)', condition.includes('AttendanceDateTime=2025-03-20T03:30:00¤12'), condition);
  await close();
}

const failed = results.filter((result) => !result.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
