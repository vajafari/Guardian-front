// Live check of the parkings (/parkings, pages/ParkingsPage) and the park place groups (/park-place-groups, pages/ParkPlaceGroupsPage):
// a parking belongs to a building and a building may have several of them, so a list that offers parkings names their buildings too,
// and what the server refuses to delete (a parking with a group or a door, a group with recorded traffic) is named in the delete dialog.
// Test data: access-world.mjs (made and deleted through the API).
// Needs GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD (admin), GUARDIAN_UI_VIEW_USER / _PASSWORD (view-only on the menus 4001 and 4002),
// GUARDIAN_UI_PARKING_USER / _PASSWORD (write on the menus 4001 and 4002 only), GUARDIAN_API_URL and GUARDIAN_UI_URL.
// node tools/ui-check/parking.mjs
import { readFileSync } from 'node:fs';
import { BASE_URL, openSession } from './session.mjs';
import { createResults, createWorld, fill, filterGrid, fitsSideways, gridRow, locales, sameIds } from './access-world.mjs';
import { chooseOption, isValid, openSelect, optionTexts, selectedLabel, selectedValue, waitForOptions } from './searchable-select.mjs';

const { check, section, finish } = createResults();
const world = await createWorld('Parking');
const { api, prefix, buildingId, buildingTitle } = world;
const PARKING_GRID = '/api/core/Parking/GridViewData';
const GROUP_GRID = '/api/core/ParkPlaceGroup/GridViewData';
const t = locales.fa;
const p = t.parkings;
const g = t.parkPlaceGroups;
const north = `${prefix} پارکینگ شمالی`;
const south = `${prefix} پارکینگ جنوبی`;
const groupTitle = `${prefix} گروه مدیران`;
const carTitle = `${prefix} خودرو`;
const random = (min, max) => min + Math.floor(Math.random() * (max - min + 1));

async function addBuilding(title) {
  const name = `${prefix} ${title}`;
  await api('/api/core/Building/Add', { buildingNumber: random(7000, 8900), title: name });
  return (await api('/api/core/Building/Search', { filter: {} })).find((building) => building.title === name);
}
const parkingsOf = async (title) => (await api('/api/core/Parking/GetAll')).filter((parking) => parking.title === title);
const groupOf = async (title) => (await api('/api/core/ParkPlaceGroup/GetAll')).find((group) => group.title === title);
const carOf = async () => (await api('/api/core/Car/GridViewData?C=&S=&P=1&I=100000')).rows.find((row) => row.Title === carTitle);

async function openPage(page, path, grid) {
  const loaded = page.waitForResponse((response) => response.url().includes(grid));
  await page.goto(`${BASE_URL}${path}`, { waitUntil: 'commit' });
  await loaded;
}
const headings = async (page) => (await page.locator('thead tr.grid-view-headings th').allInnerTexts()).map((text) => text.trim()).filter(Boolean);
/** The texts of one column, from top to bottom. */
async function column(page, header) {
  const index = (await page.locator('thead tr.grid-view-headings th').allInnerTexts()).findIndex((text) => text.trim().startsWith(header));
  return (await page.locator(`tr.grid-view-row td:nth-child(${index + 1})`).allInnerTexts()).map((text) => text.trim());
}
const parkingForm = (page) => page.getByRole('dialog').filter({ has: page.locator('#parkingTitle') });
const groupForm = (page) => page.getByRole('dialog').filter({ has: page.locator('#parkPlaceGroupTitle') });
async function openAdd(page, texts, form, select) {
  await page.getByRole('button', { name: texts.addButton }).click();
  await waitForOptions(form(page), select, 1);
  return form(page);
}
async function openEdit(page, title, form, select) {
  await gridRow(page, title).getByRole('button').first().click();
  await waitForOptions(form(page), select, 1);
  return form(page);
}
const submit = (dialog) => dialog.locator('button[type=submit]').click();
/** Saves; the form closes when the answer is good. */
async function save(page, dialog, controller) {
  const answered = page.waitForResponse((response) => new RegExp(`/api/core/${controller}/(Add|Update)$`).test(response.url()));
  await submit(dialog);
  const response = await answered;
  if (response.status() === 200) await dialog.waitFor({ state: 'detached' });
  return { status: response.status(), url: response.url(), body: response.request().postDataJSON() };
}
/** Asks for the delete of a row and answers with the dialog, its text before the answer and the status. */
async function remove(page, row, message, controller) {
  await row.getByRole('button').last().click();
  const confirm = page.getByRole('dialog').last();
  await confirm.getByText(message).waitFor();
  const question = await confirm.innerText();
  const answered = page.waitForResponse((response) => response.url().includes(`/api/core/${controller}/Delete/`));
  await confirm.getByRole('button', { name: t.common.delete, exact: true }).click();
  return { confirm, question, status: (await answered).status() };
}
const cancel = async (confirm) => {
  await confirm.getByRole('button', { name: t.common.cancel, exact: true }).click();
  await confirm.waitFor({ state: 'detached' });
};

try {
  const other = await addBuilding('برج دوم');
  const { page, shot, close } = await openSession();
  page.setDefaultTimeout(8000);
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));

  await section('a parking belongs to a building', async () => {
    await openPage(page, '/parkings', PARKING_GRID);
    const columns = await headings(page);
    check('list: title and building, no location', columns[0].startsWith(p.fields.title) && columns[1].startsWith(p.fields.building) && !columns.some((text) => text.includes('منطقه')), columns.join(' | '));
    const dialog = await openAdd(page, p, parkingForm, '#parkingBuilding');
    const text = await dialog.innerText();
    check('add: a title and a building, nothing else', await dialog.locator('.form-item').count() === 2 && text.includes(p.fields.building) && !text.includes('منطقه'), text);
    await submit(dialog);
    check('add: the title is required', await dialog.locator('#parkingTitle').evaluate((input) => !input.validity.valid));
    await dialog.locator('#parkingTitle').fill(north);
    await submit(dialog);
    check('add: the building is required', await dialog.isVisible() && !await isValid(dialog, '#parkingBuilding') && (await parkingsOf(north)).length === 0);
    await chooseOption(dialog, '#parkingBuilding', { label: buildingTitle });
    await shot('parking-form');
    const { status, url, body } = await save(page, dialog, 'Parking');
    check('add: sent with its building only', status === 200 && url.endsWith('/Parking/Add') && Object.keys(body).sort().join() === 'buildingId,id,title' && sameIds([body.buildingId], [buildingId]), JSON.stringify(body));
    const [saved] = await parkingsOf(north);
    check('add: stored', saved?.buildingTitle === buildingTitle && sameIds([saved.buildingId], [buildingId]), JSON.stringify(saved));
    await filterGrid(page, t, p.fields.title, north, PARKING_GRID);
    check('list: the new parking with its building', JSON.stringify([await column(page, p.fields.title), await column(page, p.fields.building)]) === JSON.stringify([[north], [buildingTitle]]));
  });

  await section('several parkings', async () => {
    await world.addParking('پارکینگ جنوبی'); // a second one in the same building
    const dialog = await openAdd(page, p, parkingForm, '#parkingBuilding');
    await dialog.locator('#parkingTitle').fill(north);
    await chooseOption(dialog, '#parkingBuilding', { value: other.id });
    const { status } = await save(page, dialog, 'Parking');
    check('the same title in another building', status === 200 && sameIds((await parkingsOf(north)).map((parking) => parking.buildingId), [buildingId, other.id]));
    await filterGrid(page, t, p.fields.title, prefix, PARKING_GRID);
    check('the building has two of them', (await column(page, p.fields.building)).sort().join('|') === [buildingTitle, buildingTitle, other.title].sort().join('|'), (await column(page, p.fields.building)).join(' | '));
    const sorted = async () => {
      const loaded = page.waitForResponse((response) => response.url().includes(PARKING_GRID));
      await page.locator('thead tr.grid-view-headings th').filter({ hasText: p.fields.building }).locator('button.grid-view-sort').click();
      await loaded;
      await page.waitForTimeout(200);
      return column(page, p.fields.building);
    };
    const first = await sorted();
    const second = await sorted();
    check('sorted by the building in both directions', first.length === 3 && first.join() === [...second].reverse().join() && first[0] !== first[2], `${first.join(' | ')} / ${second.join(' | ')}`);
    await shot('parkings-list');
    await filterGrid(page, t, p.fields.building, other.title, PARKING_GRID);
    check('filtered by the building', (await column(page, p.fields.building)).join() === other.title && (await column(page, p.fields.title)).join() === north);
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'CSV' }).click()]);
    const [heading, ...rows] = readFileSync(await download.path(), 'utf8').replace(/^\uFEFF/u, '').trim().split(/\r?\n/);
    check('the CSV has the same columns and rows', heading.includes(p.fields.title) && heading.includes(p.fields.building) && rows.length === 1 && rows[0].includes(north) && rows[0].includes(other.title), `${heading} / ${rows.join(' / ')}`);
    await filterGrid(page, t, p.fields.building, '', PARKING_GRID);
  });

  await section('edit', async () => {
    const [before] = await parkingsOf(south);
    const dialog = await openEdit(page, south, parkingForm, '#parkingBuilding');
    check('edit: its name in the heading, its building chosen', (await dialog.locator('h4').innerText()).trim() === `${p.editTitle} - ${south}` && await selectedLabel(dialog, '#parkingBuilding') === buildingTitle);
    await dialog.locator('#parkingTitle').fill(`${south} دو`);
    await chooseOption(dialog, '#parkingBuilding', { value: other.id });
    const { status, url, body } = await save(page, dialog, 'Parking');
    const [after] = await parkingsOf(`${south} دو`);
    check('edit: the title and the building of the same parking', status === 200 && url.endsWith('/Parking/Update') && sameIds([body.id, after.id], [before.id, before.id]) && sameIds([after.buildingId], [other.id]), JSON.stringify(after));
    await gridRow(page, `${south} دو`).waitFor();
    check('edit: the list shows it', (await gridRow(page, `${south} دو`).innerText()).includes(other.title));
    await api('/api/core/Parking/Update', { id: before.id, title: south, buildingId });
  });

  await section('a park place group chooses a parking of a building', async () => {
    const parkings = await parkingsOf(north);
    const here = parkings.find((parking) => sameIds([parking.buildingId], [buildingId]));
    const there = parkings.find((parking) => sameIds([parking.buildingId], [other.id]));
    await openPage(page, '/park-place-groups', GROUP_GRID);
    const dialog = await openAdd(page, g, groupForm, '#parkPlaceGroupParking');
    const list = await openSelect(dialog, '#parkPlaceGroupParking');
    const optionOf = async ({ id }) => (await list.locator(`[role=option][data-value="${id}"]`).innerText()).split('\n').map((line) => line.trim()).filter(Boolean).join('|');
    check('two parkings with one title are told apart by their buildings', await optionOf(here) === `${north}|${buildingTitle}` && await optionOf(there) === `${north}|${other.title}`, `${await optionOf(here)} / ${await optionOf(there)}`);
    await shot('park-place-group-parkings');
    await page.keyboard.press('Escape');
    await chooseOption(dialog, '#parkPlaceGroupParking', { value: here.id });
    await dialog.locator('#parkPlaceGroupTitle').fill(groupTitle);
    await dialog.locator('#parkPlaceGroupCarCount').fill('3');
    const { status, body } = await save(page, dialog, 'ParkPlaceGroup');
    const saved = await groupOf(groupTitle);
    check('saved with that parking', status === 200 && sameIds([body.parkingId, saved.parkingId], [here.id, here.id]) && saved.simultaneousCarCount === 3, JSON.stringify(saved));
    await filterGrid(page, t, g.fields.title, groupTitle, GROUP_GRID);
    check('list: the group with its parking', (await column(page, g.fields.parking)).join() === north);
    const again = await openEdit(page, groupTitle, groupForm, '#parkPlaceGroupParking');
    check('edit: its parking is chosen', sameIds([await selectedValue(again, '#parkPlaceGroupParking')], [here.id]) && (await again.locator('h4').innerText()).trim() === `${g.editTitle} - ${groupTitle}`);
    await page.keyboard.press('Escape');
    await again.waitFor({ state: 'detached' });
  });

  await section('what is refused', async () => {
    const group = await groupOf(groupTitle);
    const plate = `${random(11, 99)}ب${random(111, 999)}${random(11, 99)}`;
    await api(`/api/core/Car/AddPersonCar/${world.people[0].id}`, {
      title: carTitle, carType: 1, plateString: plate, plateType: 0, tagNumber: null, verificationStyle: 1, isActive: true, carParkPlaceGroups: [{ parkPlaceGroupId: group.id }],
    });
    await api('/api/core/Attendance/SaveParkingEntranceAttendanceManual', {
      attendanceDateTime: `${world.isoDay(0)}T00:01:00`, plateString: plate, plateType: 0, carId: (await carOf()).Id, parkPlaceGroupId: group.id, parkingId: group.parkingId,
    });
    let refused;
    try {
      refused = await remove(page, gridRow(page, groupTitle), fill(g.deleteConfirm, { title: groupTitle }), 'ParkPlaceGroup');
      await refused.confirm.getByText(g.errors['in-use']).waitFor();
      check('a group with recorded traffic is not deleted and the dialog says why', refused.status === 500 && Boolean(await groupOf(groupTitle)));
      await shot('park-place-group-delete-refused');
      await cancel(refused.confirm);
    } finally {
      const inside = (await api('/api/core/Attendance/GridViewCarsInParking?C=&S=&P=1&I=100000')).rows.find((row) => row.PlateString === plate);
      await api(`/api/core/Attendance/DeleteParkingAttendance/${inside.AttendanceId}`, {});
    }

    await openPage(page, '/parkings', PARKING_GRID);
    await filterGrid(page, t, p.fields.title, prefix, PARKING_GRID);
    const rowOf = (title, building) => gridRow(page, title).filter({ hasText: building });
    refused = await remove(page, rowOf(north, buildingTitle), fill(p.deleteConfirm, { title: north }), 'Parking');
    await refused.confirm.getByText(p.errors['has-park-place-group']).waitFor();
    check('a parking with a group', refused.status === 500);
    await cancel(refused.confirm);
    const [parking] = await parkingsOf(south);
    const door = await world.addDoor(3, 'درب پارکینگ', { doorUsage: 3, parkingId: parking.id });
    refused = await remove(page, gridRow(page, south), fill(p.deleteConfirm, { title: south }), 'Parking');
    await refused.confirm.getByText(p.errors['in-use']).waitFor();
    check('a parking with a door; the reason of the row before was gone', refused.status === 500 && !refused.question.includes(p.errors['has-park-place-group']), refused.question);
    await shot('parking-delete-refused');
    await cancel(refused.confirm);
    await api(`/api/core/BuildingDoor/Delete/${door.id}`, {});

    const gone = await addBuilding('برج رفتنی');
    const dialog = await openAdd(page, p, parkingForm, '#parkingBuilding');
    await dialog.locator('#parkingTitle').fill(`${prefix} بی ساختمان`);
    await chooseOption(dialog, '#parkingBuilding', { value: gone.id });
    await api(`/api/core/Building/Delete/${gone.id}`, {});
    const answer = await save(page, dialog, 'Parking');
    await dialog.getByText(p.errors['building-not-found']).waitFor();
    check('a building that is gone', answer.status === 500 && (await parkingsOf(`${prefix} بی ساختمان`)).length === 0);
    await chooseOption(dialog, '#parkingBuilding', { value: buildingId });
    await page.route('**/api/core/Parking/Add', (route) => route.abort());
    await submit(dialog);
    await dialog.getByText(p.errors['network-error']).waitFor();
    check('no connection: the message, the form stays open', await dialog.locator('#parkingTitle').inputValue() === `${prefix} بی ساختمان`);
    await page.unroute('**/api/core/Parking/Add');
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'detached' });
  });

  await section('delete', async () => {
    await openPage(page, '/parkings', PARKING_GRID);
    await filterGrid(page, t, p.fields.title, south, PARKING_GRID);
    let done = await remove(page, gridRow(page, south), fill(p.deleteConfirm, { title: south }), 'Parking');
    await done.confirm.waitFor({ state: 'detached' });
    await gridRow(page, south).waitFor({ state: 'detached' });
    check('a parking without its door is deleted', done.status === 200 && (await parkingsOf(south)).length === 0);
    await openPage(page, '/park-place-groups', GROUP_GRID);
    await filterGrid(page, t, g.fields.title, groupTitle, GROUP_GRID);
    done = await remove(page, gridRow(page, groupTitle), fill(g.deleteConfirm, { title: groupTitle }), 'ParkPlaceGroup');
    await done.confirm.waitFor({ state: 'detached' });
    const car = await api(`/api/core/Car/GetById/${(await carOf()).Id}`);
    check('a group is deleted and its car only loses it', done.status === 200 && !await groupOf(groupTitle) && car.title === carTitle && !JSON.stringify(car).includes(groupTitle), JSON.stringify(car));
  });
  check('no page error', pageErrors.length === 0, pageErrors.join(' | '));
  await close();

  await api('/api/core/ParkPlaceGroup/Add', { title: groupTitle, parkingId: (await parkingsOf(north))[0].id, simultaneousCarCount: 2, priority: 1 });

  await section('view-only user', async () => {
    const session = await openSession({ user: process.env.GUARDIAN_UI_VIEW_USER, password: process.env.GUARDIAN_UI_VIEW_PASSWORD });
    session.page.setDefaultTimeout(8000);
    for (const [path, grid, texts, title] of [['/parkings', PARKING_GRID, p, north], ['/park-place-groups', GROUP_GRID, g, groupTitle]]) {
      await openPage(session.page, path, grid);
      await filterGrid(session.page, t, texts.fields.title, title, grid);
      const rows = session.page.locator('tr.grid-view-row');
      check(`view-only: ${path} without a write button`, await rows.count() > 0 && await rows.getByRole('button').count() === 0 && await session.page.getByRole('button', { name: texts.addButton }).count() === 0);
      await session.shot(`parking-view-only${path.replaceAll('/', '-')}`);
    }
    await session.close();
  });

  await section('parking menus only', async () => {
    const session = await openSession({ user: process.env.GUARDIAN_UI_PARKING_USER, password: process.env.GUARDIAN_UI_PARKING_PASSWORD });
    session.page.setDefaultTimeout(8000);
    const forbidden = [];
    session.page.on('response', (response) => response.status() === 403 && forbidden.push(new URL(response.url()).pathname));
    await openPage(session.page, '/parkings', PARKING_GRID);
    let dialog = await openAdd(session.page, p, parkingForm, '#parkingBuilding');
    check('parking menus only: the buildings are listed', (await optionTexts(dialog, '#parkingBuilding')).includes(buildingTitle));
    await dialog.locator('#parkingTitle').fill(`${prefix} مهمان`);
    await chooseOption(dialog, '#parkingBuilding', { label: buildingTitle });
    const parking = await save(session.page, dialog, 'Parking');
    await openPage(session.page, '/park-place-groups', GROUP_GRID);
    dialog = await openAdd(session.page, g, groupForm, '#parkPlaceGroupParking');
    await dialog.locator('#parkPlaceGroupTitle').fill(`${prefix} گروه مهمان`);
    await chooseOption(dialog, '#parkPlaceGroupParking', { value: (await parkingsOf(`${prefix} مهمان`))[0].id });
    const group = await save(session.page, dialog, 'ParkPlaceGroup');
    check('parking menus only: adds a parking and a group', parking.status === 200 && group.status === 200 && Boolean(await groupOf(`${prefix} گروه مهمان`)));
    check('parking menus only: nothing is refused', forbidden.length === 0, forbidden.join());
    await session.close();
  });

  for (const [language, locale, colorScheme, width] of [['en', 'en-US', 'dark', 1440], ['ar', 'ar-SA', 'light', 390]]) {
    await section(`${language} ${width}`, async () => {
      const session = await openSession({ locale, colorScheme });
      session.page.setDefaultTimeout(15000);
      await session.page.evaluate((code) => localStorage.setItem('guardian.language', code), language);
      await session.page.setViewportSize({ width, height: 800 });
      const texts = locales[language];
      await openPage(session.page, '/parkings', PARKING_GRID);
      await filterGrid(session.page, texts, texts.parkings.fields.title, prefix, PARKING_GRID);
      const columns = await headings(session.page);
      check(`${language} ${width}: the list is translated and fits`, columns.some((text) => text.startsWith(texts.parkings.fields.building)) && await fitsSideways(session.page.locator('html')), columns.join(' | '));
      await session.shot(`parkings-${language}-${colorScheme}-${width}`);
      let dialog = await openEdit(session.page, north, parkingForm, '#parkingBuilding');
      check(`${language} ${width}: the parking form fits`, await fitsSideways(dialog) && (await dialog.innerText()).includes(texts.parkings.fields.building));
      await session.shot(`parking-form-${language}-${colorScheme}-${width}`);
      await openPage(session.page, '/park-place-groups', GROUP_GRID);
      dialog = await openAdd(session.page, texts.parkPlaceGroups, groupForm, '#parkPlaceGroupParking');
      await openSelect(dialog, '#parkPlaceGroupParking');
      await session.shot(`park-place-group-form-${language}-${colorScheme}-${width}`);
      check(`${language} ${width}: the group form fits`, await fitsSideways(dialog));
      await session.close();
    });
  }
} finally {
  await world.cleanup();
}
finish();
