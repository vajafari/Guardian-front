// Live check of the page «درب‌ها» (/doors, pages/DoorsPage): the doors of every board in one grid with the place of their reader, its
// filters and its Excel and CSV files, a new door on a chosen board with one of the defined readers, the commands of a door, edit and
// delete, and what each user may do there. The form itself is checked by building-door-form.mjs.
// The parts run at the same time. Test data: access-world.mjs (made and deleted through the API).
// Needs GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD (admin), GUARDIAN_API_URL and GUARDIAN_UI_URL; optional:
// GUARDIAN_UI_VIEW_* (view-only), GUARDIAN_UI_DEVICE_* (only the menu 1000), GUARDIAN_UI_PORT_* (only the menu 2065) and
// GUARDIAN_UI_TEMP_* (a user without the page), each with _USER and _PASSWORD; they see all buildings.
// node tools/ui-check/doors-page.mjs
import { readFileSync } from 'node:fs';
import { BASE_URL, browserPart } from './session.mjs';
import { createResults, createWorld, fill, filterGrid, fitsSideways, formReady, gridRow, locales, sameIds, selectedTab } from './access-world.mjs';
import { chooseRecords, findRecord, openPicker, pickerText } from './equipment-picker-helpers.mjs';
import { filterOptionTexts, setFilterValues } from './multiselect-filter-helpers.mjs';
import { chooseOption, selectedLabel, waitForOptions } from './searchable-select.mjs';

const results = createResults();
const { check, finish } = results;
const world = await createWorld('Doors');
const { api, prefix, boardTitle, lobby, yard } = world;
const GRID = 'BuildingDoor/GridViewData';
const t = locales.fa;
const d = t.buildingDoors;
const f = d.fields;
const place = t.installPlace;
const users = Object.fromEntries(['VIEW', 'DEVICE', 'PORT', 'TEMP'].map((key) => [key, {
  user: process.env[`GUARDIAN_UI_${key}_USER`], password: process.env[`GUARDIAN_UI_${key}_PASSWORD`],
}]));

const elevator = await world.addElevator('آسانسور', [1]);
/** Neither an entry nor an exit. */
const lift = await world.addDoor(3, 'درب آسانسور', { ioType: 0, doorUsage: 2, elevatorId: elevator.id });
const otherBuilding = await world.addBuilding('مجتمع');
const back = await world.addDoor(3, 'درب پشتی');
const store = await world.addDoor(4, 'درب انبار', { ioType: 3, isActive: false, readerPlace: { buildingId: otherBuilding.id, buildingFloorId: null } });
const otherBoard = await world.addBoard('برد دوم');
const freeReader = await world.addReader('ریدر آزاد');
const doors = [lobby, yard, back, lift, store];

async function openPage(page) {
  const loaded = page.waitForResponse((response) => response.url().includes(GRID));
  await page.goto(`${BASE_URL}/doors`, { waitUntil: 'commit' });
  await loaded;
}
/** Shows only the doors of the test data. */
const onlyOwn = (page, texts = t) => filterGrid(page, texts, texts.buildingDoors.fields.board, prefix, GRID);
const titles = async (page) => {
  const headers = (await page.locator('thead tr.grid-view-headings th').allInnerTexts()).map((text) => text.trim());
  const index = headers.findIndex((text) => text.startsWith(f.title));
  return (await page.locator(`tr.grid-view-row td:nth-child(${index + 1})`).allInnerTexts()).map((text) => text.trim()).sort();
};
const sameTitles = (shown, expected) => JSON.stringify(shown) === JSON.stringify(expected.map(({ title }) => title).sort());
async function afterFilter(page, change) {
  const loaded = page.waitForResponse((response) => response.url().includes(GRID));
  await change();
  await loaded;
  await page.waitForTimeout(200);
  return titles(page);
}
const filterLabel = (header) => fill(t.gridView.filterColumn, { column: header });
async function save(page, dialog) {
  const answered = page.waitForResponse((response) => response.url().includes('/api/core/BuildingDoor/Save/'));
  await dialog.locator('button[type=submit]').click();
  const response = await answered;
  if (response.status() === 200) await dialog.waitFor({ state: 'detached' });
  return response.status();
}
async function openEdit(page, title) {
  await gridRow(page, title).getByRole('button', { name: d.editTitle }).click();
  const dialog = page.getByRole('dialog', { name: `${d.editTitle} - ${title}` });
  await formReady(dialog);
  return dialog;
}
async function download(page, label) {
  const event = page.waitForEvent('download', { timeout: 30000 });
  await page.locator('main').getByRole('button', { name: label, exact: true }).click();
  const file = await event;
  return { name: file.suggestedFilename(), bytes: readFileSync(await file.path()) };
}
const rowButtons = (page) => gridRow(page, lobby.title).getByRole('button').evaluateAll((buttons) => buttons.map((button) => button.getAttribute('aria-label')));

async function gridPart({ page, shot }) {
  await openPage(page);
  check('the page is in the side menu', await page.locator('#side-menu-navigation').getByText(t.menu.doors, { exact: true }).isVisible());
  await onlyOwn(page);
  const headers = (await page.locator('thead tr.grid-view-headings th').allInnerTexts()).map((text) => text.trim()).filter(Boolean);
  const expected = [f.board, f.doorNumber, f.title, f.ioType, f.usage, f.elevator, f.parking, f.readerDevice, f.readerCamera, place.building, place.floor, f.doorUnlockDuration, f.isActive];
  check('the columns', expected.every((header) => headers.some((text) => text.startsWith(header))) && !headers.some((text) => text.includes('منطقه')), headers.join(' | '));
  check('the doors of both boards', sameTitles(await titles(page), doors), (await titles(page)).join(' | '));
  const row = (await gridRow(page, lift.title).locator('td').allInnerTexts()).map((text) => text.trim());
  check('a door with its board, direction, usage, elevator and reader', [lift.deviceTitle, '3', d.ioTypes[0], d.usages[2], elevator.title, lift.readerDeviceTitle, world.buildingTitle, world.floorTitle, '5', t.common.yes]
    .every((text) => row.includes(text)), row.join(' | '));
  check('its place is that of its reader, not of its board', (await gridRow(page, store.title).innerText()).includes(otherBuilding.title));
  await shot('doors-page-fa');

  check('the directions are a list', JSON.stringify(await filterOptionTexts(page, filterLabel(f.ioType))) === JSON.stringify([d.ioTypes[1], d.ioTypes[2], d.ioTypes[3], d.ioTypes[0]]));
  check('doors without a direction', sameTitles(await afterFilter(page, () => setFilterValues(page, filterLabel(f.ioType), [0])), [lift]));
  check('two directions', sameTitles(await afterFilter(page, () => setFilterValues(page, filterLabel(f.ioType), [0, 3])), [lift, store]));

  const csv = await download(page, t.gridView.export.csv);
  const lines = csv.bytes.toString('utf8').replace(/^﻿/u, '').split('\r\n').filter(Boolean);
  check('CSV: the filtered doors with the columns of the grid', csv.name.startsWith('door-list') && csv.name.endsWith('.csv') && lines.length === 3
    && lines[0].split(',').length === 13 && lines[0].startsWith([f.board, f.doorNumber, f.title, f.ioType, f.usage, f.elevator, f.parking, f.readerDevice, f.readerCamera, `عنوان ${place.building}`, place.floor].join(',')), `${csv.name} ${lines[0]}`);
  const line = lines.find((text) => text.includes(lift.title)) ?? '';
  // The server writes this file, and its texts have no half-space in «هیچکدام».
  check('CSV: the texts of the grid, no numbers of lists', [lift.deviceTitle, 'هیچکدام', elevator.title, world.buildingTitle, world.floorTitle].every((text) => line.includes(text)), line);
  const excel = await download(page, t.gridView.export.excel);
  check('Excel: a workbook', excel.name.startsWith('door-list') && excel.name.endsWith('.xlsx') && excel.bytes.subarray(0, 2).toString() === 'PK', excel.name);

}

async function filterPart({ page }) {
  await openPage(page);
  await onlyOwn(page);
  check('usage', sameTitles(await afterFilter(page, () => setFilterValues(page, filterLabel(f.usage), [2])), [lift]));
  await afterFilter(page, () => setFilterValues(page, filterLabel(f.usage), []));
  const active = page.getByLabel(filterLabel(f.isActive), { exact: true });
  check('inactive', sameTitles(await afterFilter(page, () => active.selectOption({ label: t.common.no })), [store]));
  check('active', sameTitles(await afterFilter(page, () => active.selectOption({ label: t.common.yes })), [lobby, yard, back, lift]));
  await afterFilter(page, () => active.selectOption(''));
  for (const [header, text, shown] of [[f.elevator, elevator.title, [lift]], [f.readerDevice, yard.readerDeviceTitle, [yard]], [place.building, world.buildingTitle, [lobby, yard, back, lift]],
    [place.building, otherBuilding.title, [store]], [place.floor, world.floorTitle, [lobby, yard, back, lift]], [f.title, 'لابی', [lobby]], [f.doorNumber, '2', [yard]]]) {
    await filterGrid(page, t, header, text, GRID);
    check(`by «${header}»`, sameTitles(await titles(page), shown), (await titles(page)).join(' | '));
    await filterGrid(page, t, header, '', GRID);
  }
}

async function changePart({ page, shot }) {
  const [title, newTitle] = [`${prefix} درب بام`, `${prefix} درب پشت بام`];
  const doorOf = async (name) => (await world.boardDoors()).find((door) => door.title === name);
  await openPage(page);
  const boards = () => filterOptionTexts(page, filterLabel(f.board));
  const isBoardOffered = (await boards()).includes(otherBoard.title);
  // By the title: the new door is on a board that has no door yet, so the filter of the board does not offer it.
  await filterGrid(page, t, f.title, prefix, GRID);
  await page.getByRole('button', { name: d.addButton }).click();
  let dialog = page.getByRole('dialog', { name: d.addTitle });
  await formReady(dialog);
  check('the board is chosen here', !await dialog.locator('#doorBoard').isDisabled() && await selectedLabel(dialog, '#doorBoard') !== boardTitle);
  await waitForOptions(dialog, '#doorBoard', 2);
  await chooseOption(dialog, '#doorBoard', { value: world.boardId });
  await dialog.getByText(d.boardIsFull).waitFor();
  check('a board without a free door number says so', await dialog.locator('#doorNumber').inputValue() === '');
  await shot('doors-page-board-full');
  await chooseOption(dialog, '#doorBoard', { value: otherBoard.id });
  await page.waitForFunction(() => document.querySelector('#doorNumber')?.value === '1');
  check('another board: its first free number', await dialog.getByText(d.boardIsFull).count() === 0);
  await dialog.locator('#doorTitle').fill(title);
  await chooseRecords(dialog.locator('#doorReader'), t, f.readerDevice, freeReader.title);
  const loaded = Promise.all([GRID, 'BuildingDoor/SearchFullInfo'].map((path) => page.waitForResponse((response) => response.url().includes(path))));
  check('saved', await save(page, dialog) === 200);
  await loaded;
  await gridRow(page, title).waitFor();
  const door = await doorOf(title);
  check('on that board with the chosen reader, and the grid shows it', sameIds([door.deviceId, door.readerDeviceId], [otherBoard.id, freeReader.id]) && door.doorNumber === 1
    && (await gridRow(page, title).innerText()).includes(freeReader.title), JSON.stringify(door));
  check('its board can be chosen in the filter now', !isBoardOffered && (await boards()).includes(otherBoard.title), (await boards()).join(' | '));
  check('it stands where its reader is', sameIds([door.buildingId, door.buildingFloorId], [world.buildingId, world.floorId]), JSON.stringify(door));

  await gridRow(page, lobby.title).getByRole('button', { name: t.guardianBoard.doorCommands.title }).click();
  dialog = page.getByRole('dialog').last();
  for (const command of ['open', 'lock', 'normal']) {
    const sent = page.waitForResponse((response) => response.url().includes('/api/core/Communication/'));
    await dialog.getByRole('button', { name: t.guardianBoard.doorCommands[command], exact: true }).click();
    const response = await sent;
    await dialog.getByText(t.guardianBoard.doorCommands.done[command]).waitFor();
    check(`command: ${command}`, response.status() === 200 && response.request().url().toLowerCase().includes(lobby.id.toLowerCase()), `${response.status()} ${response.url()}`);
  }
  await shot('doors-page-commands');
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'detached' });

  dialog = await openEdit(page, title);
  check('edit opens on the details with the board fixed', await selectedTab(dialog) === d.tabs.details && await selectedLabel(dialog, '#doorBoard') === otherBoard.title);
  await dialog.locator('#doorTitle').fill(newTitle);
  await save(page, dialog);
  await gridRow(page, newTitle).waitFor();
  check('the grid shows the change; the reader keeps its name', !(await titles(page)).includes(title) && (await doorOf(newTitle)).readerDeviceTitle === freeReader.title);

  await gridRow(page, lobby.title).getByRole('button', { name: t.common.delete }).click();
  let confirm = page.getByRole('dialog').last();
  await confirm.getByRole('button', { name: t.common.delete, exact: true }).click();
  await confirm.getByText(d.errors['used-in-access-level']).waitFor();
  check('a door of a level is not deleted and the dialog says why', await gridRow(page, lobby.title).count() === 1);
  await confirm.getByRole('button', { name: t.common.cancel }).click();
  await gridRow(page, newTitle).getByRole('button', { name: t.common.delete }).click();
  confirm = page.getByRole('dialog').last();
  check('the reason of the other door is gone', await confirm.getByText(d.errors['used-in-access-level']).count() === 0);
  await confirm.getByRole('button', { name: t.common.delete, exact: true }).click();
  await gridRow(page, newTitle).waitFor({ state: 'detached' });
  const [reader] = await api('/api/core/Device/GetFullInfoByIds', { ids: [freeReader.id] });
  check('a free door is deleted; its reader stays, free for another door', !await doorOf(newTitle) && reader?.doorId === null, JSON.stringify(reader));
}

/** The form of the elevator door for a user with one menu: its lists, its pickers and its save. */
async function editAs({ page }, name) {
  const dialog = await openEdit(page, lift.title);
  check(`${name}: the form has all its lists`, await dialog.getByText(d.listsError).count() === 0
    && (await pickerText(dialog.locator('#doorElevator'))).includes(elevator.title) && (await pickerText(dialog.locator('#doorReader'))).includes(lift.readerDeviceTitle));
  for (const [id, title, record] of [['#doorReader', f.readerDevice, freeReader.title], ['#doorElevator', f.elevator, elevator.title]]) {
    const picker = await openPicker(dialog.locator(id), title);
    check(`${name}: and can choose from the table of «${title}»`, await (await findRecord(picker, t, record)).isVisible());
    await picker.getByRole('button', { name: t.common.cancel }).click();
    await picker.waitFor({ state: 'detached' });
  }
  check(`${name}: and saves`, await save(page, dialog) === 200);
}

const asUser = (key, name, run) => (users[key].user
  ? [browserPart(results, name, async (session) => { session.page.setDefaultTimeout(15000); await run(session); }, users[key])] : []);

try {
  await Promise.all([
    browserPart(results, 'the grid and its files', gridPart), browserPart(results, 'the other filters', filterPart),
    ...asUser('VIEW', 'a view-only user', async ({ page }) => {
      await openPage(page);
      await onlyOwn(page);
      check('view-only: the rows, no add and no row button', sameTitles(await titles(page), doors) && await page.getByRole('button', { name: d.addButton }).count() === 0
        && (await rowButtons(page)).length === 0, (await rowButtons(page)).join(' | '));
    }),
    ...asUser('DEVICE', 'a user of the devices menu', async (session) => {
      await openPage(session.page);
      await onlyOwn(session.page);
      const buttons = await rowButtons(session.page);
      check('devices menu: edit, delete and commands', JSON.stringify(buttons) === JSON.stringify([t.guardianBoard.doorCommands.title, d.editTitle, t.common.delete]), buttons.join(' | '));
      await editAs(session, 'devices menu');
    }),
  ]);
  await Promise.all([
    browserPart(results, 'add, commands, edit and delete', changePart),
    ...asUser('PORT', 'a user of the board settings menu', async (session) => {
      await openPage(session.page);
      await onlyOwn(session.page);
      const buttons = await rowButtons(session.page);
      check('board settings menu: edit and delete, no commands', JSON.stringify(buttons) === JSON.stringify([d.editTitle, t.common.delete]), buttons.join(' | '));
      await editAs(session, 'board settings menu');
    }),
    ...asUser('TEMP', 'a user without the page', async ({ page, shot }) => {
      check('no menu item', await page.locator('#side-menu-navigation').getByText(t.menu.doors, { exact: true }).count() === 0);
      await page.goto(`${BASE_URL}/doors`, { waitUntil: 'commit' });
      await page.waitForTimeout(1500);
      check('the address does not open it', await page.getByRole('heading', { name: d.title, exact: true }).count() === 0);
      await shot('doors-page-forbidden');
    }),
    ...[['en', 'en-US', 'dark', 1440], ['ar', 'ar-SA', 'light', 390]].map(([language, locale, colorScheme, width]) =>
      browserPart(results, `${language} ${colorScheme} ${width}`, async ({ page, shot }) => {
        await openPage(page);
        await onlyOwn(page, locales[language]);
        check(`${language} ${width}: the rows in the language, and the page does not scroll sideways`,
          (await gridRow(page, lift.title).innerText()).includes(locales[language].buildingDoors.usages[2]) && await fitsSideways(page.locator('html')));
        await shot(`doors-page-${language}-${colorScheme}-${width}`);
      }, { language, locale, colorScheme, width })),
  ]);
} finally {
  await world.cleanup();
}
finish();
