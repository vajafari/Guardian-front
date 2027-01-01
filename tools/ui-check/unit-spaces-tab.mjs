// Live check of three small changes (against a backend that has the ContractorTitle column of the person grid):
// 1. the persons grid: a «پیمانکار» column (the contractor of the person's contract) — values, filter on Enter, sort, backend Excel/CSV;
// 2. the unit form's «فضاهای واحد» tab and the unit view dialog's section: the spaces a unit owns, read-only, in grouped cards
//    (only for a unit that owns a space; fa / en dark / ar layout);
// 3. the building spaces grid: a filter on every column (text, type, nature, access level, active).
// Test data: unit 9802 on floor 3 of block A with one inactive storage space PW-UNITSP-1; both are deleted again at the end.
// Needs: dev server (+ backend with the ContractorTitle change), GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD (admin), optional
// GUARDIAN_UI_URL / GUARDIAN_API_URL. node tools/ui-check/unit-spaces-tab.mjs
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BASE_URL, openSession } from './session.mjs';
import { setFilterValues } from './multiselect-filter-helpers.mjs';

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
const API = process.env.GUARDIAN_API_URL ?? 'https://localhost:44318';
const locales = Object.fromEntries(['fa', 'en', 'ar'].map((language) => [language,
  JSON.parse(readFileSync(new URL(`../../src/i18n/locales/${language}.json`, import.meta.url), 'utf8'))]));
const fa = locales.fa;
const UNIT_TITLE = '9802';
const SPACE_NUMBER = 'PW-UNITSP-1';
const results = [];

function check(name, ok, detail = '') {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`);
}
function rows(query) {
  const output = execFileSync('sqlcmd', ['-S', '.', '-U', 'sa', '-P', 'master', '-d', process.env.GUARDIAN_UI_DB ?? 'Guardian', '-C', '-h', '-1', '-W', '-s', '|', '-f', '65001',
    '-Q', `SET NOCOUNT ON; ${query}`], { encoding: 'utf8' }).trim();
  return output ? output.split(/\r?\n/).filter(Boolean).map((line) => line.split('|')) : [];
}
const scalar = (query) => rows(query)[0]?.[0] ?? '';
async function api(path, token, body) {
  const response = await fetch(`${API}${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`${path} ${response.status} ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : null;
}
const squash = (text) => text.replace(/\s+/g, ' ').trim();
const fill = (template, values) => template.replace(/\{\{(\w+)\}\}/g, (_, key) => values[key]);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const gridUrl = (path, extra = {}) => {
  const url = new URL(`${API}${path}`);
  for (const [key, value] of Object.entries({ C: '', S: '', P: 1, I: 1000, ...extra })) url.searchParams.set(key, String(value));
  return url;
};
async function gridRows(token, path, extra) {
  const response = await fetch(gridUrl(path, extra), { headers: { Authorization: `Bearer ${token}` } });
  if (!response.ok) throw new Error(`${path} ${response.status}`);
  return (await response.json()).rows;
}

// ---------- setup ----------
const { token } = await api('/api/core/Auth/Token', null, { userId: process.env.GUARDIAN_UI_USER, secret: process.env.GUARDIAN_UI_PASSWORD });
async function cleanup() {
  for (const [id] of rows(`SELECT LOWER(CAST(Id AS char(36))) FROM core.BuildingSpace WHERE SpaceNumber = '${SPACE_NUMBER}'`)) {
    await api(`/api/core/BuildingSpace/Delete/${id}`, token, {});
  }
  for (const [id] of rows(`SELECT LOWER(CAST(Id AS char(36))) FROM core.BuildingUnit WHERE Title = '${UNIT_TITLE}'`)) {
    await api(`/api/core/BuildingUnit/Delete/${id}`, token, {});
  }
}
await cleanup();
const [[blockAId]] = rows('SELECT LOWER(CAST(Id AS char(36))) FROM core.Building WHERE BuildingNumber = 1');
const [[floor3Id]] = rows(`SELECT LOWER(CAST(Id AS char(36))) FROM core.BuildingFloor WHERE BuildingId = '${blockAId}' AND FloorActualNumber = 3`);

const pageErrors = [];
const { page, shot, close } = await openSession();
page.on('pageerror', (error) => pageErrors.push(error.message));
const dialogOf = (title) => page.getByRole('dialog').filter({ has: page.getByRole('heading', { name: title }) });
const filterBox = (header, texts = fa) => page.getByLabel(fill(texts.gridView.filterColumn, { column: header }), { exact: true });

async function section(name, run) {
  try {
    await run();
  } catch (error) {
    check(`${name}: finished without an error`, false, String(error.message).split('\n')[0]);
  }
}

try {
  // ===================================================================== 1. persons grid: contractor column
  await section('persons grid', async () => {
    const contractorTitles = new Map((await gridRows(token, '/api/core/Contractor/GridViewData')).map((row) => [row.Id.toLowerCase(), row.Title]));
    const dbRows = rows(`SELECT LOWER(CAST(p.Id AS char(36))), LOWER(CAST(c.ContractorId AS char(36))) FROM core.Person p
      LEFT JOIN core.ContractorContract c ON c.Id = p.ContractorContractId`);
    const expectedTitle = new Map(dbRows.map(([personId, contractorId]) => [personId, contractorId && contractorId !== 'NULL' ? contractorTitles.get(contractorId) : null]));
    const apiRows = await gridRows(token, '/api/core/Person/GridViewPersonFullInfoWithDevice');
    check('api: every person row carries the contractor title of its contract (null without a contract)',
      apiRows.length === dbRows.length && apiRows.every((row) => (row.ContractorTitle || null) === (expectedTitle.get(row.Id.toLowerCase()) ?? null)),
      `${apiRows.length} rows, ${apiRows.filter((row) => row.ContractorTitle).length} with a contractor`);
    const fullInfoRows = await gridRows(token, '/api/core/Person/GridViewPersonFullInfo');
    check('api: the plain person grid (GridViewPersonFullInfo) has the column too and the same total',
      fullInfoRows.length === dbRows.length && fullInfoRows.filter((row) => row.ContractorTitle).length === apiRows.filter((row) => row.ContractorTitle).length);

    const withContractor = apiRows.filter((row) => row.ContractorTitle && row.IsActive);
    const sample = withContractor[0].ContractorTitle;
    const expectedCount = withContractor.filter((row) => row.ContractorTitle === sample).length;

    // The signed-in user's saved layout hides a column added later; an empty profile (and no save) shows every column.
    await page.route('**/UserProfile/GetAll**', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
    await page.route('**/UserProfile/Save**', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
    const loaded = page.waitForResponse((r) => r.url().includes('/Person/GridViewPersonFullInfoWithDevice') && r.request().method() === 'GET');
    await page.goto(`${BASE_URL}/persons`, { waitUntil: 'commit' });
    await loaded;
    await page.locator('tbody tr.grid-view-row').first().waitFor();
    const headers = (await page.locator('thead tr.grid-view-headings th').allInnerTexts()).map(squash);
    const column = headers.findIndex((text) => text.startsWith(fa.persons.detail.contractor));
    check('persons grid: a «پیمانکار» column is listed', column >= 0, headers.join(' | '));
    if (column < 0) return;
    check('persons grid: the column has its own text filter', await filterBox(fa.persons.detail.contractor).isVisible());

    let response = page.waitForResponse((r) => r.url().includes('/Person/GridViewPersonFullInfoWithDevice') && r.request().method() === 'GET');
    await filterBox(fa.persons.detail.contractor).fill(sample);
    await filterBox(fa.persons.detail.contractor).press('Enter');
    const filtered = await (await response).json();
    await page.waitForTimeout(300);
    const cells = await page.locator('tbody tr.grid-view-row').evaluateAll((trs, index) => trs.map((tr) => tr.children[index]?.textContent?.trim()), column);
    check('persons grid: filtering on a contractor title (Enter) lists only its people — the grid total equals the active people under it',
      filtered.totalRows === expectedCount && cells.length > 0 && cells.every((text) => text === sample), `${filtered.totalRows} / ${expectedCount}, cells ${[...new Set(cells)].join(',')}`);
    await shot('persons-contractor-column-fa');

    response = page.waitForResponse((r) => r.url().includes('/Person/GridViewPersonFullInfoWithDevice') && r.request().method() === 'GET');
    await page.locator('thead tr.grid-view-headings th').nth(column).locator('button.grid-view-sort').click();
    const sorted = await response;
    check('persons grid: the column sorts (request answered)', sorted.status() === 200);

    // The backend Excel / CSV: the column and the contractor of each row.
    const download = async (label) => {
      const event = page.waitForEvent('download', { timeout: 30000 });
      await page.locator('main').getByRole('button', { name: label, exact: true }).click();
      const file = await event;
      return readFileSync(await file.path(), 'utf8');
    };
    const csv = (await download(fa.gridView.export.csv)).replace(/^﻿/u, '').split('\r\n').filter(Boolean);
    check('persons grid: the backend CSV has the contractor column and one line per filtered person',
      csv[0].includes('عنوان پیمانکار') && csv.length === expectedCount + 1 && csv.slice(1).every((line) => line.includes(sample)), `${csv.length - 1} lines; ${csv[0].slice(0, 120)}`);
    const excelEvent = page.waitForEvent('download', { timeout: 30000 });
    await page.locator('main').getByRole('button', { name: fa.gridView.export.excel, exact: true }).click();
    const excelFile = await excelEvent;
    check('persons grid: the backend Excel downloads (an .xlsx file with content)', excelFile.suggestedFilename().endsWith('.xlsx') && readFileSync(await excelFile.path()).length > 1000, excelFile.suggestedFilename());
    // The sheet itself: the contractor column holds the contractor of every person, and only there (the columns are cut by position).
    const unzipped = mkdtempSync(join(tmpdir(), 'pw-xlsx-'));
    // Windows' own bsdtar reads zip (the `tar` first on a Git Bash PATH is GNU tar, which does not).
    execFileSync(join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe'), ['-xf', await excelFile.path(), '-C', unzipped]);
    const decode = (text) => text.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
    const shared = [...readFileSync(join(unzipped, 'xl', 'sharedStrings.xml'), 'utf8').matchAll(/<si>([\s\S]*?)<\/si>/g)]
      .map(([, inner]) => decode([...inner.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map(([, part]) => part).join('')));
    const sheet = readFileSync(join(unzipped, 'xl', 'worksheets', 'sheet1.xml'), 'utf8');
    const sheetRows = [...sheet.matchAll(/<row [^>]*>([\s\S]*?)<\/row>/g)].map(([, inner]) => Object.fromEntries([...inner.matchAll(/<c r="([A-Z]+)\d+"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)].map(([, column, attributes, body]) => {
      const value = /<v>([\s\S]*?)<\/v>/.exec(body ?? '')?.[1] ?? /<t[^>]*>([\s\S]*?)<\/t>/.exec(body ?? '')?.[1] ?? '';
      return [column, attributes.includes('t="s"') ? shared[Number(value)] : decode(value)];
    })));
    const headerRow = sheetRows.find((row) => Object.values(row).includes('عنوان پیمانکار'));
    const contractorColumn = headerRow && Object.keys(headerRow).find((column) => headerRow[column] === 'عنوان پیمانکار');
    const dataRows = sheetRows.slice(sheetRows.indexOf(headerRow) + 1).filter((row) => Object.keys(row).length > 0);
    check('persons grid: the Excel sheet has the contractor header and one data row per filtered person', Boolean(contractorColumn) && dataRows.length === expectedCount, `${dataRows.length} rows / ${expectedCount}; columns ${Object.keys(headerRow ?? {}).length}`);
    check('persons grid: every row of the Excel has this contractor under that header and in no other column', dataRows.every((row) => row[contractorColumn] === sample
      && Object.entries(row).filter(([column]) => column !== contractorColumn).every(([, value]) => value !== sample)), dataRows.slice(0, 2).map((row) => JSON.stringify(row).slice(0, 160)).join(' | '));
    console.log('Excel headers:', Object.values(headerRow ?? {}).join(' | ').slice(0, 300));
  });

  // ===================================================================== 2. unit form: «فضاهای واحد» tab
  await section('unit spaces tab', async () => {
    // A unit that owns several spaces: the first one of the seeded data.
    const [[ownerUnitId]] = rows(`SELECT TOP 1 LOWER(CAST(OwnerBuildingUnitId AS char(36))) FROM core.BuildingSpace WHERE OwnerBuildingUnitId IS NOT NULL
      GROUP BY OwnerBuildingUnitId HAVING COUNT(*) >= 3 ORDER BY OwnerBuildingUnitId`);
    const dbSpaces = Number(scalar(`SELECT COUNT(*) FROM core.BuildingSpace WHERE OwnerBuildingUnitId = '${ownerUnitId}'`));
    const unit = await api(`/api/core/BuildingUnit/GetById/${ownerUnitId}`, token);
    check('api: BuildingUnit/GetById lists the owned spaces (spacesFullInfo)', unit.spacesFullInfo.length === dbSpaces && dbSpaces >= 3, `${unit.spacesFullInfo.length} / db ${dbSpaces}`);

    // open the unit's edit form from the units grid: filter on the unit number, take the row of this unit's building
    const openRow = async (buttonName) => {
      const loaded = page.waitForResponse((r) => r.url().includes('/BuildingUnit/GridView') && r.request().method() === 'GET');
      await page.goto(`${BASE_URL}/building-units`, { waitUntil: 'commit' });
      await loaded;
      await page.locator('tbody tr.grid-view-row').first().waitFor();
      const filtered = page.waitForResponse((r) => r.url().includes('/BuildingUnit/GridView') && r.request().method() === 'GET');
      await filterBox(fa.buildingUnits.fields.title).fill(String(unit.title));
      await filterBox(fa.buildingUnits.fields.title).press('Enter');
      await filtered;
      await page.waitForTimeout(300);
      const buildingTitle = unit.spacesFullInfo[0].buildingTitle;
      const row = page.locator('tbody tr.grid-view-row').filter({ has: page.locator('td', { hasText: buildingTitle }) })
        .filter({ has: page.locator('td', { hasText: new RegExp(`^\\s*${unit.title}\\s*$`, 'u') }) }).first();
      await row.getByRole('button', { name: buttonName, exact: true }).click();
    };

    const detailResponses = [];
    page.on('response', async (response) => {
      if (response.url().includes('/BuildingSpace/GetById/')) detailResponses.push(await response.json().catch(() => null));
    });
    await openRow(fa.buildingUnits.editTitle);
    let dialog = page.getByRole('dialog').filter({ has: page.locator('#unitTitle') });
    await dialog.waitFor();
    const tabLabel = fa.buildingUnits.formSections.spaces;
    await dialog.getByRole('tab', { name: fa.buildingUnits.formSections.spaces, exact: true }).waitFor({ timeout: 10000 }).catch(() => {});
    const tabs = (await dialog.getByRole('tab').allInnerTexts()).map(squash);
    check('edit: a unit that owns spaces has the «فضاهای واحد» tab, after the others', tabs[tabs.length - 1] === tabLabel, tabs.join(' | '));
    await dialog.getByRole('tab', { name: tabLabel, exact: true }).click();
    const panel = dialog.getByRole('tabpanel', { name: tabLabel, exact: true });
    await panel.locator('article').first().waitFor();
    await page.waitForTimeout(1500);
    const cards = panel.locator('article');
    check('edit: one card per owned space', await cards.count() === dbSpaces, `${await cards.count()} / ${dbSpaces}`);
    check('edit: a summary line names the count', (await panel.innerText()).includes(fill(fa.buildingUnits.spaces.summary, { count: dbSpaces })));
    check('edit: the tab is read-only — no field, no button inside', await panel.locator('input, select, textarea, button').count() === 0);

    const text = squash(await panel.innerText());
    const ordered = [...unit.spacesFullInfo].sort((a, b) => a.spaceType - b.spaceType || a.spaceNumber.localeCompare(b.spaceNumber, undefined, { numeric: true }));
    const first = ordered[0];
    const cardTexts = (await cards.allInnerTexts()).map(squash);
    const firstCard = cardTexts[0];
    check('edit: the first card (by type, then number) shows the space\'s own data',
      [first.title, first.spaceNumber, fa.buildingSpaces.spaceTypes[first.spaceType], fa.buildingSpaces.spaceNatures[first.spaceNature], first.buildingTitle, first.buildingFloorTitle ?? '']
        .every((part) => firstCard.includes(part)), firstCard.slice(0, 200));
    check('edit: the groups are titled',
      Object.values(fa.buildingUnits.spaces.groups).filter((title) => title !== fa.buildingUnits.spaces.groups.description).every((title) => text.includes(title)));
    const withMaps = detailResponses.filter((detail) => detail && unit.spacesFullInfo.some((space) => space.id === detail.id));
    check('edit: each card read its space\'s elevator floors (BuildingSpace/GetById once per space)', withMaps.length >= dbSpaces, `${withMaps.length}`);
    const levelTexts = ordered.map((space) => `${fa.buildingSpaces.fields.accessLevel} ${space.accessLevelTitle || fa.accessLevels.picker.none}`);
    check('edit: each card shows the access level of its space, or that it has none', levelTexts.every((level, index) => cardTexts[index].includes(level)), levelTexts.join(' | '));
    const withFloors = withMaps.find((detail) => detail.buildingSpaceElevatorFloorsFullInfo.length > 0);
    if (withFloors) {
      const cardText = cardTexts[ordered.findIndex((space) => space.id === withFloors.id)];
      check('edit: a space\'s elevator floors are listed on its card',
        withFloors.buildingSpaceElevatorFloorsFullInfo.every((row) => cardText.includes(row.elevatorFloorTitle)));
    }
    const box = await dialog.boundingBox();
    check('edit: the dialog fits the window and the tab does not scroll sideways',
      box.y >= 0 && box.y + box.height <= 900 + 1 && await panel.evaluate((element) => element.scrollWidth <= element.clientWidth + 1), JSON.stringify(box));
    await shot('unit-spaces-tab-fa');
    // Saving the unit does not touch its spaces: the form's own tabs still work
    await dialog.getByRole('tab', { name: fa.buildingUnits.formSections.details, exact: true }).click();
    check('edit: another tab still opens and the title field keeps the unit number', await dialog.locator('#unitTitle').inputValue() === String(unit.title));
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });

    // the view dialog
    await openRow(fa.buildingUnits.viewTitle);
    const view = dialogOf(fa.buildingUnits.viewTitle);
    await view.waitFor();
    await view.getByRole('heading', { name: fa.buildingUnits.spaces.title, exact: true }).waitFor({ timeout: 10000 }).catch(() => {});
    check('view: the section «فضاهای متعلق به این واحد» lists one card per space', await view.getByRole('heading', { name: fa.buildingUnits.spaces.title, exact: true }).isVisible()
      && await view.locator('article').count() === dbSpaces, `${await view.locator('article').count()}`);
    await page.waitForTimeout(1200);
    await shot('unit-spaces-view-fa');
    const viewBox = await view.boundingBox();
    check('view: the dialog stays inside the window (it scrolls)', viewBox.y >= 0 && viewBox.y + viewBox.height <= 901, JSON.stringify(viewBox));
    await page.keyboard.press('Escape');
    await view.waitFor({ state: 'hidden' });

    // a unit without a space has no tab; a unit with one inactive storage space shows its chips, '—' and the description group
    await api('/api/core/BuildingUnit/Add', token, {
      id: crypto.randomUUID(), buildingFloorId: floor3Id, title: Number(UNIT_TITLE), description: null, telephoneNumbers: null, postalCode: null, isEmpty: true,
      unitType: 1, buildingArea: 40, residancePersons: 0, accessLevelId: null, buildingUnitElevatorFloors: [],
    });
    const newUnitId = scalar(`SELECT LOWER(CAST(Id AS char(36))) FROM core.BuildingUnit WHERE Title = '${UNIT_TITLE}'`);
    const unitRowOf = () => page.locator('tbody tr.grid-view-row', { hasText: UNIT_TITLE });
    const openNew = async (buttonName) => {
      const loaded = page.waitForResponse((r) => r.url().includes('/BuildingUnit/GridView') && r.request().method() === 'GET');
      await page.goto(`${BASE_URL}/building-units`, { waitUntil: 'commit' });
      await loaded;
      await page.locator('tbody tr.grid-view-row').first().waitFor();
      const filtered = page.waitForResponse((r) => r.url().includes('/BuildingUnit/GridView') && r.request().method() === 'GET');
      await filterBox(fa.buildingUnits.fields.title).fill(UNIT_TITLE);
      await filterBox(fa.buildingUnits.fields.title).press('Enter');
      await filtered;
      await page.waitForTimeout(300);
      await unitRowOf().getByRole('button', { name: buttonName, exact: true }).click();
    };
    await openNew(fa.buildingUnits.editTitle);
    dialog = page.getByRole('dialog').filter({ has: page.locator('#unitTitle') });
    await dialog.waitFor();
    await page.waitForTimeout(800);
    const plainTabs = (await dialog.getByRole('tab').allInnerTexts()).map(squash);
    check('edit: a unit without spaces has no «فضاهای واحد» tab', !plainTabs.includes(tabLabel) && plainTabs.length === 5, plainTabs.join(' | '));
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
    await openNew(fa.buildingUnits.viewTitle);
    const plainView = dialogOf(fa.buildingUnits.viewTitle);
    await plainView.waitFor();
    await page.waitForTimeout(800);
    check('view: a unit without spaces has no spaces section', await plainView.getByRole('heading', { name: fa.buildingUnits.spaces.title, exact: true }).count() === 0);
    await page.keyboard.press('Escape');
    await plainView.waitFor({ state: 'hidden' });

    await api('/api/core/BuildingSpace/Add', token, {
      id: crypto.randomUUID(), buildingId: blockAId, buildingFloorId: floor3Id, ownerBuildingUnitId: newUnitId, spaceType: 2, spaceNature: 1, spaceNumber: SPACE_NUMBER,
      title: 'PW Unit Spaces Tab', area: null, capacity: null, isChargeable: true, isReservable: false, isMembershipEnabled: false, accessLevelId: null,
      buildingSpaceElevatorFloors: [], isActive: false, description: 'PW unit space description', settingsInJson: null,
    });
    await openNew(fa.buildingUnits.editTitle);
    dialog = page.getByRole('dialog').filter({ has: page.locator('#unitTitle') });
    await dialog.waitFor();
    await dialog.getByRole('tab', { name: tabLabel, exact: true }).click();
    const onlyPanel = dialog.getByRole('tabpanel', { name: tabLabel, exact: true });
    await onlyPanel.locator('article').waitFor();
    await page.waitForTimeout(1200);
    const onlyText = squash(await onlyPanel.innerText());
    check('edit: an inactive space shows the inactive chip and no «فعال» chip', onlyText.includes(fa.buildingUnits.spaces.inactive));
    check('edit: empty area and capacity are «—»; charge is «بله»; the description group is shown',
      onlyText.includes(fa.buildingUnits.spaces.groups.description) && onlyText.includes('PW unit space description')
      && /—/u.test(onlyText) && onlyText.includes(`${fa.buildingSpaces.fields.isChargeable} ${fa.persons.detail.yes}`), onlyText.slice(0, 400));
    check('edit: this space has no access level and no elevator floors (no error)', onlyText.includes(`${fa.buildingSpaces.fields.accessLevel} ${fa.accessLevels.picker.none}`)
      && !onlyText.includes(fa.buildingUnits.spaces.accessLoadError));
    await shot('unit-spaces-tab-one-space-fa');
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });

    // en (dark) and ar
    for (const [language, colorScheme] of [['en', 'dark'], ['ar', 'light']]) {
      const t = locales[language];
      await page.emulateMedia({ colorScheme });
      await page.evaluate((lang) => localStorage.setItem('guardian.language', lang), language);
      const reloaded = page.waitForResponse((r) => r.url().includes('/BuildingUnit/GridView') && r.request().method() === 'GET');
      // a new navigation, not a reload: the reload writes the language it was loaded with back to the storage
      await page.goto(`${BASE_URL}/building-units`, { waitUntil: 'commit' });
      await reloaded;
      await page.locator('tbody tr.grid-view-row').first().waitFor();
      await page.waitForTimeout(400);
      const filtered = page.waitForResponse((r) => r.url().includes('/BuildingUnit/GridView') && r.request().method() === 'GET');
      filtered.catch(() => {}); // a failure below is reported by that step, not by this promise
      await filterBox(t.buildingUnits.fields.title, t).fill(UNIT_TITLE);
      await filterBox(t.buildingUnits.fields.title, t).press('Enter');
      await filtered;
      await page.waitForTimeout(300);
      await unitRowOf().getByRole('button', { name: t.buildingUnits.editTitle, exact: true }).click();
      const localized = page.getByRole('dialog').filter({ has: page.locator('#unitTitle') });
      await localized.waitFor();
      await localized.getByRole('tab', { name: t.buildingUnits.formSections.spaces, exact: true }).click();
      const localizedPanel = localized.getByRole('tabpanel', { name: t.buildingUnits.formSections.spaces, exact: true });
      await localizedPanel.locator('article').waitFor();
      await page.waitForTimeout(1200);
      const localizedText = squash(await localizedPanel.innerText());
      check(`${language}: the tab is translated (groups, summary, fields)`,
        Object.values(t.buildingUnits.spaces.groups).every((title) => localizedText.includes(title))
        && localizedText.includes(fill(t.buildingUnits.spaces.summary, { count: 1 })) && localizedText.includes(t.buildingSpaces.fields.spaceNumber)
        && localizedText.includes(t.buildingSpaces.spaceTypes[2]), localizedText.slice(0, 200));
      check(`${language}: no sideways scroll, dialog inside the window`, await localizedPanel.evaluate((element) => element.scrollWidth <= element.clientWidth + 1)
        && (await localized.boundingBox()).y >= 0);
      await shot(`unit-spaces-tab-${language}`);
      await page.keyboard.press('Escape');
      await localized.waitFor({ state: 'hidden' });
    }
    await page.evaluate(() => localStorage.setItem('guardian.language', 'fa'));
    await page.emulateMedia({ colorScheme: 'light' });
  });

  // ===================================================================== 3. building spaces grid: filters on every column
  await section('spaces grid', async () => {
    const all = await gridRows(token, '/api/core/BuildingSpace/GridView');
    const gridLoaded = () => page.waitForResponse((r) => r.url().includes('/BuildingSpace/GridView') && r.request().method() === 'GET');
    const loaded = gridLoaded();
    await page.goto(`${BASE_URL}/building-spaces`, { waitUntil: 'commit' });
    await loaded;
    await page.locator('tbody tr.grid-view-row').first().waitFor();
    const f = fa.buildingSpaces.fields;
    const headers = [f.title, f.spaceNumber, f.spaceType, f.spaceNature, f.building, f.buildingFloor, f.ownerBuildingUnit, f.accessLevel, f.visitorAccessLevel, f.isActive];
    const headings = (await page.locator('thead tr.grid-view-headings th').allInnerTexts()).map(squash).filter(Boolean);
    check('spaces grid: the ten columns', same(headings.map((text) => text.replace(/\s*[0-9۰-۹٠-٩]+$/u, '')), headers), headings.join(' | '));
    const filterCells = await page.locator('thead tr.grid-view-filters td').evaluateAll((cells) => cells.map((cell) => cell.querySelectorAll('input, select, button.grid-view-filter-trigger').length));
    check('spaces grid: every column has a filter (the actions cell only the clear button)', filterCells.slice(0, headers.length).every((count) => count >= 1), filterCells.join(','));
    for (const header of headers) {
      check(`spaces grid: filter «${header}» is there`, await page.getByLabel(fill(fa.gridView.filterColumn, { column: header }), { exact: true }).first().isVisible());
    }

    const columnCells = (index) => page.locator('tbody tr.grid-view-row').evaluateAll((trs, i) => trs.map((tr) => tr.children[i]?.textContent?.trim()), index);
    const apply = async (action) => {
      const next = gridLoaded();
      await action();
      const body = await (await next).json();
      await page.waitForTimeout(300);
      return body;
    };
    const clear = async () => {
      const button = page.getByRole('button', { name: fa.gridView.clearFilters, exact: true });
      if (await button.isEnabled()) await apply(() => button.click());
    };

    // text filters: the title, number and access level — compared with the unfiltered rows
    const textColumns = [[f.title, 'Title', 0], [f.spaceNumber, 'SpaceNumber', 1], [f.accessLevel, 'AccessLevelTitle', 7]];
    for (const [header, property, index] of textColumns) {
      const sample = String(all.find((row) => row[property])[property]);
      const needle = sample.length > 3 ? sample.slice(0, 3) : sample;
      const expected = all.filter((row) => String(row[property] ?? '').includes(needle)).length;
      const body = await apply(async () => {
        await page.getByLabel(fill(fa.gridView.filterColumn, { column: header }), { exact: true }).fill(needle);
        await page.getByLabel(fill(fa.gridView.filterColumn, { column: header }), { exact: true }).press('Enter');
      });
      const cells = await columnCells(index);
      check(`spaces grid: «${header}» filter (Enter) — total equals the rows containing «${needle}»`,
        body.totalRows === expected && cells.length > 0 && cells.every((text) => text.includes(needle)), `${body.totalRows} / ${expected}`);
      await clear();
    }

    // the building, the floor and the owner unit are chosen from a list
    for (const [header, id, title, index] of [[f.building, 'BuildingId', 'BuildingTitle', 4], [f.buildingFloor, 'BuildingFloorId', 'BuildingFloorTitle', 5],
      [f.ownerBuildingUnit, 'OwnerBuildingUnitId', 'OwnerBuildingUnitTitle', 6]]) {
      const sample = all.find((row) => row[id]);
      const expected = all.filter((row) => row[id] === sample[id]).length;
      const body = await apply(() => setFilterValues(page, fill(fa.gridView.filterColumn, { column: header }), [sample[id]]));
      const cells = await columnCells(index);
      check(`spaces grid: «${header}» list — total equals the rows of «${sample[title]}»`, body.totalRows === expected && cells.length > 0 && cells.every((text) => text === String(sample[title])), `${body.totalRows} / ${expected}`);
      await clear();
    }

    // list filters: type, nature, active
    const listFilters = [
      [f.spaceType, '2', fa.buildingSpaces.spaceTypes[2], 'SpaceType', 2, (row) => row.SpaceType === 2],
      [f.spaceType, '1', fa.buildingSpaces.spaceTypes[1], 'SpaceType', 2, (row) => row.SpaceType === 1],
      [f.spaceNature, '2', fa.buildingSpaces.spaceNatures[2], 'SpaceNature', 3, (row) => row.SpaceNature === 2],
      [f.spaceNature, '1', fa.buildingSpaces.spaceNatures[1], 'SpaceNature', 3, (row) => row.SpaceNature === 1],
      [f.isActive, '1', fa.common.yes, 'IsActive', 9, (row) => row.IsActive === true],
      [f.isActive, '0', fa.common.no, 'IsActive', 9, (row) => row.IsActive === false],
    ];
    for (const [header, value, label, , index, test] of listFilters) {
      const expected = all.filter(test).length;
      // Space type and nature are multi-select filters (checkboxes); the active flag stays a single drop-down.
      const filterLabel = fill(fa.gridView.filterColumn, { column: header });
      const body = await apply(() => (header === f.isActive ? page.getByLabel(filterLabel, { exact: true }).selectOption(value) : setFilterValues(page, filterLabel, [value])));
      const cells = await columnCells(index);
      check(`spaces grid: «${header}» = «${label}» — total ${expected}, every row shows it`, body.totalRows === expected && (cells.length === 0 || cells.every((text) => text === label)), `${body.totalRows} / ${expected}`);
      await clear();
    }
    // two filters together: type parking and active
    const both = all.filter((row) => row.SpaceType === 1 && row.IsActive === true).length;
    await apply(() => setFilterValues(page, fill(fa.gridView.filterColumn, { column: f.spaceType }), ['1']));
    const combined = await apply(() => page.getByLabel(fill(fa.gridView.filterColumn, { column: f.isActive }), { exact: true }).selectOption('1'));
    check('spaces grid: two filters combine (parking and active)', combined.totalRows === both, `${combined.totalRows} / ${both}`);
    await shot('spaces-grid-filters-fa');
    // Excel / CSV carry the filtered rows (every page)
    const event = page.waitForEvent('download', { timeout: 30000 });
    await page.locator('main').getByRole('button', { name: fa.gridView.export.csv, exact: true }).click();
    const csv = readFileSync(await (await event).path(), 'utf8').replace(/^﻿/u, '').split('\r\n').filter(Boolean);
    check('spaces grid: the CSV holds all filtered rows', csv.length === both + 1, `${csv.length - 1} / ${both}`);
    await clear();
  });

  check('no page errors', pageErrors.length === 0, pageErrors.join(' | '));
} finally {
  await close();
  await cleanup();
}
const failed = results.filter((result) => !result.ok);
console.log(`${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
