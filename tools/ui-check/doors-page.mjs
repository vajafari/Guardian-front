// Live check of the page «درب‌ها» (/doors, pages/DoorsPage): the doors of every board in one grid with the place of their reader, its
// filters and its Excel and CSV files, a new door on a chosen board, the commands of a door, edit and delete, and what each user may do there.
// Test data: access-world.mjs (made and deleted through the API).
// Needs GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD (admin), GUARDIAN_API_URL and GUARDIAN_UI_URL; optional:
// GUARDIAN_UI_VIEW_* (view-only), GUARDIAN_UI_DEVICE_* (only the menu 1000), GUARDIAN_UI_PORT_* (only the menu 2065) and
// GUARDIAN_UI_TEMP_* (a user without the page), each with _USER and _PASSWORD; they see all buildings.
// node tools/ui-check/doors-page.mjs
import { readFileSync } from 'node:fs';
import { BASE_URL, openSession } from './session.mjs';
import { createResults, createWorld, fill, filterGrid, fitsSideways, gridRow, locales, openTab, sameIds, selectedTab } from './access-world.mjs';
import { filterOptionTexts, setFilterValues } from './multiselect-filter-helpers.mjs';
import { chooseOption, selectedLabel, waitForOptions } from './searchable-select.mjs';

const { check, section, finish } = createResults();
const world = await createWorld('Doors');
const { prefix, boardTitle, lobby, yard } = world;
const GRID = 'BuildingDoor/GridViewData';
const t = locales.fa;
const d = t.buildingDoors;
const f = d.fields;
const place = t.installPlace;
const users = Object.fromEntries(['VIEW', 'DEVICE', 'PORT', 'TEMP'].map((key) => [key, {
  user: process.env[`GUARDIAN_UI_${key}_USER`], password: process.env[`GUARDIAN_UI_${key}_PASSWORD`],
}]));

const elevator = await world.addElevator('آسانسور', [1]);
const lift = await world.addDoor(3, 'درب آسانسور', { ioType: 2, doorUsage: 2, elevatorId: elevator.id });
const otherBuilding = await world.addBuilding('مجتمع');
const store = await world.addDoor(4, 'درب انبار', { ioType: 3, isActive: false, readerPlace: { buildingId: otherBuilding.id, buildingFloorId: null } });
const otherBoard = await world.addBoard('برد دوم');

async function openPage(page) {
  const loaded = page.waitForResponse((response) => response.url().includes(GRID));
  await page.goto(`${BASE_URL}/doors`, { waitUntil: 'commit' });
  await loaded;
}
/** Shows only the doors of the test data. */
const onlyOwn = (page, texts = t) => filterGrid(page, texts, texts.buildingDoors.fields.board, prefix, GRID);
const titles = async (page, texts = t) => {
  const headers = (await page.locator('thead tr.grid-view-headings th').allInnerTexts()).map((text) => text.trim());
  const index = headers.findIndex((text) => text.startsWith(texts.buildingDoors.fields.title));
  return (await page.locator(`tr.grid-view-row td:nth-child(${index + 1})`).allInnerTexts()).map((text) => text.trim()).sort();
};
const sameTitles = (shown, doors) => JSON.stringify(shown) === JSON.stringify(doors.map(({ title }) => title).sort());
async function afterFilter(page, change) {
  const loaded = page.waitForResponse((response) => response.url().includes(GRID));
  await change();
  await loaded;
  await page.waitForTimeout(200);
  return titles(page);
}
const filterLabel = (header) => fill(t.gridView.filterColumn, { column: header });
const isReady = (dialog) => dialog.locator('[role=tabpanel][aria-busy=true]').first().waitFor({ state: 'detached' });
async function save(page, dialog) {
  const answered = page.waitForResponse((response) => response.url().includes('/api/core/BuildingDoor/Save/'));
  await dialog.locator('button[type=submit]').click();
  const response = await answered;
  if (response.status() === 200) await dialog.waitFor({ state: 'detached' });
  return response.status();
}
async function download(page, label) {
  const event = page.waitForEvent('download', { timeout: 30000 });
  await page.locator('main').getByRole('button', { name: label, exact: true }).click();
  const file = await event;
  return { name: file.suggestedFilename(), bytes: readFileSync(await file.path()) };
}

try {
  const { page, shot, close } = await openSession();
  page.setDefaultTimeout(8000);
  const pageErrors = [];
  page.on('pageerror', (problem) => pageErrors.push(problem.message));

  await section('grid', async () => {
    await openPage(page);
    check('the page is in the side menu', await page.locator('#side-menu-navigation').getByText(t.menu.doors, { exact: true }).isVisible());
    await onlyOwn(page);
    const headers = (await page.locator('thead tr.grid-view-headings th').allInnerTexts()).map((text) => text.trim()).filter(Boolean);
    const expected = [f.board, f.doorNumber, f.title, f.ioType, f.usage, f.elevator, f.parking, f.readerDevice, f.readerCamera, place.building, place.floor, f.openDoorDelay, f.isActive];
    check('the columns', expected.every((header) => headers.some((text) => text.startsWith(header))) && !headers.some((text) => text.includes('منطقه')), headers.join(' | '));
    check('the doors of the board', sameTitles(await titles(page), [lobby, yard, lift, store]), (await titles(page)).join(' | '));
    const row = (await gridRow(page, lift.title).locator('td').allInnerTexts()).map((text) => text.trim());
    check('a door with its board, direction, usage, elevator and reader', [boardTitle, '3', d.ioTypes[2], d.usages[2], elevator.title, `${prefix} ریدر درب آسانسور`, world.buildingTitle, world.floorTitle, '5', t.common.yes]
      .every((text) => row.includes(text)), row.join(' | '));
    check('its place is that of its reader, not of its board', (await gridRow(page, store.title).innerText()).includes(otherBuilding.title));
    await shot('doors-page-fa');
  });

  await section('filters', async () => {
    check('the directions are a list', JSON.stringify(await filterOptionTexts(page, filterLabel(f.ioType))) === JSON.stringify([d.ioTypes[1], d.ioTypes[2], d.ioTypes[3]]));
    check('direction', sameTitles(await afterFilter(page, () => setFilterValues(page, filterLabel(f.ioType), [2, 3])), [lift, store]));
    await afterFilter(page, () => setFilterValues(page, filterLabel(f.ioType), []));
    check('usage', sameTitles(await afterFilter(page, () => setFilterValues(page, filterLabel(f.usage), [2])), [lift]));
    await afterFilter(page, () => setFilterValues(page, filterLabel(f.usage), []));
    const active = page.getByLabel(filterLabel(f.isActive), { exact: true });
    check('inactive', sameTitles(await afterFilter(page, () => active.selectOption({ label: t.common.no })), [store]));
    check('active', sameTitles(await afterFilter(page, () => active.selectOption({ label: t.common.yes })), [lobby, yard, lift]));
    await afterFilter(page, () => active.selectOption(''));
    for (const [header, text, doors] of [[f.elevator, elevator.title, [lift]], [f.readerDevice, 'ریدر درب حیاط', [yard]], [place.building, world.buildingTitle, [lobby, yard, lift]],
      [place.building, otherBuilding.title, [store]], [place.floor, world.floorTitle, [lobby, yard, lift]], [f.title, 'لابی', [lobby]]]) {
      await filterGrid(page, t, header, text, GRID);
      check(`text of «${header}»`, sameTitles(await titles(page), doors), (await titles(page)).join(' | '));
      await filterGrid(page, t, header, '', GRID);
    }
    await filterGrid(page, t, f.doorNumber, '2', GRID);
    check('number', sameTitles(await titles(page), [yard]));
    await filterGrid(page, t, f.doorNumber, '', GRID);
  });

  await section('files', async () => {
    await afterFilter(page, () => setFilterValues(page, filterLabel(f.ioType), [2, 3]));
    const csv = await download(page, t.gridView.export.csv);
    const lines = csv.bytes.toString('utf8').replace(/^﻿/u, '').split('\r\n').filter(Boolean);
    check('CSV: the filtered doors with the columns of the grid', csv.name.startsWith('door-list') && csv.name.endsWith('.csv') && lines.length === 3
      && lines[0].split(',').length === 13 && lines[0].startsWith([f.board, f.doorNumber, f.title, f.ioType, f.usage, f.elevator, f.parking, f.readerDevice, f.readerCamera, `عنوان ${place.building}`, place.floor].join(',')), `${csv.name} ${lines[0]}`);
    const line = lines.find((text) => text.includes(lift.title)) ?? '';
    check('CSV: the texts of the grid, no numbers of lists', [boardTitle, d.ioTypes[2], elevator.title, world.buildingTitle, world.floorTitle].every((text) => line.includes(text)), line);
    const excel = await download(page, t.gridView.export.excel);
    check('Excel: a workbook', excel.name.startsWith('door-list') && excel.name.endsWith('.xlsx') && excel.bytes.subarray(0, 2).toString() === 'PK', excel.name);
    await afterFilter(page, () => setFilterValues(page, filterLabel(f.ioType), []));
  });

  await section('add on a chosen board', async () => {
    await page.getByRole('button', { name: d.addButton }).click();
    const dialog = page.getByRole('dialog', { name: d.addTitle });
    await isReady(dialog);
    check('the board is chosen here', !await dialog.locator('#doorBoard').isDisabled() && await selectedLabel(dialog, '#doorBoard') !== boardTitle);
    await waitForOptions(dialog, '#doorBoard', 2);
    await chooseOption(dialog, '#doorBoard', { value: world.boardId });
    await dialog.getByText(d.boardIsFull).waitFor();
    check('a board without a free door number says so', await dialog.locator('#doorNumber').inputValue() === '');
    await shot('doors-page-board-full');
    await chooseOption(dialog, '#doorBoard', { value: otherBoard.id });
    await page.waitForFunction(() => document.querySelector('#doorNumber')?.value === '1');
    check('another board: its first free number', await dialog.getByText(d.boardIsFull).count() === 0);
    await dialog.locator('#doorTitle').fill(`${prefix} درب بام`);
    await openTab(dialog, d.tabs.reader);
    await waitForOptions(dialog, '#doorReaderType', 1);
    await chooseOption(dialog, '#doorReaderType', { value: world.readerType.id });
    await waitForOptions(dialog, '#doorReaderBuilding', 1);
    await dialog.locator('#doorReaderIp').fill('10.96.0.1');
    const loaded = page.waitForResponse((response) => response.url().includes(GRID));
    check('saved', await save(page, dialog) === 200);
    await loaded;
    await gridRow(page, `${prefix} درب بام`).waitFor();
    const door = (await world.boardDoors()).find(({ title }) => title === `${prefix} درب بام`);
    check('on that board, and the grid shows it', sameIds([door.deviceId], [otherBoard.id]) && door.doorNumber === 1);
    check('its reader is in the building of the board', sameIds([door.buildingId], [world.buildingId]) && door.buildingFloorId === null, JSON.stringify(door));
  });

  await section('commands', async () => {
    await gridRow(page, lobby.title).getByRole('button', { name: t.guardianBoard.doorCommands.title }).click();
    const dialog = page.getByRole('dialog').last();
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
  });

  await section('edit and delete', async () => {
    await gridRow(page, `${prefix} درب بام`).getByRole('button', { name: d.editTitle }).click();
    const dialog = page.getByRole('dialog', { name: `${d.editTitle} - ${prefix} درب بام` });
    await isReady(dialog);
    check('edit opens on the details with the board fixed', await selectedTab(dialog) === d.tabs.details && await selectedLabel(dialog, '#doorBoard') === otherBoard.title);
    await dialog.locator('#doorTitle').fill(`${prefix} درب پشت بام`);
    await save(page, dialog);
    await gridRow(page, `${prefix} درب پشت بام`).waitFor();
    const reader = (await world.boardDoors()).find(({ title }) => title === `${prefix} درب پشت بام`).readerDeviceTitle;
    check('the grid shows the change; the reader keeps its name', !(await titles(page)).includes(`${prefix} درب بام`) && reader === `${prefix} درب بام`);

    await gridRow(page, lobby.title).getByRole('button', { name: t.common.delete }).click();
    let confirm = page.getByRole('dialog').last();
    await confirm.getByRole('button', { name: t.common.delete }).click();
    await confirm.getByText(d.errors['used-in-access-level']).waitFor();
    check('a door of a level is not deleted and the dialog says why', await gridRow(page, lobby.title).count() === 1);
    await confirm.getByRole('button', { name: t.common.cancel }).click();
    await gridRow(page, `${prefix} درب پشت بام`).getByRole('button', { name: t.common.delete }).click();
    confirm = page.getByRole('dialog').last();
    check('the reason of the other door is gone', await confirm.getByText(d.errors['used-in-access-level']).count() === 0);
    await confirm.getByRole('button', { name: t.common.delete }).click();
    await gridRow(page, `${prefix} درب پشت بام`).waitFor({ state: 'detached' });
    check('a free door is deleted', !(await world.boardDoors()).some(({ title }) => title === `${prefix} درب پشت بام`));
  });
  check('no page error', pageErrors.length === 0, pageErrors.join(' | '));
  await close();

  const asUser = async (key, name, run) => {
    if (!users[key].user) return;
    await section(name, async () => {
      const session = await openSession(users[key]);
      session.page.setDefaultTimeout(15000);
      await run(session.page, session.shot);
      await session.close();
    });
  };
  const rowButtons = (page) => gridRow(page, lobby.title).getByRole('button').evaluateAll((buttons) => buttons.map((button) => button.getAttribute('aria-label')));
  await Promise.all([
    asUser('VIEW', 'a view-only user', async (page) => {
      await openPage(page);
      await onlyOwn(page);
      check('view-only: the rows, no add and no row button', sameTitles(await titles(page), [lobby, yard, lift, store]) && await page.getByRole('button', { name: d.addButton }).count() === 0
        && (await rowButtons(page)).length === 0, (await rowButtons(page)).join(' | '));
    }),
    asUser('DEVICE', 'a user of the devices menu', async (page) => {
      await openPage(page);
      await onlyOwn(page);
      check('devices menu: edit, delete and commands', JSON.stringify(await rowButtons(page)) === JSON.stringify([t.guardianBoard.doorCommands.title, d.editTitle, t.common.delete]), (await rowButtons(page)).join(' | '));
      await gridRow(page, lift.title).getByRole('button', { name: d.editTitle }).click();
      const dialog = page.getByRole('dialog', { name: `${d.editTitle} - ${lift.title}` });
      await isReady(dialog);
      check('devices menu: the form has all its lists', await dialog.getByText(d.listsError).count() === 0 && await selectedLabel(dialog, '#doorElevator') === elevator.title);
      check('devices menu: and saves', await save(page, dialog) === 200);
    }),
  ]);
  await Promise.all([
    asUser('PORT', 'a user of the board settings menu', async (page) => {
      await openPage(page);
      await onlyOwn(page);
      check('board settings menu: edit and delete, no commands', JSON.stringify(await rowButtons(page)) === JSON.stringify([d.editTitle, t.common.delete]), (await rowButtons(page)).join(' | '));
      await gridRow(page, lift.title).getByRole('button', { name: d.editTitle }).click();
      const dialog = page.getByRole('dialog', { name: `${d.editTitle} - ${lift.title}` });
      await isReady(dialog);
      check('board settings menu: the form has all its lists', await dialog.getByText(d.listsError).count() === 0 && await selectedLabel(dialog, '#doorElevator') === elevator.title);
      check('board settings menu: and saves', await save(page, dialog) === 200);
    }),
    asUser('TEMP', 'a user without the page', async (page, shot) => {
      check('no menu item', await page.locator('#side-menu-navigation').getByText(t.menu.doors, { exact: true }).count() === 0);
      await page.goto(`${BASE_URL}/doors`, { waitUntil: 'commit' });
      await page.waitForTimeout(1500);
      check('the address does not open it', await page.getByRole('heading', { name: d.title, exact: true }).count() === 0);
      await shot('doors-page-forbidden');
    }),
  ]);

  await Promise.all([['en', 'en-US', 'dark', 1440], ['ar', 'ar-SA', 'light', 390]].map(([language, locale, colorScheme, width]) =>
    section(`${language} ${width}`, async () => {
      const session = await openSession({ locale, colorScheme });
      session.page.setDefaultTimeout(15000);
      await session.page.evaluate((code) => localStorage.setItem('guardian.language', code), language);
      await session.page.setViewportSize({ width, height: 900 });
      await openPage(session.page);
      await onlyOwn(session.page, locales[language]);
      check(`${language} ${width}: the rows in the language, and the page does not scroll sideways`, (await gridRow(session.page, lift.title).innerText()).includes(locales[language].buildingDoors.usages[2])
        && await fitsSideways(session.page.locator('html')));
      await session.shot(`doors-page-${language}-${colorScheme}-${width}`);
      await session.close();
    })));
} finally {
  await world.cleanup();
}
finish();
