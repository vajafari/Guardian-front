// Live check of the report «دسترسی به درب‌ها»: who passes which door at a moment and where the access comes from (an access
// group, a contract, a temporary access), its filters, a future moment, and who may open the page. Test data: access-world.mjs
// (made and deleted through the API; the first three active people get a test contract, group and temporary access).
// Needs GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD (admin), GUARDIAN_API_URL and GUARDIAN_UI_URL. With GUARDIAN_UI_REPORT_USER /
// GUARDIAN_UI_REPORT_PASSWORD (a user who has only this menu) and GUARDIAN_UI_LEVEL_USER / GUARDIAN_UI_LEVEL_PASSWORD (a user
// without this menu) the permission parts run too.
// node tools/ui-check/door-access-report.mjs
import { BASE_URL, openSession } from './session.mjs';
import { createResults, createWorld, fitsSideways, locales, PRINCIPAL_ROLE, RENT_CONTRACT } from './access-world.mjs';
import { filterOptionTexts, setFilterValues } from './multiselect-filter-helpers.mjs';
import { choosePeople } from './person-picker-helpers.mjs';

const { check, section, finish } = createResults();
const world = await createWorld('Report');
const { api, prefix, isoDay } = world;
const t = locales.fa;
const r = t.doorAccessReport;
const [tenant, employee, guest] = world.people.map((person) => ({ ...person, first: person.firstName, last: person.lastName }));
const TEMP_ACCESS = '/api/core/GuardianControllerTempAccessPerson';
const contractNumber = `PW-${Date.now()}`;
let tempAccessId;

/** The rows of the grid as arrays of cell texts. */
const rowsOf = async (page) => (await page.locator('tr.grid-view-row').evaluateAll((rows) =>
  rows.map((row) => [...row.querySelectorAll('td')].map((cell) => cell.innerText.replace(/\s+/g, ' ').trim()))));
async function openReport(page, texts = t) {
  await page.goto(`${BASE_URL}/door-access-report`, { waitUntil: 'commit' });
  await page.getByRole('button', { name: texts.doorAccessReport.runButton }).waitFor();
}
/** Chooses doors in the doors drop-down by their title. */
async function chooseDoors(page, doors) {
  await page.locator('#doorAccessReportDoors:not([disabled])').click();
  for (const door of doors) await page.locator('label', { hasText: `${world.boardTitle} — ${door.title}` }).locator('input').check();
  await page.keyboard.press('Escape');
}
async function run(page, texts = t) {
  const answered = page.waitForResponse((response) => response.url().includes('/Person/DoorAccessReport'));
  await page.getByRole('button', { name: texts.doorAccessReport.runButton }).click();
  const response = await answered;
  await page.waitForTimeout(300);
  return { status: response.status(), body: response.request().postDataJSON() };
}

try {
  await api('/api/core/Contract/AggregateSave', {
    title: `${prefix} اجاره`, contractNumber, contractType: RENT_CONTRACT, buildingUnitId: (await world.unitOf(101)).id, startDate: isoDay(-10), endDate: isoDay(100),
    contractPersons: [{ personId: tenant.id, personRole: PRINCIPAL_ROLE }],
  });
  await api('/api/core/GuardianControllerAccessGroup/Save/0', {
    accessGroupNumber: await api('/api/core/GuardianControllerAccessGroup/GetFirstUnusedNumber'), title: `${prefix} کارکنان`, isActive: true,
    accessGroupAccessData: [{ accessLevelId: world.wholeSite.id, calendarId: world.calendar.id }], accessGroupPersons: [{ personId: employee.id }],
  });
  await api(`${TEMP_ACCESS}/Save/0`, {
    id: crypto.randomUUID(), personId: guest.id, accessLevelId: world.residents.id, calendarId: null, startDateTime: `${isoDay(3)}T08:00:00`,
    endDateTime: `${isoDay(4)}T18:00:00`, attendanceCount: null, description: `${prefix} مهمان`,
  });
  tempAccessId = (await api(`${TEMP_ACCESS}/GridViewData?C=&S=&P=1&I=100000`)).rows.find((row) => row.PersonId?.toLowerCase() === guest.id.toLowerCase()
    && row.AccessLevelId?.toLowerCase() === world.residents.id.toLowerCase())?.Id;

  const { page, shot, close } = await openSession();
  page.setDefaultTimeout(8000);
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));

  await section('now', async () => {
    await openReport(page);
    check('menu: the report is in the side menu under its new name', await page.locator('#side-menu-navigation').getByText(t.menu.doorAccessReport, { exact: true }).isVisible());
    check('before a run: the hint', await page.getByText(r.runHint).isVisible());
    await chooseDoors(page, [world.lobby, world.yard]);
    const { status, body } = await run(page);
    check('run: the chosen doors are sent, no moment', status === 200 && body.doorIds.length === 2 && !body.atDateTime, JSON.stringify(body));
    const rows = await rowsOf(page);
    await shot('door-access-report');
    const contractRows = rows.filter((cells) => cells.includes(r.sources[2]));
    const groupRows = rows.filter((cells) => cells.includes(r.sources[1]));
    check('contract: the principal of unit 101 passes the lobby with its level', contractRows.length === 1
      && contractRows[0].some((cell) => cell.includes(tenant.last)) && contractRows[0].includes(world.lobby.title) && contractRows[0].includes(world.residents.title)
      && contractRows[0].some((cell) => cell.includes(contractNumber)), JSON.stringify(contractRows));
    check('group: the member passes both doors of the level of the group', groupRows.length === 2 && groupRows.every((cells) =>
      cells.some((cell) => cell.includes(employee.last)) && cells.includes(world.wholeSite.title) && cells.includes(`${prefix} کارکنان`)), JSON.stringify(groupRows));
    const headers = (await page.locator('thead tr.grid-view-headings th').allInnerTexts()).map((text) => text.trim());
    const period = (cells) => [r.columns.validFrom, r.columns.validTo].map((column) => cells[headers.findIndex((text) => text.startsWith(column))]);
    check('group: no period, contract: its days', groupRows.every((cells) => period(cells).every((cell) => cell === '—'))
      && period(contractRows[0]).every((cell) => /^[۰-۹]{4}\/[۰-۹]{2}\/[۰-۹]{2}$/.test(cell)), JSON.stringify([period(groupRows[0]), period(contractRows[0])]));
    check('temporary access of the coming days is not there yet', !rows.some((cells) => cells.includes(r.sources[3])) && rows.length === 3, JSON.stringify(rows));

    const filter = t.gridView.filterColumn.replace('{{column}}', r.columns.source);
    check('grid: the origin is a list filter', JSON.stringify(await filterOptionTexts(page, filter)) === JSON.stringify([r.sources[1], r.sources[2], r.sources[3]]));
    await setFilterValues(page, filter, [2]);
    await page.waitForTimeout(500);
    check('grid: only contracts after the filter', (await rowsOf(page)).length === 1, JSON.stringify(await rowsOf(page)));
    await setFilterValues(page, filter, []);
    await page.waitForTimeout(500);
    await page.locator('thead tr.grid-view-headings').getByText(r.columns.door, { exact: true }).click();
    const sorted = (await rowsOf(page)).map((cells) => cells.find((cell) => cell === world.lobby.title || cell === world.yard.title));
    check('grid: sorts by the door', JSON.stringify(sorted) === JSON.stringify([...sorted].sort((a, b) => a.localeCompare(b, 'fa'))), sorted.join(' | '));
  });

  await section('one person, a coming moment', async () => {
    await openReport(page);
    await choosePeople(page, t, page.locator('#doorAccessReportPeople'), r.fields.people, [guest]);
    await chooseDoors(page, [world.lobby, world.yard]);
    await run(page);
    check('empty: nobody passes now', await page.getByText(r.empty).isVisible());
    // The Persian calendar of the field is not typed here: the moment is set through the API answer of the same page.
    await page.route('**/Person/DoorAccessReport', (route) => route.continue({ postData: JSON.stringify({ ...route.request().postDataJSON(), atDateTime: `${isoDay(3)}T12:00:00Z` }) }));
    const { status } = await run(page);
    const rows = await rowsOf(page);
    await shot('door-access-report-future');
    check('temporary access: the guest passes the lobby on that day, with exact times', status === 200 && rows.length === 1 && rows[0].includes(r.sources[3])
      && rows[0].some((cell) => cell.includes(guest.last)) && rows[0].some((cell) => /[۰-۹]{2}:[۰-۹]{2}|\d{2}:\d{2}/.test(cell)), JSON.stringify(rows));
    await page.unroute('**/Person/DoorAccessReport');
  });

  await section('errors', async () => {
    await page.route('**/BuildingDoor/SearchFullInfo', (route) => route.abort());
    await page.route('**/Person/DoorAccessReport', (route) => route.abort());
    await openReport(page);
    await page.getByText(r.doorsLoadError).waitFor();
    check('doors unreadable: a warning, the field is closed', await page.locator('#doorAccessReportDoors').isDisabled());
    await page.getByRole('button', { name: r.runButton }).click();
    await page.getByText(r.loadError).waitFor();
    check('report unreadable: its message', await page.getByText(r.loadError).isVisible());
    await page.unroute('**/BuildingDoor/SearchFullInfo');
    await page.unroute('**/Person/DoorAccessReport');
  });
  check('no page error', pageErrors.length === 0, pageErrors.join(' | '));
  await close();

  await Promise.all([
    ...[['en', 'en-US', 'dark', 1440], ['ar', 'ar-SA', 'light', 390]].map(([language, locale, colorScheme, width]) =>
      section(`${language} ${width}`, async () => {
        const session = await openSession({ locale, colorScheme });
        session.page.setDefaultTimeout(15000);
        await session.page.evaluate((code) => localStorage.setItem('guardian.language', code), language);
        await session.page.setViewportSize({ width, height: 900 });
        await openReport(session.page, locales[language]);
        await chooseDoors(session.page, [world.lobby]);
        await run(session.page, locales[language]);
        check(`${language} ${width}: rows in the language, nothing wider than the page`, (await rowsOf(session.page)).length === 2
          && await fitsSideways(session.page.locator('html')));
        await session.shot(`door-access-report-${language}-${colorScheme}-${width}`);
        await session.close();
      })),
    ...[['REPORT', true], ['LEVEL', false]].filter(([name]) => process.env[`GUARDIAN_UI_${name}_USER`]).map(([name, allowed]) =>
      section(`user ${name.toLowerCase()}`, async () => {
        const session = await openSession({ user: process.env[`GUARDIAN_UI_${name}_USER`], password: process.env[`GUARDIAN_UI_${name}_PASSWORD`] });
        session.page.setDefaultTimeout(15000);
        await session.page.goto(`${BASE_URL}/door-access-report`, { waitUntil: 'commit' });
        if (allowed) {
          await session.page.getByRole('button', { name: r.runButton }).click();
          await session.page.locator('tr.grid-view-row').first().waitFor();
          check('a user with only this menu runs the report', (await rowsOf(session.page)).length > 0);
        } else {
          await session.page.getByText(t.noAccess.title).waitFor();
          check('a user without this menu has no access, and no menu item', await session.page.locator('#side-menu-navigation').getByText(t.menu.doorAccessReport, { exact: true }).count() === 0);
        }
        await session.close();
      })),
  ]);
} finally {
  if (tempAccessId) await api(`${TEMP_ACCESS}/Delete/${tempAccessId}`, {});
  await world.cleanup();
}
finish();
