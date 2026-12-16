// Live check of the persons grid actions and the fixed actions column of GridView:
// - persons grid: no preview on row click, edit / view and deactivate / activate buttons, removed count columns,
//   back from the form keeps the search, view-only users get the form read-only;
// - GridView: the actions column stays on the inline-end edge (left in fa, right in en) while the columns scroll;
// - the location people dialog opens a person's form, not the removed preview;
// - sync with devices (Communication/SyncPerson): the dialog with the real (empty) answer, and with stubbed results,
//   error and a slow answer; the central results dialog still opens for other saves;
// - deactivate errors 6008 / 6031; InsertedAt / UpdatedAt / PersonType filters; the button that clears every column filter.
// Test data: the newest person "PW Date Check" (from date-forms.mjs); its status is toggled off and back on.
// Permission checks need GUARDIAN_UI_TEST_PASSWORD and the users of `setup-permission-users.mjs 6`.
// node tools/ui-check/persons-grid.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { BASE_URL, openSession } from './session.mjs';

const locales = Object.fromEntries(['fa', 'en'].map((language) => [language,
  JSON.parse(readFileSync(new URL(`../../src/i18n/locales/${language}.json`, import.meta.url), 'utf8'))]));
const LAST_NAME = 'PW Date Check';
const REMOVED_COLUMNS = ['تعداد برچسب‌ها', 'تعداد جزئیات برچسب‌ها', 'تعداد پیوست‌ها', 'تعداد مناطق مستقیم', 'تعداد مناطق قراردادی',
  'تعداد جزئیات مناطق قراردادی', 'تعداد ثبت‌های دستگاه', 'تعداد جزئیات ثبت‌های دستگاه', 'تعداد خودروها', 'تعداد جزئیات خودروها',
  'تعداد جزئیات مناطق مستقیم'];
const dates = await import(new URL('../../src/utils/dateTime.ts', import.meta.url));
const results = [];
const fill = (template, values) => Object.entries(values).reduce((text, [key, value]) => text.replace(`{{${key}}}`, value), template);
const conditionOf = (request) => new URL(request.url()).searchParams.get('C') ?? '';

function check(name, ok, detail = '') {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`);
}
function sql(query) {
  return execFileSync('sqlcmd', ['-S', '.', '-U', 'sa', '-P', 'master', '-d', 'Guardian', '-C', '-h', '-1', '-W',
    '-Q', `SET NOCOUNT ON; ${query}`], { encoding: 'utf8' }).trim();
}

const personId = sql(`SELECT TOP 1 LOWER(CONVERT(varchar(36), Id)) FROM core.Person WHERE LastName = N'${LAST_NAME}' ORDER BY InsertedAt DESC`);
if (!personId) throw new Error(`No person "${LAST_NAME}"; run date-forms.mjs first`);
sql(`UPDATE core.Person SET IsActive = 1 WHERE Id = '${personId}'`);
const isActive = () => sql(`SELECT CAST(IsActive AS int) FROM core.Person WHERE Id = '${personId}'`);

async function openPersons(page) {
  const loaded = page.waitForResponse((r) => r.url().includes('/Person/GridViewPersonFullInfoWithDevice'));
  await page.goto(`${BASE_URL}/persons`, { waitUntil: 'commit' });
  await loaded;
  await page.locator('tr.grid-view-row').first().waitFor();
}
async function search(page, t, text) {
  // The list keeps its search in the router state, also across a reload: the same text sends nothing new.
  if (await page.getByLabel(t.persons.searchPlaceholder).inputValue() === text) return;
  const loaded = page.waitForResponse((r) => r.url().includes('/Person/GridViewPersonFullInfoWithDevice'));
  await page.getByLabel(t.persons.searchPlaceholder).fill(text);
  await page.getByLabel(t.persons.searchPlaceholder).press('Enter'); // the search box is searched on Enter
  await loaded;
  await page.waitForTimeout(300);
}
// The newest test person, told apart from older ones by its number on the device.
const personNumber = sql(`SELECT PersonNumberOnDevice FROM core.Person WHERE Id = '${personId}'`);
async function personRow(page) {
  const row = page.locator('tr.grid-view-row').filter({ has: page.locator('td', { hasText: new RegExp(`^${personNumber}$`) }) });
  await row.waitFor();
  return row;
}
// Where the first row's actions cell sits in the scroll box, before and after scrolling to the far inline end.
/** Whether the grid's empty / loading message lies inside the visible part of its scroll box, at both scroll ends. */
async function emptyStateInView(scope) {
  return scope.locator('.grid-view-scroll').first().evaluate(async (box) => {
    const state = box.querySelector('.grid-view-state');
    if (!state) return { found: false };
    const rtl = getComputedStyle(box).direction === 'rtl';
    const inside = () => {
      const boxRect = box.getBoundingClientRect();
      const rect = state.getBoundingClientRect();
      const left = boxRect.left + box.clientLeft;
      return rect.left >= left - 1 && rect.right <= left + box.clientWidth + 1 && rect.width > 0;
    };
    box.scrollLeft = 0;
    await new Promise(requestAnimationFrame);
    const atStart = inside();
    box.scrollLeft = rtl ? -box.scrollWidth : box.scrollWidth;
    await new Promise(requestAnimationFrame);
    const atEnd = inside();
    const scrolled = Math.abs(box.scrollLeft);
    box.scrollLeft = 0;
    return { found: true, atStart, atEnd, scrolled, text: state.textContent.trim() };
  });
}

async function stickyLayout(page) {
  return page.evaluate(async () => {
    const box = document.querySelector('.grid-view-scroll');
    const cell = box.querySelector('tr.grid-view-row > td.grid-view-row-actions');
    const head = box.querySelector('.grid-view-headings > th.grid-view-row-actions');
    const rtl = getComputedStyle(box).direction === 'rtl';
    const edgeGap = () => {
      const boxRect = box.getBoundingClientRect();
      const cellRect = cell.getBoundingClientRect();
      // Distance between the cell and the scroll box's inline-end edge (left in RTL, right in LTR); scrollbars excluded.
      return rtl ? cellRect.left - (boxRect.left + box.clientLeft) : (boxRect.left + box.clientLeft + box.clientWidth) - cellRect.right;
    };
    box.scrollLeft = 0;
    await new Promise(requestAnimationFrame);
    const before = edgeGap();
    box.scrollLeft = rtl ? -box.scrollWidth : box.scrollWidth;
    await new Promise(requestAnimationFrame);
    const scrolled = Math.abs(box.scrollLeft);
    const after = edgeGap();
    const headAligned = Math.abs(head.getBoundingClientRect().left - cell.getBoundingClientRect().left) < 1;
    const alpha = (color) => { const match = color.match(/rgba?\(([^)]+)\)/); const parts = match ? match[1].split(/[ ,/]+/).filter(Boolean) : []; return parts.length > 3 ? Number(parts[3]) : 1; };
    return { rtl, overflows: box.scrollWidth > box.clientWidth + 1, scrolled, before, after, headAligned,
      position: getComputedStyle(cell).position, opaque: alpha(getComputedStyle(cell).backgroundColor) === 1 };
  });
}

// ---------- admin, fa ----------
{
  const t = locales.fa;
  const { page, shot, close } = await openSession();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await openPersons(page);

  const headers = (await page.locator('.grid-view-headings th').allInnerTexts()).map((text) => text.trim());
  check('columns: the eleven count columns are gone', REMOVED_COLUMNS.every((label) => !headers.includes(label)), headers.join(' | '));

  const layout = await stickyLayout(page);
  check('fa: actions column fixed on the left edge while the columns scroll', layout.rtl && layout.overflows && layout.scrolled > 0
    && layout.position === 'sticky' && Math.abs(layout.before) < 1.5 && Math.abs(layout.after) < 1.5 && layout.headAligned, JSON.stringify(layout));
  check('fa: actions cell is opaque, so scrolled columns do not show through', layout.opaque);
  await shot('persons-grid-sticky-fa');
  // Selected rows keep an opaque actions cell too.
  await page.locator('tr.grid-view-row').first().locator('input.grid-view-checkbox').check();
  const selectedCell = await page.locator('tr.grid-view-row').first().locator('td.grid-view-row-actions')
    .evaluate((cell) => getComputedStyle(cell).backgroundImage);
  check('fa: selected row: the actions cell keeps a solid base under the tint', selectedCell.includes('gradient'), selectedCell);
  await page.locator('tr.grid-view-row').first().locator('input.grid-view-checkbox').uncheck();

  await search(page, t, LAST_NAME);
  let row = await personRow(page);
  const name = (await row.locator('.grid-view-row-actions button').first().getAttribute('aria-label')).replace(/^.*«(.*)»$/, '$1');
  check('row: edit, sync and deactivate buttons', same(await row.locator('.grid-view-row-actions button').evaluateAll((buttons) => buttons.map((b) => b.getAttribute('aria-label'))),
    [t.persons.actions.edit.replace('{{name}}', name), fill(t.persons.actions.sync, { name }), t.persons.actions.inactivate.replace('{{name}}', name)]));

  // The add page (/persons/new) lists the type names too; going back returns to the filtered list.
  await page.getByRole('button', { name: t.persons.addButton }).click();
  await page.locator('#editPersonType').waitFor();
  check('person type: the add page lists the real type names',
    same(await page.locator('#editPersonType option').allInnerTexts(), ['1', '2', '3', '4'].map((value) => t.persons.personTypes[value])));
  const backToList = page.waitForResponse((r) => r.url().includes('/Person/GridViewPersonFullInfoWithDevice'));
  await page.getByRole('button', { name: t.persons.detail.back }).click();
  await backToList;
  await page.locator('tr.grid-view-row', { hasText: LAST_NAME }).first().waitFor();
  check('add page: back returns to the list with the search kept', await page.getByLabel(t.persons.searchPlaceholder).inputValue() === LAST_NAME);
  row = await personRow(page);
  const readTypeCell = () => row.locator('td').evaluateAll((cells, header) => {
    const index = [...document.querySelectorAll('.grid-view-headings th')].findIndex((th) => th.textContent.trim() === header);
    return cells[index]?.textContent.trim();
  }, t.persons.fields.personType);
  let typeCell = await readTypeCell();
  for (let attempt = 0; attempt < 10 && typeCell !== t.persons.personTypes['1']; attempt += 1) {
    await page.waitForTimeout(300);
    typeCell = await readTypeCell();
  }
  check('person type: the grid cell shows the type name', typeCell === t.persons.personTypes['1'], typeCell);

  // ----- Sync with devices -----
  const syncButton = () => row.getByRole('button', { name: fill(t.persons.actions.sync, { name }) });
  const syncDialog = page.getByRole('dialog').filter({ hasText: fill(t.persons.sync.title, { name }) });
  const closeSync = async () => {
    await syncDialog.getByRole('button', { name: t.deviceResults.close }).click();
    await syncDialog.waitFor({ state: 'hidden' });
  };
  // Real backend: automatic sync is off here, so the answer is empty and the dialog says why.
  const synced = page.waitForResponse((r) => r.url().includes('/Communication/SyncPerson/'));
  await syncButton().click();
  const syncResponse = await synced;
  await syncDialog.getByText(t.persons.sync.noResults).waitFor({ timeout: 10000 }).catch(() => {});
  check('sync: SyncPerson called for the row\'s person; an empty answer is explained',
    syncResponse.request().method() === 'POST' && syncResponse.url().toLowerCase().endsWith(`/communication/syncperson/${personId}`)
      && syncResponse.status() === 200 && await syncDialog.getByText(t.persons.sync.noResults).isVisible(), syncResponse.url());
  await shot('persons-sync-empty-fa');
  await closeSync();
  // Stubbed slow answer with one success and one failure.
  const stubRow = (deviceTitle, operationResult) => ({ personId, personNumberOnDevice: Number(personNumber), firstName: 'PW',
    lastName: LAST_NAME, deviceId: crypto.randomUUID(), deviceTitle, operationResult });
  let release;
  await page.route('**/Communication/SyncPerson/**', async (route) => {
    await new Promise((resolve) => { release = resolve; });
    await route.fulfill({ status: 200, contentType: 'application/json',
      body: JSON.stringify([stubRow('PW Device OK', 0), stubRow('PW Device Down', 13500)]) });
  });
  await syncButton().click();
  await syncDialog.getByText(t.persons.sync.running).waitFor();
  check('sync: the dialog opens at once and shows progress', await syncDialog.locator('[aria-busy="true"]').isVisible());
  release();
  await syncDialog.locator('tbody tr').first().waitFor();
  const syncRows = await syncDialog.locator('tbody tr').allInnerTexts();
  check('sync: every row, success included, failures first, with the summary', syncRows.length === 2
    && syncRows[0].includes('PW Device Down') && syncRows[0].includes('شماره دستگاه معتبر نمی باشد') && syncRows[1].includes(t.deviceResults.success)
    && await syncDialog.getByText(fill(t.deviceResults.summary, { total: 2, failed: 1 })).isVisible(), syncRows.join(' | '));
  check('sync: the central results dialog does not open on top', await page.getByRole('dialog').count() === 1);
  await shot('persons-sync-results-fa');
  await closeSync();
  await page.unroute('**/Communication/SyncPerson/**');
  // Error answer.
  await page.route('**/Communication/SyncPerson/**', (route) => route.fulfill({ status: 500, contentType: 'application/json',
    body: JSON.stringify({ errorCodes: [6001] }) }));
  await syncButton().click();
  await syncDialog.getByText(t.persons.errors['not-found']).waitFor({ timeout: 10000 }).catch(() => {});
  check('sync: a backend error is shown translated', await syncDialog.getByText(t.persons.errors['not-found']).isVisible());
  await closeSync();
  await page.unroute('**/Communication/SyncPerson/**');
  // Closing while it runs: the late answer opens nothing.
  await page.route('**/Communication/SyncPerson/**', async (route) => {
    await new Promise((resolve) => { release = resolve; });
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([stubRow('PW Device Down', 13500)]) });
  });
  await syncButton().click();
  await syncDialog.getByText(t.persons.sync.running).waitFor();
  await closeSync();
  release();
  await page.waitForTimeout(800);
  check('sync: closed while running, the late answer opens no dialog', await page.getByRole('dialog').count() === 0);
  await page.unroute('**/Communication/SyncPerson/**');

  // A click on a cell opens nothing.
  await row.locator('td').nth(2).click();
  await page.waitForTimeout(500);
  check('row click: no preview page, the list stays', new URL(page.url()).pathname === '/persons', page.url());

  // Edit goes straight to the form; Back returns to the list with the search kept.
  await row.getByRole('button', { name: t.persons.actions.edit.replace('{{name}}', name) }).click();
  await page.waitForURL(`**/persons/${personId}/edit`, { timeout: 10000 }).catch(() => {});
  await page.locator('#editPersonFirstName').waitFor();
  const typeNames = ['1', '2', '3', '4'].map((value) => t.persons.personTypes[value]);
  check('person type: the edit form lists the real type names',
    same(await page.locator('#editPersonType option').allInnerTexts(), typeNames));
  check('edit: opens the person\'s form', page.url().toLowerCase().endsWith(`/persons/${personId}/edit`)
    && await page.getByRole('heading', { name: t.persons.editTitle }).isVisible() && await page.locator('#editPersonFirstName').isEnabled());
  await page.getByRole('button', { name: t.persons.detail.back }).click();
  await page.waitForURL(/\/persons$/);
  await page.locator('tr.grid-view-row', { hasText: LAST_NAME }).first().waitFor();
  check('back: list keeps the search', await page.getByLabel(t.persons.searchPlaceholder).inputValue() === LAST_NAME);

  // Save from the form also returns to the list.
  row = await personRow(page);
  await row.getByRole('button', { name: t.persons.actions.edit.replace('{{name}}', name) }).click();
  await page.locator('#editPersonFirstName').waitFor();
  // The form does not manage direct locations: saving must keep them (the backend deletes them unless told not to).
  const keptLocationId = sql('SELECT TOP 1 LOWER(CONVERT(varchar(36), Id)) FROM core.Location ORDER BY LocationNumber');
  const linksBefore = Number(sql(`SELECT COUNT(*) FROM core.PersonLocation WHERE PersonId = '${personId}' AND LocationId <> '${keptLocationId}'`));
  sql(`INSERT core.PersonLocation (Id, PersonId, LocationId, InsertedAt) VALUES (NEWID(), '${personId}', '${keptLocationId}', GETDATE())`);
  const updated = page.waitForResponse((r) => r.url().includes('/Person/Update'));
  await page.getByRole('button', { name: t.persons.save, exact: true }).click();
  const updateResponse = await updated;
  check('save: Person/Update succeeds', updateResponse.status() === 200);
  const sentLocations = JSON.parse(updateResponse.request().postData() ?? '{}');
  const keptLinks = sql(`SELECT COUNT(*) FROM core.PersonLocation WHERE PersonId = '${personId}'`);
  sql(`DELETE core.PersonLocation WHERE PersonId = '${personId}' AND LocationId = '${keptLocationId}'`);
  check('save: the person\'s direct locations are kept', sentLocations.updateLocations === false && Number(keptLinks) === linksBefore + 1,
    `updateLocations=${sentLocations.updateLocations}, links after save=${keptLinks}`);
  await page.waitForURL(/\/persons$/, { timeout: 10000 }).catch(() => {});
  check('save: back on the list with the search', new URL(page.url()).pathname === '/persons'
    && await page.getByLabel(t.persons.searchPlaceholder).inputValue() === LAST_NAME);

  // Deactivate, then activate again.
  row = await personRow(page);
  await row.getByRole('button', { name: t.persons.actions.inactivate.replace('{{name}}', name) }).click();
  let dialog = page.getByRole('dialog').filter({ hasText: t.persons.inactivate.reason });
  await dialog.locator('#inactivateReason').fill('PW grid check');
  await dialog.getByLabel(t.persons.activate.sync).uncheck();
  await shot('persons-grid-inactivate-fa');
  const reloaded = page.waitForResponse((r) => r.url().includes('/Person/GridViewPersonFullInfoWithDevice'));
  await dialog.getByRole('button', { name: t.persons.inactivate.submit }).click();
  await dialog.waitFor({ state: 'hidden' });
  await reloaded;
  check('deactivate: saved and the grid reloads', isActive() === '0');
  const toInactive = page.waitForResponse((r) => r.url().includes('/Person/GridViewPersonFullInfoWithDevice'));
  await page.locator('.grid-view-toolbar select.grid-view-select').selectOption('inactive');
  await toInactive;
  // Other test people share the name: find this one by its number. "فعال کردن «…»" is part of "غیرفعال کردن «…»": exact names.
  row = await personRow(page);
  const activateButton = row.getByRole('button', { name: t.persons.actions.activate.replace('{{name}}', name), exact: true });
  check('inactive person: activate button instead of deactivate', await activateButton.count() === 1
    && await row.getByRole('button', { name: t.persons.actions.inactivate.replace('{{name}}', name), exact: true }).count() === 0);
  const keptStartDate = sql(`SELECT CONVERT(varchar(10), StartDate, 126) FROM core.Person WHERE Id = '${personId}'`);
  await activateButton.click();
  dialog = page.getByRole('dialog').filter({ has: page.locator('#activateStartDate') });
  await dialog.locator('#activateStartDate').fill(dates.formatIsoDate(keptStartDate, 'fa'));
  await dialog.getByLabel(t.persons.activate.sync).uncheck();
  await dialog.getByRole('button', { name: t.persons.activate.submit }).click();
  await dialog.waitFor({ state: 'hidden' });
  check('activate: saved', isActive() === '1');

  // ----- Deactivate errors -----
  const toActive = page.waitForResponse((r) => r.url().includes('/Person/GridViewPersonFullInfoWithDevice'));
  await page.locator('.grid-view-toolbar select.grid-view-select').selectOption('active');
  await toActive;
  row = await personRow(page);
  await row.getByRole('button', { name: t.persons.actions.inactivate.replace('{{name}}', name) }).click();
  dialog = page.getByRole('dialog').filter({ hasText: t.persons.inactivate.reason });
  const startDate = sql(`SELECT CONVERT(varchar(10), StartDate, 126) FROM core.Person WHERE Id = '${personId}'`);
  await dialog.locator('#inactivateEndDate').fill(dates.formatIsoDate(dates.dayNumberToIso(dates.isoToDayNumber(startDate) - 1), 'fa'));
  await dialog.locator('#inactivateReason').fill('PW grid check');
  await dialog.getByLabel(t.persons.activate.sync).uncheck();
  await dialog.getByRole('button', { name: t.persons.inactivate.submit }).click();
  await dialog.getByText(t.persons.errors['end-before-start']).waitFor({ timeout: 10000 }).catch(() => {});
  check('deactivate: an end date before the start date → 6008 message', await dialog.getByText(t.persons.errors['end-before-start']).isVisible()
    && isActive() === '1');
  await shot('persons-inactivate-6008-fa');
  await dialog.locator('#inactivateEndDate').fill(dates.formatIsoDate(dates.todayIsoDate(), 'fa'));
  sql(`UPDATE core.Person SET IsActive = 0 WHERE Id = '${personId}'`); // someone else ended the work meanwhile
  await dialog.getByRole('button', { name: t.persons.inactivate.submit }).click();
  await dialog.getByText(t.persons.errors['status-already-changed']).waitFor({ timeout: 10000 }).catch(() => {});
  check('deactivate: status already changed → 6031 message', await dialog.getByText(t.persons.errors['status-already-changed']).isVisible());
  sql(`UPDATE core.Person SET IsActive = 1 WHERE Id = '${personId}'`);
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' }).catch(() => {});

  // ----- Column filters: InsertedAt / UpdatedAt / PersonType, and clearing them all -----
  await openPersons(page);
  const clearAll = page.locator('tr.grid-view-filters > td.grid-view-row-actions').getByRole('button', { name: t.gridView.clearFilters });
  check('clear filters: in the fixed end cell of the filter row, disabled without filters', await clearAll.isVisible() && await clearAll.isDisabled());
  const insertedLabel = t.persons.deviceColumns.InsertedAt;
  const filterName = (column) => fill(t.gridView.filterColumn, { column });
  check('filters: InsertedAt and UpdatedAt have a range filter, PersonType a list',
    await page.getByRole('button', { name: filterName(insertedLabel), exact: true }).isVisible()
      && await page.getByRole('button', { name: filterName(t.persons.deviceColumns.UpdatedAt), exact: true }).isVisible()
      && await page.getByLabel(filterName(t.persons.fields.personType), { exact: true }).isVisible());
  const insertedUtc = sql(`SELECT CONVERT(varchar(19), InsertedAt, 126) FROM core.Person WHERE Id = '${personId}'`);
  const insertedDay = dates.formatApiDate(`${insertedUtc}Z`, 'fa');
  await page.getByRole('button', { name: filterName(insertedLabel), exact: true }).click();
  const popover = page.getByRole('dialog', { name: filterName(insertedLabel), exact: true });
  await popover.getByLabel(fill(t.gridView.rangeStart, { column: insertedLabel }), { exact: true }).fill(insertedDay);
  await popover.getByLabel(fill(t.gridView.rangeEnd, { column: insertedLabel }), { exact: true }).fill(insertedDay);
  let gridRequest = page.waitForRequest((r) => r.url().includes('/Person/GridViewPersonFullInfoWithDevice'));
  await popover.getByRole('button', { name: t.gridView.applyFilter }).click();
  let condition = conditionOf(await gridRequest);
  await page.waitForTimeout(800);
  const insertedCells = await page.locator('tr.grid-view-row').evaluateAll((rows, header) => {
    const index = [...document.querySelectorAll('.grid-view-headings th')].findIndex((th) => th.textContent.trim() === header);
    return rows.map((tableRow) => tableRow.children[index]?.textContent.replace(/[⁦-⁩]/g, '') ?? '');
  }, insertedLabel);
  check('filters: InsertedAt by day sends the day as a range and keeps only that day',
    /InsertedAt=[^¤]+¤12/.test(condition) && /InsertedAt=[^¤]+¤13/.test(condition) && insertedCells.length > 0
      && insertedCells.every((text) => text.startsWith(insertedDay)) && await page.locator('tr.grid-view-row', { hasText: LAST_NAME }).count() > 0,
    `${condition} | ${insertedDay} | ${insertedCells.slice(0, 3).join(', ')}`);
  gridRequest = page.waitForRequest((r) => r.url().includes('/Person/GridViewPersonFullInfoWithDevice'));
  await page.getByLabel(filterName(t.persons.fields.personType), { exact: true }).selectOption('2');
  condition = conditionOf(await gridRequest);
  await page.waitForTimeout(800);
  check('filters: PersonType sends an equal condition (no type-2 people here → empty grid)',
    condition.includes('PersonType=2¤1') && await page.locator('tr.grid-view-row').count() === 0, condition);
  const typeOptions = await page.getByLabel(filterName(t.persons.fields.personType), { exact: true }).locator('option').allInnerTexts();
  check('person type: the filter lists the real type names', same(typeOptions,
    [t.gridView.allValues, ...['1', '2', '3', '4'].map((value) => t.persons.personTypes[value])]), typeOptions.join(' | '));
  const empty = await emptyStateInView(page);
  check('fa: an empty wide grid keeps its "no data" message in view at both scroll ends',
    empty.found && empty.atStart && empty.atEnd && empty.scrolled > 0 && empty.text === t.persons.empty, JSON.stringify(empty));
  await shot('persons-filters-fa');
  check('clear filters: enabled once a filter is set', await clearAll.isEnabled());
  gridRequest = page.waitForRequest((r) => r.url().includes('/Person/GridViewPersonFullInfoWithDevice'));
  await clearAll.click();
  condition = conditionOf(await gridRequest);
  await page.waitForTimeout(500);
  check('clear filters: one click clears every column filter', !condition.includes('InsertedAt') && !condition.includes('PersonType')
    && await page.getByLabel(filterName(t.persons.fields.personType), { exact: true }).inputValue() === ''
    && (await page.getByRole('button', { name: filterName(insertedLabel), exact: true }).innerText()).trim() === t.gridView.allValues
    && await clearAll.isDisabled() && await page.locator('tr.grid-view-row').count() > 0, condition);

  // ----- The central results dialog still opens for other saves with failed device rows -----
  await search(page, t, LAST_NAME);
  row = await personRow(page);
  await row.getByRole('button', { name: t.persons.actions.edit.replace('{{name}}', name) }).click();
  await page.locator('#editPersonFirstName').waitFor();
  await page.route('**/Person/Update', (route) => route.fulfill({ status: 200, contentType: 'application/json',
    body: JSON.stringify([stubRow('PW Device Down', 13500)]) }));
  await page.getByRole('button', { name: t.persons.save, exact: true }).click();
  const central = page.getByRole('dialog').filter({ hasText: t.deviceResults.title });
  await central.waitFor({ timeout: 10000 }).catch(() => {});
  check('central results dialog: still opens with the shared table', await central.isVisible()
    && (await central.locator('tbody tr').first().innerText()).includes('PW Device Down')
    && await central.getByText(fill(t.deviceResults.summary, { total: 1, failed: 1 })).isVisible());
  await shot('persons-central-results-fa');
  await central.getByRole('button', { name: t.deviceResults.close }).click();
  await page.unroute('**/Person/Update');

  // The location people dialog opens a person's form too.
  const locationId = sql('SELECT TOP 1 LOWER(CONVERT(varchar(36), Id)) FROM core.Location ORDER BY Title');
  await page.goto(`${BASE_URL}/locations/${locationId}/edit`, { waitUntil: 'commit' });
  await page.getByRole('button', { name: t.locations.people.editButton }).click();
  const link = page.getByRole('dialog').getByRole('link', { name: t.locations.people.openPerson }).first();
  await link.waitFor({ timeout: 15000 }).catch(() => {});
  const href = await link.getAttribute('href').catch(() => null);
  check('location people: the person link opens the form', /^\/persons\/[^/]+\/edit$/.test(href ?? ''), href ?? 'no link');
  await shot('persons-grid-location-people');
  // A local grid (the dialog with "selected only") clears its column filters with the same button, without a request.
  const peopleDialog = page.getByRole('dialog');
  await peopleDialog.getByLabel(t.locations.people.selectedOnly).check();
  await page.waitForTimeout(500);
  const localRowCount = await peopleDialog.locator('tr.grid-view-row').count();
  const lastNameFilter = peopleDialog.getByLabel(fill(t.gridView.filterColumn, { column: t.persons.fields.lastName }), { exact: true });
  const localClear = peopleDialog.locator('tr.grid-view-filters > td.grid-view-row-actions').getByRole('button', { name: t.gridView.clearFilters });
  let personRequests = 0;
  const countRequests = (r) => { if (r.url().includes('/Person/GridView')) personRequests += 1; };
  page.on('request', countRequests);
  await lastNameFilter.fill('zz-no-such-person');
  await lastNameFilter.press('Enter'); // a text filter is searched on Enter
  await page.waitForTimeout(1000);
  const filteredCount = await peopleDialog.locator('tr.grid-view-row').count();
  const enabledWithFilter = await localClear.isEnabled();
  await localClear.click();
  await page.waitForTimeout(800);
  page.off('request', countRequests);
  const localEmpty = await emptyStateInView(peopleDialog);
  check('local grid in a dialog: the empty message is in view', localEmpty.found && localEmpty.atStart && localEmpty.atEnd, JSON.stringify(localEmpty));
  check('local grid: the clear button empties every column filter in the browser', enabledWithFilter && filteredCount === 0
    && await lastNameFilter.inputValue() === '' && await localClear.isDisabled()
    && await peopleDialog.locator('tr.grid-view-row').count() === localRowCount && personRequests === 0,
    `rows ${localRowCount} → ${filteredCount} → ${await peopleDialog.locator('tr.grid-view-row').count()}, requests ${personRequests}`);
  await shot('persons-grid-location-people-local');
  check('admin fa: no page errors', errors.length === 0, errors.join(' | '));
  await close();
}

// ---------- en dark: the actions column on the right ----------
{
  const { page, shot, close } = await openSession({ locale: 'en-US', colorScheme: 'dark' });
  await openPersons(page);
  const layout = await stickyLayout(page);
  check('en: actions column fixed on the right edge while the columns scroll', !layout.rtl && layout.overflows && layout.scrolled > 0
    && Math.abs(layout.before) < 1.5 && Math.abs(layout.after) < 1.5 && layout.headAligned && layout.opaque, JSON.stringify(layout));
  await shot('persons-grid-sticky-en-dark');
  const enT = locales.en;
  await page.getByLabel(enT.persons.searchPlaceholder).fill(LAST_NAME);
  await page.getByLabel(enT.persons.searchPlaceholder).press('Enter');
  const enRow = await personRow(page);
  const enName = (await enRow.locator('.grid-view-row-actions button').first().getAttribute('aria-label')).replace(/^Edit /, '');
  await enRow.getByRole('button', { name: fill(enT.persons.actions.sync, { name: enName }) }).click();
  const enDialog = page.getByRole('dialog').filter({ hasText: fill(enT.persons.sync.title, { name: enName }) });
  await enDialog.getByText(enT.persons.sync.noResults).waitFor({ timeout: 10000 }).catch(() => {});
  check('en: sync button and dialog in English', await enDialog.getByText(enT.persons.sync.noResults).isVisible());
  await shot('persons-sync-empty-en-dark');
  await enDialog.getByRole('button', { name: enT.deviceResults.close }).click();
  const enTypeCell = await enRow.locator('td').evaluateAll((cells, header) => {
    const index = [...document.querySelectorAll('.grid-view-headings th')].findIndex((th) => th.textContent.trim() === header);
    return cells[index]?.textContent.trim();
  }, enT.persons.fields.personType);
  check('en: person type cell shows the type name', enTypeCell === enT.persons.personTypes['1'], enTypeCell);
  const enEmptyRequest = page.waitForResponse((r) => r.url().includes('/Person/GridViewPersonFullInfoWithDevice'));
  const enLastNameFilter = page.getByLabel(fill(enT.gridView.filterColumn, { column: enT.persons.fields.lastName }), { exact: true });
  await enLastNameFilter.fill('zz-no-such-person');
  await enLastNameFilter.press('Enter');
  await enEmptyRequest;
  await page.waitForTimeout(500);
  const enEmpty = await emptyStateInView(page);
  check('en: an empty wide grid keeps its "no data" message in view at both scroll ends',
    enEmpty.found && enEmpty.atStart && enEmpty.atEnd && enEmpty.scrolled > 0, JSON.stringify(enEmpty));
  await shot('persons-grid-empty-en-dark');
  // A grid that fits: the actions column stays at the end, nothing scrolls (a grid with few columns — the spaces grid has a filter on all
  // eight columns, each at least 6rem wide, and scrolls a little at 1440 px).
  const positions = page.waitForResponse((r) => r.url().includes('/Position/GridViewData'));
  await page.goto(`${BASE_URL}/positions`, { waitUntil: 'commit' });
  await positions;
  await page.locator('tr.grid-view-row').first().waitFor().catch(() => {});
  const fit = await page.evaluate(() => {
    const box = document.querySelector('.grid-view-scroll');
    const cell = box.querySelector('tr.grid-view-row > td.grid-view-row-actions');
    if (!cell) return null;
    const boxRect = box.getBoundingClientRect();
    return { overflows: box.scrollWidth > box.clientWidth + 1, endGap: boxRect.left + box.clientLeft + box.clientWidth - cell.getBoundingClientRect().right };
  });
  check('en: a grid that fits keeps its actions at the end, no scrolling', fit && !fit.overflows && Math.abs(fit.endGap) < 1.5, JSON.stringify(fit));
  await shot('persons-grid-spaces-en-dark');
  await close();
}

// ---------- pw_view_6: view instead of edit, no status buttons, read-only form ----------
if (process.env.GUARDIAN_UI_TEST_PASSWORD) {
  const t = locales.fa;
  const { page, shot, close } = await openSession({ user: 'pw_view_6', password: process.env.GUARDIAN_UI_TEST_PASSWORD });
  await openPersons(page);
  await search(page, t, LAST_NAME);
  const row = page.locator('tr.grid-view-row', { hasText: LAST_NAME }).first();
  const labels = await row.locator('.grid-view-row-actions button').evaluateAll((buttons) => buttons.map((b) => b.getAttribute('aria-label')));
  check('pw_view_6: only the view button', labels.length === 1 && labels[0].startsWith(t.persons.actions.view.split('«')[0]), labels.join(' | '));
  check('pw_view_6: no add button', await page.getByRole('button', { name: t.persons.addButton }).count() === 0);
  await row.locator('.grid-view-row-actions button').first().click();
  await page.locator('#editPersonFirstName').waitFor();
  check('pw_view_6: the form opens read-only, without save', await page.getByRole('heading', { name: t.persons.viewTitle }).isVisible()
    && await page.locator('#editPersonFirstName').isDisabled() && await page.locator('#editPersonBirthday').isDisabled()
    && await page.locator('button[type=submit]').count() === 0);
  await shot('persons-grid-view-only');
  await page.getByRole('button', { name: t.persons.detail.back }).click();
  await page.waitForURL(/\/persons$/);
  check('pw_view_6: back to the list with the search', await page.getByLabel(t.persons.searchPlaceholder).inputValue() === LAST_NAME);
  await close();
} else {
  console.log('SKIP  permission checks (GUARDIAN_UI_TEST_PASSWORD not set)');
}

function same(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}
const failed = results.filter((result) => !result.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
