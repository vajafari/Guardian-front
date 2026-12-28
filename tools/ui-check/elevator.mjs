// Live check of the elevators: the form (building and floor count, and the floors table that is edited in place with the «always
// free» mark of each floor), the list, the detail page and the delete of an elevator that has a door.
// Test data: access-world.mjs (made and deleted through the API).
// Needs GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD (admin), GUARDIAN_UI_VIEW_USER / _PASSWORD (view-only on the elevators menu),
// GUARDIAN_UI_ELEVATOR_USER / _PASSWORD (write on the elevators menu only), GUARDIAN_API_URL and GUARDIAN_UI_URL.
// node tools/ui-check/elevator.mjs
import { BASE_URL, openSession } from './session.mjs';
import { createResults, createWorld, fill, filterGrid, fitsSideways, gridRow, locales, openTab, sameIds, selectedTab } from './access-world.mjs';
import { chooseOption, isValid, optionTexts, selectedLabel, waitForOptions } from './searchable-select.mjs';

const { check, section, finish } = createResults();
const world = await createWorld('Elevator');
const { api, prefix } = world;
const URL_PART = '/api/core/Elevator';
const GRID = `${URL_PART}/GridViewData`;
const EMPTY_ID = '00000000-0000-0000-0000-000000000000';
const t = locales.fa;
const e = t.elevators;
const title = `${prefix} کابین`;
const elevatorOf = async (name) => {
  const row = (await api(`${GRID}?C=&S=&P=1&I=100000`)).rows.find(({ Title }) => Title === name);
  if (!row) return null;
  const elevator = await api(`${URL_PART}/GetById/${row.Id}`);
  elevator.elevatorFloors.sort((a, b) => a.actualFloorNumber - b.actualFloorNumber);
  return elevator;
};

async function openElevators(page) {
  await page.goto(`${BASE_URL}/elevators`, { waitUntil: 'commit' });
  await page.locator('.grid-view-headings').first().waitFor();
}
const headings = async (page) => (await page.locator('thead tr.grid-view-headings th').allInnerTexts()).map((text) => text.trim()).filter(Boolean);
async function openAdd(page, texts = t) {
  await openElevators(page);
  await page.getByRole('button', { name: texts.elevators.addButton }).click();
  const dialog = page.getByRole('dialog', { name: texts.elevators.addTitle });
  await waitForOptions(dialog, '#elevatorBuilding', 1);
  return dialog;
}
const formOf = (page, name, texts = t) => page.getByRole('dialog', { name: `${texts.elevators.editTitle} - ${name}` });
async function openEdit(page, name, texts = t) {
  await openElevators(page);
  await filterGrid(page, texts, texts.elevators.fields.title, name, GRID);
  await gridRow(page, name).getByRole('button', { name: texts.elevators.editTitle, exact: true }).click();
  await formOf(page, name, texts).waitFor();
  await waitForOptions(formOf(page, name, texts), '#elevatorBuilding', 1);
  return formOf(page, name, texts);
}
/** The floors table as it is typed. */
const floorRows = (dialog) => dialog.locator('tbody tr').evaluateAll((rows) => rows.map((row) => {
  const [name, number, hardware, isFree] = row.querySelectorAll('input');
  return { title: name.value, number: Number(number.value), hardware: Number(hardware.value), isFree: isFree.checked };
}));
const floorInput = (dialog, index, column) => dialog.locator('tbody tr').nth(index).locator('input').nth(['title', 'number', 'hardware', 'isFree'].indexOf(column));
async function typeFloor(dialog, name, number, hardware) {
  await dialog.locator('#elevatorFloorTitle').fill(name);
  await dialog.locator('#elevatorActualFloorNumber').fill(String(number));
  await dialog.locator('#elevatorHardwareFloorNumber').fill(String(hardware));
}
const addButton = (dialog, texts = t) => dialog.getByRole('button', { name: texts.common.add, exact: true });
const submit = (dialog, texts = t) => dialog.getByRole('button', { name: texts.elevators.save, exact: true }).click();
/** Saves; the form closes when the answer is good. */
async function save(page, dialog) {
  const answered = page.waitForResponse((response) => response.url().includes(`${URL_PART}/Save/`));
  await submit(dialog);
  const response = await answered;
  if (response.status() === 200) await dialog.waitFor({ state: 'detached' });
  return { status: response.status(), url: response.url(), body: response.request().postDataJSON() };
}
const line = (floors) => floors.map((floor) => `${floor.actualFloorNumber}:${floor.hardwareFloorNumber}:${floor.title}:${floor.isAlwaysFree ? 'free' : ''}`).join(' | ');

try {
  const { page, shot, close } = await openSession();
  page.setDefaultTimeout(8000);
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));

  await section('add', async () => {
    const dialog = await openAdd(page);
    const columns = await headings(page);
    check('list: title, floor count and building, no location', [e.fields.title, e.fields.floorCount, e.fields.building].every((text, index) => columns[index].startsWith(text))
      && !columns.some((text) => text.includes(t.locations.title) || text.includes('ناحیه')), columns.join(' | '));
    check('add: two tabs', JSON.stringify(await dialog.getByRole('tab').allInnerTexts()) === JSON.stringify([e.formSections.details, e.floors.title]));
    check('add: title, building and floor count, nothing about a location', await dialog.locator('[role=tabpanel]:not([hidden]) .form-item').count() === 3 && !(await dialog.innerText()).includes('ناحیه'));
    await shot('elevator-details');
    await openTab(dialog, e.floors.title);
    await submit(dialog);
    check('add: without a title and a building the first tab opens', await selectedTab(dialog) === e.formSections.details && !await isValid(dialog, '#elevatorBuilding'));
    await dialog.locator('#elevatorTitle').fill(title);
    await chooseOption(dialog, '#elevatorBuilding', { label: world.buildingTitle });
    await dialog.locator('#elevatorFloorCount').fill('4');
    await submit(dialog);
    await dialog.getByText(e.errors['floors-invalid']).waitFor();
    check('add: without floors its message on the floors tab', await selectedTab(dialog) === e.floors.title && await dialog.getByText(e.floors.empty).isVisible());

    await typeFloor(dialog, 'اول', 1, 3);
    await addButton(dialog).click();
    await typeFloor(dialog, 'پارکینگ', -1, 1);
    await dialog.locator('#elevatorHardwareFloorNumber').press('Enter');
    check('add: Enter adds the floor and does not save', await dialog.isVisible() && (await floorRows(dialog)).length === 2 && await dialog.locator('#elevatorFloorTitle').inputValue() === '');
    check('add: ready for the next floor', await dialog.locator('#elevatorFloorTitle').evaluate((input) => input === document.activeElement));
    await typeFloor(dialog, 'همکف', 0, 2);
    await addButton(dialog).click();
    check('add: the floors are in floor order', (await floorRows(dialog)).map((floor) => floor.number).join() === '-1,0,1', JSON.stringify(await floorRows(dialog)));
    check('add: how many floors are defined', (await dialog.innerText()).includes(fill(e.floors.definedCount, { count: 3, total: 4 })));
    await dialog.getByRole('checkbox', { name: `${e.floors.isAlwaysFree} همکف` }).check();
    await shot('elevator-floors');

    await dialog.locator('#elevatorFloorTitle').fill('دوم');
    await submit(dialog);
    await page.waitForTimeout(300);
    check('add: a floor that is typed only in part stops the save', await dialog.isVisible() && await selectedTab(dialog) === e.floors.title
      && !await dialog.locator('#elevatorActualFloorNumber').evaluate((input) => input.validity.valid) && !await elevatorOf(title));
    await typeFloor(dialog, 'دوم', 2, 4);
    const { status, url, body } = await save(page, dialog);
    check('add: a complete floor that was not added yet is saved too', status === 200 && url.endsWith('/Save/0') && body.elevatorFloors.length === 4 && body.elevatorFloors.every(({ id }) => id === EMPTY_ID));
    check('add: the request has no location', JSON.stringify(Object.keys(body).sort()) === JSON.stringify(['buildingId', 'elevatorFloors', 'floorCount', 'id', 'title']), Object.keys(body).join());
    const saved = await elevatorOf(title);
    check('add: stored with the mark of the ground floor', line(saved.elevatorFloors) === '-1:1:پارکینگ: | 0:2:همکف:free | 1:3:اول: | 2:4:دوم:', line(saved.elevatorFloors));
    await filterGrid(page, t, e.fields.title, title, GRID);
    const row = await gridRow(page, title).innerText();
    check('list: the new elevator with its building', row.includes(world.buildingTitle) && row.split(/\s+/).includes('4'), row);
  });

  await section('edit in place', async () => {
    const before = await elevatorOf(title);
    const [parking, ground, first, second] = before.elevatorFloors;
    const unit = await world.unitOf(101);
    await api(`${URL_PART}/SaveElevatorFloorBuildingUnits`, { elevatorFloorId: first.id, buildingUnitIds: [unit.id] });
    const dialog = await openEdit(page, title);
    check('edit: the building and the floor count', await selectedLabel(dialog, '#elevatorBuilding') === world.buildingTitle && await dialog.locator('#elevatorFloorCount').inputValue() === '4');
    await openTab(dialog, e.floors.title);
    check('edit: its floors in floor order with their marks', JSON.stringify(await floorRows(dialog)) === JSON.stringify([
      { title: 'پارکینگ', number: -1, hardware: 1, isFree: false }, { title: 'همکف', number: 0, hardware: 2, isFree: true },
      { title: 'اول', number: 1, hardware: 3, isFree: false }, { title: 'دوم', number: 2, hardware: 4, isFree: false }]), JSON.stringify(await floorRows(dialog)));
    await floorInput(dialog, 2, 'number').fill('10');
    check('edit: a row keeps its place while its number is typed', (await floorRows(dialog)).map((floor) => floor.number).join() === '-1,0,10,2');
    await floorInput(dialog, 2, 'number').fill('1');
    await floorInput(dialog, 2, 'hardware').fill('9');
    await floorInput(dialog, 2, 'title').fill('طبقه اول');
    await floorInput(dialog, 1, 'isFree').uncheck();
    await floorInput(dialog, 2, 'isFree').check();
    await dialog.getByRole('button', { name: `${t.common.delete} دوم`, exact: true }).click();
    await typeFloor(dialog, 'سوم', 3, 4);
    await addButton(dialog).click();
    const { status, url, body } = await save(page, dialog);
    check('edit: changed floors keep their ids, the new one has none', status === 200 && url.endsWith('/Save/1')
      && sameIds(body.elevatorFloors.map(({ id }) => id), [parking.id, ground.id, first.id, EMPTY_ID]), JSON.stringify(body.elevatorFloors));
    const after = await elevatorOf(title);
    check('edit: stored', line(after.elevatorFloors) === '-1:1:پارکینگ: | 0:2:همکف: | 1:9:طبقه اول:free | 3:4:سوم:' && !after.elevatorFloors.some(({ id }) => id === second.id), line(after.elevatorFloors));
    const kept = after.elevatorFloors.find(({ id }) => id === first.id);
    check('edit: the unit of the changed floor stays', sameIds(kept.buildingUnitElevatorFloorsFullInfo.map(({ buildingUnitId }) => buildingUnitId), [unit.id]));
  });

  await section('what is refused', async () => {
    const dialog = await openEdit(page, title);
    await openTab(dialog, e.floors.title);
    await floorInput(dialog, 0, 'hardware').fill('2');
    await openTab(dialog, e.formSections.details);
    const answer = await save(page, dialog);
    await dialog.getByText(e.errors['floor-number-must-be-unique']).waitFor();
    check('two floors with one hardware number: the message on the floors tab', answer.status === 500 && await selectedTab(dialog) === e.floors.title);
    await shot('elevator-duplicate-number');
    await floorInput(dialog, 0, 'hardware').fill('');
    await openTab(dialog, e.formSections.details);
    await submit(dialog);
    await page.waitForTimeout(300);
    check('a floor without a number: the form opens its tab and does not save', await selectedTab(dialog) === e.floors.title && !await floorInput(dialog, 0, 'hardware').evaluate((input) => input.validity.valid));
    await floorInput(dialog, 0, 'hardware').fill('1');
    await openTab(dialog, e.formSections.details);
    await dialog.locator('#elevatorFloorCount').fill('3');
    await submit(dialog);
    await dialog.getByText(e.errors['floors-invalid']).waitFor();
    check('more floors than the floor count', await selectedTab(dialog) === e.floors.title && (await dialog.innerText()).includes(fill(e.floors.definedCount, { count: 4, total: 3 })));
    await page.route(`**${URL_PART}/Save/1`, (route) => route.abort());
    await openTab(dialog, e.formSections.details);
    await dialog.locator('#elevatorFloorCount').fill('4');
    await submit(dialog);
    await dialog.getByText(e.errors['network-error']).waitFor();
    check('no connection: the message, the form stays open', await dialog.isVisible());
    await page.unroute(`**${URL_PART}/Save/1`);
    await dialog.getByRole('button', { name: t.common.cancel, exact: true }).click();
    await dialog.waitFor({ state: 'detached' });
    check('nothing was changed', line((await elevatorOf(title)).elevatorFloors) === '-1:1:پارکینگ: | 0:2:همکف: | 1:9:طبقه اول:free | 3:4:سوم:');
  });

  await section('detail page', async () => {
    await gridRow(page, title).locator('td').nth(1).click();
    await page.waitForURL('**/elevators/*');
    await page.getByRole('heading', { name: title }).waitFor();
    await page.getByRole('cell', { name: 'سوم', exact: true }).waitFor();
    const text = await page.locator('main').innerText();
    check('detail: the building, no location, no persons', text.includes(world.buildingTitle) && !text.includes('ناحیه') && !text.includes('افراد'), text.slice(0, 400));
    const heads = (await page.locator('main table th').allInnerTexts()).map((cell) => cell.trim()).filter(Boolean);
    check('detail: the columns of the floors', heads.join('|') === [e.floors.floorTitle, e.floors.actualFloorNumber, e.floors.hardwareFloorNumber, e.floors.isAlwaysFree].join('|'), heads.join('|'));
    const cells = (name) => page.locator('main tbody tr').filter({ has: page.getByRole('cell', { name, exact: true }) }).locator('td').allInnerTexts();
    check('detail: the always free floor', (await cells('طبقه اول')).slice(0, 4).join('|') === `طبقه اول|1|9|${t.common.yes}` && (await cells('همکف'))[3] === t.common.no, (await cells('طبقه اول')).join('|'));
    check('detail: in floor order', (await page.locator('main tbody tr td:first-child').allInnerTexts()).join() === 'پارکینگ,همکف,طبقه اول,سوم');
    await shot('elevator-detail');
    await page.getByRole('button', { name: e.editTitle, exact: true }).click();
    const dialog = formOf(page, title);
    await dialog.waitFor();
    await openTab(dialog, e.floors.title);
    await floorInput(dialog, 2, 'isFree').uncheck();
    const { status } = await save(page, dialog);
    await page.waitForFunction((yes) => ![...document.querySelectorAll('main tbody td')].some((cell) => cell.textContent.trim() === yes), t.common.yes);
    check('detail: an edit from here is shown at once', status === 200 && !(await elevatorOf(title)).elevatorFloors.some((floor) => floor.isAlwaysFree));
  });

  await section('delete', async () => {
    const elevator = await elevatorOf(title);
    const door = await world.addDoor(3, 'درب کابین', { doorUsage: 2, elevatorId: elevator.id });
    await openElevators(page);
    await filterGrid(page, t, e.fields.title, title, GRID);
    const remove = async () => {
      await gridRow(page, title).getByRole('button', { name: t.common.delete, exact: true }).click();
      const confirm = page.getByRole('dialog').last();
      await confirm.getByText(fill(e.deleteConfirm, { title })).waitFor();
      const answered = page.waitForResponse((response) => response.url().includes(`${URL_PART}/Delete/`));
      await confirm.getByRole('button', { name: t.common.delete, exact: true }).click();
      return { confirm, status: (await answered).status() };
    };
    const refused = await remove();
    await refused.confirm.getByText(e.errors['in-use']).waitFor();
    check('an elevator that has a door is not deleted and says why', refused.status === 500 && !!await elevatorOf(title));
    await shot('elevator-delete-refused');
    await refused.confirm.getByRole('button', { name: t.common.cancel, exact: true }).click();
    await api(`/api/core/BuildingDoor/Delete/${door.id}`, {});
    const done = await remove();
    await done.confirm.waitFor({ state: 'detached' });
    check('without its door it is deleted', done.status === 200 && !await elevatorOf(title));
  });
  check('no page error', pageErrors.length === 0, pageErrors.join(' | '));
  await close();

  const shown = await world.addElevator('باربر', [-1, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10], { alwaysFree: [0] });

  await section('view-only user', async () => {
    const session = await openSession({ user: process.env.GUARDIAN_UI_VIEW_USER, password: process.env.GUARDIAN_UI_VIEW_PASSWORD });
    session.page.setDefaultTimeout(8000);
    await openElevators(session.page);
    await filterGrid(session.page, t, e.fields.title, shown.title, GRID);
    check('view-only: no button on the list', await session.page.getByRole('button', { name: e.addButton }).count() === 0 && await gridRow(session.page, shown.title).getByRole('button').count() === 0);
    await gridRow(session.page, shown.title).locator('td').nth(1).click();
    await session.page.getByRole('heading', { name: shown.title }).waitFor();
    check('view-only: the detail page without commands and edit', (await session.page.locator('main').innerText()).includes(world.buildingTitle)
      && await session.page.getByRole('button', { name: e.editTitle }).count() === 0 && await session.page.getByRole('button', { name: e.floorCommands.title }).count() === 0);
    await session.shot('elevator-view-only');
    await session.close();
  });

  await section('elevators menu only', async () => {
    const session = await openSession({ user: process.env.GUARDIAN_UI_ELEVATOR_USER, password: process.env.GUARDIAN_UI_ELEVATOR_PASSWORD });
    session.page.setDefaultTimeout(8000);
    const forbidden = [];
    session.page.on('response', (response) => response.status() === 403 && forbidden.push(new URL(response.url()).pathname));
    const dialog = await openAdd(session.page);
    check('elevators menu only: the buildings are listed', (await optionTexts(dialog, '#elevatorBuilding')).includes(world.buildingTitle));
    await dialog.locator('#elevatorTitle').fill(`${prefix} مهمان`);
    await chooseOption(dialog, '#elevatorBuilding', { label: world.buildingTitle });
    await openTab(dialog, e.floors.title);
    await typeFloor(dialog, 'همکف', 0, 1);
    const { status } = await save(session.page, dialog);
    check('elevators menu only: adds an elevator', status === 200 && !!await elevatorOf(`${prefix} مهمان`));
    check('elevators menu only: nothing is refused', forbidden.length === 0, forbidden.join());
    await session.close();
  });

  for (const [language, locale, colorScheme, width] of [['en', 'en-US', 'dark', 1440], ['ar', 'ar-SA', 'light', 390]]) {
    await section(`${language} ${width}`, async () => {
      const session = await openSession({ locale, colorScheme });
      session.page.setDefaultTimeout(15000);
      await session.page.evaluate((code) => localStorage.setItem('guardian.language', code), language);
      await session.page.setViewportSize({ width, height: 800 });
      const texts = locales[language];
      const dialog = await openEdit(session.page, shown.title, texts);
      for (const [name, tab] of [['details', texts.elevators.formSections.details], ['floors', texts.elevators.floors.title]]) {
        await openTab(dialog, tab);
        check(`${language} ${width}: the tab ${name} fits`, await fitsSideways(dialog) && await fitsSideways(dialog.locator('[role=tabpanel]:not([hidden])')));
        await session.shot(`elevator-${language}-${colorScheme}-${width}-${name}`);
      }
      const table = dialog.getByRole('region', { name: texts.elevators.floors.title });
      check(`${language} ${width}: only the table scrolls`, await table.evaluate((element) => element.scrollHeight > element.clientHeight)
        && await dialog.locator('[role=tabpanel]:not([hidden])').evaluate((element) => element.scrollHeight <= element.clientHeight + 1));
      await session.close();
    });
  }
} finally {
  await world.cleanup();
}
finish();
