// Live check of the grid exports: every grid has Excel and CSV, and a file holds every row of the current filter — all pages,
// not only the shown one — with the visible columns as shown (rendered titles, not ids). Server grid built-in export
// (/park-place-groups), local grid (the car form's park place group picker), backend exports (persons, users).
// Test data (removed before and after): park place groups «PW Exp …».
// Needs GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD (admin). node tools/ui-check/grid-exports.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { BASE_URL, openSession } from './session.mjs';

const fa = JSON.parse(readFileSync(new URL('../../src/i18n/locales/fa.json', import.meta.url), 'utf8'));
const results = [];
function check(name, ok, detail = '') {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`);
}
function sql(query) {
  return execFileSync('sqlcmd', ['-S', '.', '-U', 'sa', '-P', 'master', '-d', 'Guardian', '-C', '-h', '-1', '-W', '-f', '65001',
    '-Q', `SET NOCOUNT ON; ${query}`], { encoding: 'utf8' }).trim();
}
const cleanup = () => sql("DELETE core.CarParkPlaceGroup WHERE ParkPlaceGroupId IN (SELECT Id FROM core.ParkPlaceGroup WHERE Title LIKE 'PW Exp%'); DELETE core.ParkPlaceGroup WHERE Title LIKE 'PW Exp%'");
cleanup();
const parkingId = sql('SELECT TOP 1 Id FROM core.Parking ORDER BY InsertedAt');
// 20 groups: more than one grid page (15).
sql(Array.from({ length: 20 }, (_, index) => `INSERT core.ParkPlaceGroup (Id, Title, SimultaneousCarCount, Priority, ParkingId, InsertedAt)
  VALUES (NEWID(), N'PW Exp ${String(index + 1).padStart(2, '0')}', ${index + 1}, ${index + 100}, '${parkingId}', SYSDATETIME())`).join(';'));

/** Clicks an export button and returns the downloaded file's name and text. */
async function download(page, scope, label) {
  const event = page.waitForEvent('download', { timeout: 30000 });
  await scope.getByRole('button', { name: label, exact: true }).click();
  const file = await event;
  return { name: file.suggestedFilename(), text: readFileSync(await file.path(), 'utf8') };
}
const csvRows = (text) => text.replace(/^﻿/u, '').split('\r\n');
const excelRows = (text) => (text.match(/<Row>/gu) ?? []).length;

const pageErrors = [];
const { page, shot, close } = await openSession();
page.on('pageerror', (error) => pageErrors.push(error.message));

// Server grid without an export endpoint: built-in Excel and CSV.
await page.goto(`${BASE_URL}/park-place-groups`, { waitUntil: 'commit' });
await page.waitForResponse((response) => response.url().includes('ParkPlaceGroup/GridViewData'));
const card = page.locator('main');
check('server grid: Excel and CSV buttons', await card.getByRole('button', { name: fa.gridView.export.excel, exact: true }).isVisible()
  && await card.getByRole('button', { name: fa.gridView.export.csv, exact: true }).isVisible());
const titleFilter = card.locator('thead input').first();
let filtered = page.waitForResponse((response) => response.url().includes('ParkPlaceGroup/GridViewData'));
await titleFilter.fill('PW Exp');
await titleFilter.press('Enter'); // a text filter is searched on Enter
await filtered;
await page.waitForTimeout(300);
check('server grid: filtered grid shows one page of 15', await card.locator('tbody tr').count() === 15);
let csv = await download(page, card, fa.gridView.export.csv);
let lines = csvRows(csv.text);
check('CSV: every filtered row, all pages (20 + header)', lines.length === 21, `${lines.length} lines`);
check('CSV: file named after the grid, .csv', /^ParkPlaceGroup-\d{4}-\d{2}-\d{2}\.csv$/u.test(csv.name), csv.name);
check('CSV: UTF-8 BOM for Excel', csv.text.startsWith('﻿'));
check('CSV: header in the UI language', lines[0].includes(`"${fa.parkPlaceGroups.fields.title}"`) && lines[0].includes(`"${fa.parkPlaceGroups.fields.parking}"`), lines[0]);
check('CSV: rendered parking title, not its id', !csv.text.toLowerCase().includes(parkingId.toLowerCase()) && lines[1].split(',')[1] !== '""', lines[1]);
const excel = await download(page, card, fa.gridView.export.excel);
check('Excel: every filtered row (20 + header)', excelRows(excel.text) === 21 && excel.name.endsWith('.xml'), `${excelRows(excel.text)} rows, ${excel.name}`);

filtered = page.waitForResponse((response) => response.url().includes('ParkPlaceGroup/GridViewData'));
await titleFilter.fill('PW Exp 07');
await titleFilter.press('Enter');
await filtered;
await page.waitForTimeout(300);
csv = await download(page, card, fa.gridView.export.csv);
lines = csvRows(csv.text);
check('CSV: a narrower filter → only its row', lines.length === 2 && lines[1].includes('PW Exp 07'), lines.join(' | '));

await shot('grid-exports-server-fa');

// Local grid: the car form's park place group picker.
await page.goto(`${BASE_URL}/cars`, { waitUntil: 'commit' });
await page.waitForResponse((response) => response.url().includes('Car/GridView'));
await page.getByRole('button', { name: fa.cars.addButton }).click();
const carDialog = page.getByRole('dialog').filter({ has: page.locator('#carTitle') });
await carDialog.getByRole('tab', { name: fa.cars.formSections.traffic }).click();
await carDialog.getByRole('button', { name: fa.cars.parkPlaceGroupPicker.open }).click();
const picker = page.getByRole('dialog', { name: fa.cars.fields.parkPlaceGroups, exact: true });
// The dev DB holds a group per unit besides the test groups: narrow the picker to the test groups first (Enter searches).
const pickerTitleFilter = picker.locator('thead input:not([type=checkbox])').first();
await pickerTitleFilter.fill('PW Exp');
await pickerTitleFilter.press('Enter');
await picker.locator('tbody tr', { hasText: 'PW Exp 01' }).waitFor();
await pickerTitleFilter.fill('PW Exp 1');
await pickerTitleFilter.press('Enter');
await page.waitForTimeout(700);
csv = await download(page, picker, fa.gridView.export.csv);
lines = csvRows(csv.text);
// PW Exp 10..19 = 10 rows.
check('local grid: CSV holds the filtered rows', lines.length === 11, `${lines.length} lines`);
await picker.getByRole('button', { name: fa.common.cancel, exact: true }).click();
await carDialog.getByRole('button', { name: fa.common.cancel, exact: true }).click();

// Backend exports keep their endpoint and the visible columns.
await page.goto(`${BASE_URL}/persons`, { waitUntil: 'commit' });
await page.waitForResponse((response) => response.url().includes('/Person/GridView'));
const personCsvRequest = page.waitForRequest((request) => request.url().includes('GridViewPersonFullInfoWithDeviceCsv'));
csv = await download(page, page.locator('main'), fa.gridView.export.csv);
const personCsvUrl = (await personCsvRequest).url();
check('persons: CSV from the backend with the visible columns', personCsvUrl.includes('Cols=') && csv.text.length > 0, csv.name);
await page.goto(`${BASE_URL}/users`, { waitUntil: 'commit' });
await page.waitForResponse((response) => response.url().includes('Account/GridView'));
const userCsvRequest = page.waitForRequest((request) => request.url().includes('GridViewDataSummaryCsv'));
csv = await download(page, page.locator('main'), fa.gridView.export.csv);
check('users: CSV from the backend', Boolean(await userCsvRequest) && csv.text.length > 0, csv.name);

check('no page errors', pageErrors.length === 0, pageErrors.join(' | '));
await close();
cleanup();
const failed = results.filter((result) => !result.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
