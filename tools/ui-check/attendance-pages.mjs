// Live check of the traffic reports (/attendance, /attendance/invalid, /attendance/parking, /attendance/cars-in-parking), of the device
// event report (/device-log-report) and of the lists of elevators and parkings: every text filter answers and shows only matching rows
// (a filter on a joined column used to fail on the count query), the lists of refusal reasons and of events filter too, a refused
// traffic shows its door, its card and why it was refused, and the CSV files have the columns of the pages. The window of a row is in
// event-details.mjs. Only reads; a page without rows is named at the end, so run it on a database that has some traffics and events.
// Needs GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD (admin), GUARDIAN_API_URL and GUARDIAN_UI_URL. node tools/ui-check/attendance-pages.mjs
import { readFileSync } from 'node:fs';
import { BASE_URL, openSession } from './session.mjs';
import { createResults, fill, fitsSideways, locales, signIn } from './access-world.mjs';
import { filterOptionTexts, setFilterValues } from './multiselect-filter-helpers.mjs';

const { check, section, finish } = createResults();
const api = await signIn();
const t = locales.fa;
const r = t.attendanceReports.fields;
const PAGES = [
  ['/attendance', '/api/core/Attendance/GridViewData', [[r.building, 'BuildingTitle'], [r.device, 'DeviceTitle'], [r.door, 'DoorTitle']]],
  ['/attendance/invalid', '/api/core/Attendance/GridViewInvalidAttendance', [[r.building, 'BuildingTitle'], [r.door, 'DoorTitle'], [r.cardNumber, 'RfCardNumber']]],
  ['/attendance/parking', '/api/core/Attendance/GridViewParkingAttendance', [[r.plate, 'PlateString'], [r.parking, 'ParkingTitle'], [r.building, 'BuildingTitle']]],
  ['/attendance/cars-in-parking', '/api/core/Attendance/GridViewCarsInParking', [[r.plate, 'PlateString'], [r.parking, 'ParkingTitle'], [r.building, 'BuildingTitle']]],
  ['/device-log-report', '/api/core/DeviceLog/GridViewData', [[r.building, 'BuildingTitle'], [r.door, 'DoorTitle'], [r.device, 'DeviceTitle'], [r.description, 'Description']]],
  ['/elevators', '/api/core/Elevator/GridViewData', [[t.elevators.fields.title, 'Title'], [t.elevators.fields.building, 'BuildingTitle']]],
  ['/parkings', '/api/core/Parking/GridViewData', [[t.parkings.fields.title, 'Title'], [t.parkings.fields.building, 'BuildingTitle']]],
];
const untested = [];
const allRows = async (grid) => (await api(`${grid}?C=&S=&P=1&I=100000`)).rows;
const answerOf = (page, grid) => page.waitForResponse((response) => new URL(response.url()).pathname === grid && response.request().method() === 'GET');
async function openPage(page, route, grid) {
  const loaded = answerOf(page, grid);
  await page.goto(`${BASE_URL}${route}`, { waitUntil: 'commit' });
  await loaded;
}

/** The lines of the CSV file of the open page. */
async function csvOf(page) {
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'CSV' }).click()]);
  return readFileSync(await download.path(), 'utf8').replace(/^\uFEFF/u, '').split(/\r?\n/);
}

const { page, shot, close } = await openSession();
page.setDefaultTimeout(8000);
const pageErrors = [];
page.on('pageerror', (problem) => pageErrors.push(problem.message));

for (const [route, grid, filters] of PAGES) {
  await section(route, async () => {
    const rows = await allRows(grid);
    await openPage(page, route, grid);
    for (const [header, property] of filters) {
      const value = rows.map((row) => row[property]).find(Boolean);
      if (!value) {
        untested.push(`${route} ${property}`);
        continue;
      }
      const box = page.getByLabel(fill(t.gridView.filterColumn, { column: header }), { exact: true });
      let answered = answerOf(page, grid);
      await box.fill(value);
      await box.press('Enter');
      const response = await answered;
      const expected = rows.filter((row) => String(row[property]).includes(value)).length;
      const answer = response.status() === 200 ? await response.json() : { rows: [], totalRows: -1 };
      check(`${route}: «${header}» = «${value}» → ${expected} rows`, answer.totalRows === expected && answer.rows.every((row) => row[property].includes(value)), `${response.status()} ${answer.totalRows}`);
      answered = answerOf(page, grid);
      await box.fill('');
      await box.press('Enter');
      await answered;
    }
    await shot(`attendance-pages${route.replaceAll('/', '-')}`);
  });
}

await section('a refused traffic shows its door and its card', async () => {
  const [, grid] = PAGES[1];
  const refused = (await allRows(grid)).find((row) => row.DoorTitle && row.RfCardNumber && !row.FirstName);
  if (!refused) {
    untested.push('a refused traffic of an unknown card');
    return;
  }
  await openPage(page, '/attendance/invalid', grid);
  const box = page.getByLabel(fill(t.gridView.filterColumn, { column: r.cardNumber }), { exact: true });
  const answered = answerOf(page, grid);
  await box.fill(refused.RfCardNumber);
  await box.press('Enter');
  await answered;
  const cells = (await page.locator('tr.grid-view-row').first().locator('td').allInnerTexts()).map((text) => text.trim());
  const reason = t.refusalReasons[refused.ValidateResult];
  check('an unknown card: no person, its door, its number and the reason', cells[0] === '—' && [refused.DoorTitle, refused.RfCardNumber, reason].every((text) => cells.includes(text)), cells.join(' | '));
  const [heading, first] = await csvOf(page);
  check('the CSV has the columns of the page', [r.door, r.cardNumber, r.refusalReason, r.description].every((title) => heading.includes(title))
    && first.includes(refused.DoorTitle) && first.includes(refused.RfCardNumber), `${heading} / ${first}`);
  await shot('attendance-pages-unknown-card');
});
for (const [route, header, property, texts] of [['/attendance/invalid', r.refusalReason, 'ValidateResult', t.refusalReasons], ['/device-log-report', r.event, 'LogType', t.deviceEvents]]) {
  await section(`${route}: the list of «${header}»`, async () => {
    const [, grid] = PAGES.find(([path]) => path === route);
    const rows = await allRows(grid);
    const value = rows[0]?.[property];
    if (value === undefined) {
      untested.push(`${route} ${property}`);
      return;
    }
    await openPage(page, route, grid);
    const label = fill(t.gridView.filterColumn, { column: header });
    const options = await filterOptionTexts(page, label);
    check(`${route}: every «${header}» of the rows can be chosen by its name`, rows.every((row) => options.includes(texts[row[property]])), String(options.length));
    const answered = answerOf(page, grid);
    await setFilterValues(page, label, [value]);
    const expected = rows.filter((row) => row[property] === value).length;
    const answer = await (await answered).json();
    check(`${route}: «${header}» = «${texts[value]}» → ${expected} rows`, answer.totalRows === expected && answer.rows.every((row) => row[property] === value), String(answer.totalRows));
    await page.waitForTimeout(250);
    check(`${route}: the rows name it`, (await page.locator('tr.grid-view-row').first().locator('td').allInnerTexts()).some((text) => text.trim() === texts[value]));
  });
}

await section('the events of the devices', async () => {
  const [, grid] = PAGES.find(([path]) => path === '/device-log-report');
  await openPage(page, '/device-log-report', grid);
  const columns = [r.event, r.dateTime, r.building, r.door, r.device, r.producer, r.personNumberOnDevice, r.person, r.description];
  const headers = (await page.locator('thead tr.grid-view-headings th').allInnerTexts()).map((text) => text.trim());
  check('its columns', columns.every((title, index) => headers[index]?.startsWith(title)), headers.join(' | '));
  const [heading] = await csvOf(page);
  check('the CSV of the events has the same columns', columns.every((title) => heading.includes(title)), heading);
  const [newest] = (await allRows(grid)).map((row) => row.LogDateTime).sort().reverse();
  if (newest) check('the newest event comes first', (await (await Promise.all([answerOf(page, grid), page.reload({ waitUntil: 'commit' })]))[0].json()).rows[0].LogDateTime === newest);
});
check('no page error', pageErrors.length === 0, pageErrors.join(' | '));
await close();

await Promise.all([['en', 'en-US', 'dark', 1440], ['ar', 'ar-SA', 'light', 390]].map(([language, locale, colorScheme, width]) =>
  section(`${language} ${width}`, async () => {
    const session = await openSession({ locale, colorScheme });
    session.page.setDefaultTimeout(15000);
    await session.page.evaluate((code) => localStorage.setItem('guardian.language', code), language);
    await session.page.setViewportSize({ width, height: 900 });
    await openPage(session.page, '/attendance/invalid', PAGES[1][1]);
    const texts = locales[language].attendanceReports.fields;
    const headers = (await session.page.locator('thead tr.grid-view-headings th').allInnerTexts()).join(' | ');
    check(`${language} ${width}: translated and fits`, headers.includes(texts.door) && headers.includes(texts.cardNumber) && await fitsSideways(session.page.locator('html')), headers);
    await session.shot(`attendance-pages-invalid-${language}-${colorScheme}-${width}`);
    await openPage(session.page, '/device-log-report', '/api/core/DeviceLog/GridViewData');
    check(`${language} ${width}: the events too`, (await session.page.locator('thead tr.grid-view-headings th').allInnerTexts()).join(' | ').includes(texts.event)
      && !/deviceEvents\.|attendanceReports\./.test(await session.page.locator('main').innerText()) && await fitsSideways(session.page.locator('html')));
    await session.shot(`attendance-pages-events-${language}-${colorScheme}-${width}`);
    await session.close();
  })));
if (untested.length) console.log(`not covered (no rows): ${untested.join(' ; ')}`);
finish();
