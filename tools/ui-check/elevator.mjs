// Live check of the elevator form after the backend removed ValidFloors (Guardian c08fd1d).
// Needs: dev server, backend, GUARDIAN_UI_USER/PASSWORD (admin), GUARDIAN_UI_TEST_PASSWORD (pw_* users from
// setup-permission-users.mjs 2105). Leaves no elevator behind: the test elevator is deleted at the end.
// node tools/ui-check/elevator.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { BASE_URL, openSession } from './session.mjs';
import { chooseOption, waitForOptions } from './searchable-select.mjs';

const fa = JSON.parse(readFileSync(new URL('../../src/i18n/locales/fa.json', import.meta.url), 'utf8'));
const en = JSON.parse(readFileSync(new URL('../../src/i18n/locales/en.json', import.meta.url), 'utf8'));
const EMPTY_ID = '00000000-0000-0000-0000-000000000000';
const TITLE = 'PW Elevator Check';
const TITLE_EDITED = 'PW Elevator Check 2';
const results = [];

function check(name, ok, detail = '') {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`);
}

function sql(query) {
  return execFileSync('sqlcmd', ['-S', '.', '-U', 'sa', '-P', 'master', '-d', 'Guardian', '-C', '-h', '-1', '-W', '-f', '65001',
    '-Q', `SET NOCOUNT ON; ${query}`], { encoding: 'utf8' }).trim();
}

async function openElevators(page) {
  const grid = page.waitForResponse((response) => response.url().includes('/Elevator/GridViewData'));
  await page.goto(`${BASE_URL}/elevators`, { waitUntil: 'commit' });
  await grid;
  await page.waitForTimeout(400);
}

// Building and location titles of an elevator, from the DB, to compare with what the detail page shows.
function placeTitles(title) {
  const [building, location] = sql(`SELECT CONCAT(b.Title, '|', l.Title) FROM core.Elevator e JOIN core.Building b ON b.Id = e.BuildingId JOIN core.Location l ON l.Id = e.LocationId WHERE e.Title = N'${title}'`).split('|');
  return { building, location };
}

async function checkDetailTitles(page, label, title) {
  const { building, location } = placeTitles(title);
  const values = await page.locator('.text-sm').allInnerTexts();
  check(`${label}: detail shows building "${building}" and location "${location}"`, values.includes(building) && values.includes(location),
    values.join(' / '));
}

const rowOf = (page, title) => page.locator('table tbody tr').filter({ has: page.getByText(title, { exact: true }) });

async function captureSave(page, action) {
  const request = page.waitForRequest((r) => r.url().includes('/api/core/Elevator/Save/') && r.method() === 'POST');
  const response = page.waitForResponse((r) => r.url().includes('/api/core/Elevator/Save/'));
  await action();
  const [req, res] = await Promise.all([request, response]);
  return { url: req.url(), body: req.postDataJSON(), status: res.status(), data: await res.json().catch(() => null) };
}

async function addFloor(dialog, title, actual, hardware) {
  await dialog.locator('#elevatorFloorTitle').fill(title);
  await dialog.locator('#elevatorActualFloorNumber').fill(String(actual));
  await dialog.locator('#elevatorHardwareFloorNumber').fill(String(hardware));
  await dialog.getByRole('button', { name: fa.common.add, exact: true }).click();
}

// ---------- admin, fa ----------
{
  const { page, shot, close } = await openSession();
  try {
    sql(`DELETE FROM core.Elevator WHERE Title LIKE N'PW Elevator Check%'`);
    await openElevators(page);
    await shot('elevator-01-list');

    // Add dialog: no ValidFloors field anywhere
    await page.getByRole('button', { name: fa.elevators.addButton }).click();
    const dialog = page.getByRole('dialog');
    await dialog.waitFor();
    await shot('elevator-02-add-details');
    check('add dialog: no valid-floors field on details tab', await dialog.locator('#elevatorValidFloors').count() === 0);

    // Validation: no location
    await dialog.locator('#elevatorTitle').fill(TITLE);
    await waitForOptions(dialog, '#elevatorBuilding', 1);
    await chooseOption(dialog, '#elevatorBuilding', { index: 0 });
    await dialog.getByRole('button', { name: fa.elevators.save, exact: true }).click();
    check('validation: missing location shows message',
      await dialog.getByText(fa.elevators.errors['missing-fields']).isVisible());

    // Choose a location through the searchable select
    await dialog.getByLabel(fa.elevators.fields.location).click();
    await page.getByRole('listbox').getByRole('option').first().click();

    // Validation: no floors
    await dialog.getByRole('button', { name: fa.elevators.save, exact: true }).click();
    check('validation: no floors shows message and opens floors tab',
      await dialog.getByText(fa.elevators.errors['floors-invalid']).isVisible()
      && await dialog.locator('#elevatorFloorCount').isVisible());
    check('floors tab: no valid-floors field', await dialog.locator('#elevatorValidFloors').count() === 0);
    check('floors tab: no "valid floors" label', await dialog.getByText('طبقات مجاز').count() === 0);

    await dialog.locator('#elevatorFloorCount').fill('3');
    await addFloor(dialog, 'PW F1', 1, 1);
    await addFloor(dialog, 'PW F2', 2, 2);
    await shot('elevator-03-add-floors');

    const add = await captureSave(page, () => dialog.getByRole('button', { name: fa.elevators.save, exact: true }).click());
    check('add: request goes to Save/0', add.url.endsWith('/Save/0'), add.url);
    check('add: payload has no validFloors', !('validFloors' in add.body), JSON.stringify(Object.keys(add.body)));
    check('add: payload fields', add.body.title === TITLE && add.body.floorCount === 3 && add.body.elevatorFloors.length === 2
      && add.body.elevatorFloors.every((floor) => floor.id === EMPTY_ID));
    check('add: backend answers 200', add.status === 200, `${add.status} ${JSON.stringify(add.data)?.slice(0, 200)}`);
    await dialog.waitFor({ state: 'hidden' });
    await page.waitForTimeout(800);
    check('add: new row in grid', await rowOf(page, TITLE).count() === 1);
    const saved = sql(`SELECT CONCAT(e.FloorCount, '|', COUNT(f.Id)) FROM core.Elevator e LEFT JOIN core.ElevatorFloor f ON f.ElevatorId = e.Id WHERE e.Title = N'${TITLE}' GROUP BY e.FloorCount`);
    check('add: DB has the elevator with 3 floors count and 2 floor rows', saved === '3|2', saved);

    // Detail page: no valid-floors line
    await rowOf(page, TITLE).locator('td').nth(1).click();
    await page.waitForURL('**/elevators/*');
    await page.waitForTimeout(1200);
    await shot('elevator-04-detail');
    check('detail: title shown', await page.getByRole('heading', { name: TITLE }).isVisible());
    check('detail: no "valid floors" line', await page.getByText('طبقات مجاز').count() === 0);
    await checkDetailTitles(page, 'detail', TITLE);
    check('detail: floors table lists the 2 floors', await page.getByRole('cell', { name: 'PW F2', exact: true }).isVisible());

    // Edit: rename, add a floor, remove one
    await openElevators(page);
    await rowOf(page, TITLE).getByRole('button').first().click();
    await dialog.waitFor();
    await page.waitForTimeout(800);
    check('edit: form loads the saved title', await dialog.locator('#elevatorTitle').inputValue() === TITLE);
    await dialog.locator('#elevatorTitle').fill(TITLE_EDITED);
    await dialog.getByRole('tab', { name: fa.elevators.floors.title }).click();
    check('edit: floors loaded', await dialog.getByRole('cell', { name: 'PW F2', exact: true }).isVisible());
    await addFloor(dialog, 'PW F3', 3, 3);
    await dialog.getByRole('button', { name: `${fa.common.delete} PW F1` }).click();
    const edit = await captureSave(page, () => dialog.getByRole('button', { name: fa.elevators.save, exact: true }).click());
    check('edit: request goes to Save/1', edit.url.endsWith('/Save/1'), edit.url);
    check('edit: payload has no validFloors', !('validFloors' in edit.body));
    const floors = edit.body.elevatorFloors;
    check('edit: kept floor keeps its id, new floor has empty id',
      floors.length === 2 && floors.find((f) => f.title === 'PW F2')?.id !== EMPTY_ID && floors.find((f) => f.title === 'PW F3')?.id === EMPTY_ID);
    check('edit: backend answers 200', edit.status === 200, `${edit.status} ${JSON.stringify(edit.data)?.slice(0, 200)}`);
    await dialog.waitFor({ state: 'hidden' });
    await page.waitForTimeout(800);
    const edited = sql(`SELECT STRING_AGG(f.Title, ',') WITHIN GROUP (ORDER BY f.ActualFloorNumber) FROM core.Elevator e JOIN core.ElevatorFloor f ON f.ElevatorId = e.Id WHERE e.Title = N'${TITLE_EDITED}'`);
    check('edit: DB has renamed elevator with floors PW F2, PW F3', edited === 'PW F2,PW F3', edited);

    // Backend validation: duplicate floor number
    await rowOf(page, TITLE_EDITED).getByRole('button').first().click();
    await dialog.waitFor();
    await page.waitForTimeout(800);
    await dialog.getByRole('tab', { name: fa.elevators.floors.title }).click();
    await addFloor(dialog, 'PW Dup', 2, 9);
    const dup = await captureSave(page, () => dialog.getByRole('button', { name: fa.elevators.save, exact: true }).click());
    await page.waitForTimeout(300);
    check('duplicate floor number: backend rejects', dup.status !== 200, `${dup.status} ${JSON.stringify(dup.data?.errorCodes)}`);
    check('duplicate floor number: message shown',
      await dialog.getByText(fa.elevators.errors['floor-number-must-be-unique']).isVisible());
    await shot('elevator-05-duplicate-floor');

    // Client validation: more floors than the floor count
    await dialog.getByRole('button', { name: `${fa.common.delete} PW Dup` }).click();
    await dialog.locator('#elevatorFloorCount').fill('1');
    await dialog.getByRole('button', { name: fa.elevators.save, exact: true }).click();
    check('floors over floor count: message shown', await dialog.getByText(fa.elevators.errors['floors-invalid']).isVisible());
    await dialog.getByRole('button', { name: fa.common.cancel, exact: true }).click();
  } finally {
    await close();
  }
}

// ---------- admin, en, dark ----------
{
  const { page, shot, close } = await openSession({ locale: 'en-US', colorScheme: 'dark' });
  try {
    await page.evaluate(() => {
      localStorage.setItem('guardian.language', 'en');
      localStorage.setItem('guardian.theme', 'dark');
    });
    await openElevators(page);
    await page.getByRole('button', { name: en.elevators.addButton }).click();
    const dialog = page.getByRole('dialog');
    await dialog.waitFor();
    await shot('elevator-06-add-en-dark');
    await dialog.getByRole('tab', { name: en.elevators.floors.title }).click();
    await shot('elevator-07-floors-en-dark');
    check('en: no "Valid floors" label', await dialog.getByText('Valid floors').count() === 0);
    check('en: html dir is ltr', await page.evaluate(() => document.documentElement.dir) === 'ltr');
  } finally {
    await close();
  }
}

// ---------- permissions ----------
const testPassword = process.env.GUARDIAN_UI_TEST_PASSWORD;
for (const [user, expect] of [['pw_view_2105', 'view'], ['pw_edit_2105', 'edit'], ['pw_none', 'none']]) {
  const { page, shot, close } = await openSession({ user, password: testPassword });
  try {
    await page.waitForTimeout(800);
    const inMenu = await page.locator('#dashboard-side-menu').getByText(fa.menu.elevators, { exact: true }).count() > 0;
    if (expect === 'none') {
      await page.goto(`${BASE_URL}/elevators`, { waitUntil: 'commit' });
      const noAccess = await page.getByText(fa.noAccess.title).waitFor({ timeout: 10000 }).then(() => true, () => false);
      await shot(`elevator-08-${user}`);
      check(`${user}: elevators not in side menu`, !inMenu);
      check(`${user}: page shows no-access card`, noAccess);
      continue;
    }
    await openElevators(page);
    await shot(`elevator-08-${user}`);
    // Count the test elevator's own row, not just any <tr>: an empty grid renders one empty-state row.
    const testRow = rowOf(page, TITLE_EDITED);
    const canAdd = await page.getByRole('button', { name: fa.elevators.addButton }).count() > 0;
    check(`${user}: sees the test elevator`, await testRow.count() === 1);
    if (expect === 'view') {
      check(`${user}: no add button`, !canAdd);
      check(`${user}: no row edit/delete buttons`, await testRow.getByRole('button').count() === 0);
      await testRow.locator('td').nth(1).click();
      await page.waitForURL('**/elevators/*');
      await page.waitForTimeout(1200);
      await shot(`elevator-09-${user}-detail`);
      check(`${user}: detail page opens`, await page.getByRole('heading', { name: TITLE_EDITED }).isVisible());
      await checkDetailTitles(page, user, TITLE_EDITED);
      check(`${user}: no edit button on detail page`, await page.getByRole('button', { name: fa.elevators.editTitle }).count() === 0);
    } else {
      check(`${user}: add button shown`, canAdd);
      check(`${user}: row edit/delete buttons shown`, await rowOf(page, TITLE_EDITED).getByRole('button').count() === 2);
    }
  } finally {
    await close();
  }
}

// ---------- cleanup through the UI: delete ----------
{
  const { page, close } = await openSession();
  try {
    await openElevators(page);
    await rowOf(page, TITLE_EDITED).getByRole('button').nth(1).click();
    const confirm = page.getByRole('dialog');
    check('delete: confirm text', await confirm.getByText(fa.elevators.deleteConfirm.replace('{{title}}', TITLE_EDITED)).isVisible());
    const response = page.waitForResponse((r) => r.url().includes('/api/core/Elevator/Delete/'));
    await confirm.getByRole('button', { name: fa.common.delete, exact: true }).click();
    check('delete: backend answers 200', (await response).status() === 200);
    await page.waitForTimeout(1000);
    check('delete: row gone from grid', await rowOf(page, TITLE_EDITED).count() === 0);
    check('delete: row gone from DB', sql(`SELECT COUNT(*) FROM core.Elevator WHERE Title LIKE N'PW Elevator Check%'`) === '0');
  } finally {
    await close();
  }
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exitCode = failed.length ? 1 : 0;
