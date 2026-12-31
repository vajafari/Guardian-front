// Live check of the list filters of the devices grid (utils/deviceGrid): the type, the door, the building and the floor of a device are chosen from
// lists and not typed. The lists offer what the devices really have, each record once, the floors in the order of their buildings and numbers.
// Two records with the same title are two choices, because the grid compares their ids. The devices page filters on the server, the reader picker
// of the door form in the browser. The lists follow a saved and a deleted device, and a page whose lists cannot be read still shows its rows.
// The parts run at the same time. Test data: access-world.mjs (made and deleted through the API), once for the parts that only read («PW Filters»)
// and once for the part that changes devices («PW Moves»).
// Needs GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD (admin), GUARDIAN_API_URL and GUARDIAN_UI_URL; optional: GUARDIAN_UI_VIEW_USER /
// GUARDIAN_UI_VIEW_PASSWORD (view-only). node tools/ui-check/device-grid-filters.mjs
import { readFileSync } from 'node:fs';
import { BASE_URL, browserPart } from './session.mjs';
import { createResults, createWorld, fill, filterGrid, fitsSideways, formReady, gridRow, locales, sameIds } from './access-world.mjs';
import { confirmPicker, openPicker, pickerText, selectableOnly } from './equipment-picker-helpers.mjs';
import {
  clearFilter, closeFilter, filterCount, filterOptionTexts, filterSummary, filterTrigger, openFilter, setFilterValues,
} from './multiselect-filter-helpers.mjs';
import { chooseOption, waitForOptions } from './searchable-select.mjs';

const results = createResults();
const { check, finish } = results;
const [world, desk] = await Promise.all([createWorld('Filters'), createWorld('Moves')]);
const { api, prefix, boardTitle, lobby, yard } = world;
const GRID = 'Device/GridViewData';
/** How many rows `listAllDevices` asks for: this request reads the choices of the filters. */
const ALL_ROWS = '1000';
const SEARCH_BOX_FROM = 6;
const t = locales.fa;
const json = JSON.stringify;
const chosen = (count) => fill(t.gridView.chosenCount, { count });
const deviceTypes = await api('/api/core/DeviceType/GetAllDeviceTypes');
const deviceOf = async (id) => (await api('/api/core/Device/GetFullInfoByIds', { ids: [id] }))[0];

// ---------- a second building: floors below and above, one titled like the floor of the first building, and a door titled like one there ----------
const hall = await world.addBuilding('مجتمع');
const cellar = await world.addFloor(-1, 'زیرزمین', hall.id);
const second = await world.addFloor(2, 'طبقه یک', hall.id);
const roof = await world.addFloor(10, 'بام', hall.id);
const inHall = (floor) => ({ buildingId: hall.id, buildingFloorId: floor?.id ?? null });
const top = await world.addReader('ریدر بام', inHall(roof));
const card = await world.addSimpleReader('کارتخوان', inHall(second));
const low = await world.addReader('ریدر زیرزمین', inHall(cellar));
const plain = await world.addReader('ریدر بی طبقه', inHall());
const hallBoard = await world.addBoard('برد مجتمع', inHall());
await world.addDoor(1, 'درب لابی', { deviceId: hallBoard.id, readerDeviceId: top.id });
const hallDoor = (await world.boardDoors()).find((door) => sameIds([door.deviceId], [hallBoard.id]));
const boardType = deviceTypes.find((type) => type.producerNumber === 16);
const all = [boardTitle, lobby.readerDeviceTitle, yard.readerDeviceTitle, top.title, card.title, low.title, plain.title, hallBoard.title];
const floorLabels = [`${world.buildingTitle} · ${world.floorTitle}`, ...[cellar, second, roof].map((floor) => `${hall.title} · ${floor.title}`)];
const doorLabels = [`${yard.title} — ${world.buildingTitle}`, `${lobby.title} — ${world.buildingTitle}`, `${hallDoor.title} — ${hall.title}`];

/** The accessible names of the four filters. */
const labelsOf = (texts) => Object.fromEntries(Object.entries({
  type: texts.devices.fields.deviceType, door: texts.devices.fields.door, building: texts.installPlace.building, floor: texts.installPlace.floor,
}).map(([key, column]) => [key, fill(texts.gridView.filterColumn, { column })]));
const labels = labelsOf(t);

/** Opens the page with the devices of one world only. The lists of the filters are read when it returns, unless they cannot be read. */
async function openPage(page, start = prefix, texts = t, areListsRead = true) {
  const isRead = (rows) => (response) => response.url().includes(GRID) && (new URL(response.url()).searchParams.get('I') === ALL_ROWS) === rows;
  const loaded = [page.waitForResponse(isRead(false)), ...(areListsRead ? [page.waitForResponse(isRead(true))] : [])];
  await page.goto(`${BASE_URL}/devices`, { waitUntil: 'commit' });
  await Promise.all(loaded);
  await filterGrid(page, texts, texts.devices.fields.title, start, GRID);
}
/** The titles of the shown devices of the test data. */
const shownTitles = async (scope) => (await scope.locator('tr.grid-view-row').evaluateAll((rows) =>
  rows.map((row) => [...row.querySelectorAll('td')].map((cell) => cell.textContent.trim()).find((text) => text.startsWith('PW '))))).filter(Boolean).sort();
const sameTitles = (shown, titles) => json(shown) === json([...titles].sort());
/** The choices of a filter that belong to the test data, in the order of the list. */
const ownOptions = async (scope, label, start = prefix) => (await filterOptionTexts(scope, label)).filter((text) => text.startsWith(start));
/** Changes a filter and answers the condition of the request that follows and the rows it brings. */
async function applied(page, change) {
  const loaded = page.waitForResponse((response) => response.url().includes(GRID) && new URL(response.url()).searchParams.get('I') !== ALL_ROWS);
  await change();
  const response = await loaded;
  await page.waitForTimeout(200);
  return { condition: new URL(response.url()).searchParams.get('C'), titles: await shownTitles(page) };
}

async function listsPart({ page, shot }) {
  await openPage(page);
  check('at first all devices are shown', sameTitles(await shownTitles(page), all), (await shownTitles(page)).join(' | '));
  const isList = async (label) => await filterTrigger(page, label).count() === 1 && await page.getByRole('textbox', { name: label, exact: true }).count() === 0
    && await filterSummary(page, label) === t.gridView.allValues;
  check('the four columns have a list and no text box', (await Promise.all(Object.values(labels).map(isList))).every(Boolean));
  check('each building once', json(await ownOptions(page, labels.building)) === json([world.buildingTitle, hall.title]), (await ownOptions(page, labels.building)).join(' | '));
  check('each floor with its building, from the lowest to the highest', json(await ownOptions(page, labels.floor)) === json(floorLabels), (await ownOptions(page, labels.floor)).join(' | '));
  check('each door with its building, also two doors with one title', json(await ownOptions(page, labels.door)) === json(doorLabels), (await ownOptions(page, labels.door)).join(' | '));

  const types = await filterOptionTexts(page, labels.type);
  const used = new Set((await api(`/api/core/${GRID}?C=&S=&P=1&I=100000`)).rows.map((row) => row.DeviceTypeTitle));
  const unused = deviceTypes.filter(({ title }) => !used.has(title));
  check('the types that the devices have, each once and in order', [boardType.title, world.readerType.title, world.simpleReaderType.title].every((title) => types.includes(title))
    && new Set(types).size === types.length && json(types) === json([...types].sort(new Intl.Collator('fa', { numeric: true, sensitivity: 'base' }).compare)), types.join(' | '));
  check('a type that no device has is not offered', unused.length > 0 && !unused.some(({ title }) => types.includes(title)), `${unused.length} unused`);

  const panel = await openFilter(page, labels.floor);
  const count = await panel.locator('input[type=checkbox]').count();
  const search = panel.getByRole('textbox', { name: t.searchableSelect.search });
  check('a long list has a search box', (await search.count() === 1) === (count >= SEARCH_BOX_FROM), `${count} floors`);
  if (await search.count()) {
    await search.fill(hall.title);
    const found = (await panel.locator('label:has(input[type=checkbox])').allInnerTexts()).map((text) => text.trim());
    check('the name of a building finds its floors', json(found) === json(floorLabels.slice(1)), found.join(' | '));
    await search.fill('هیچ طبقه ای این نام را ندارد');
    check('a search that finds nothing says so', await panel.getByText(t.searchableSelect.noMatch).isVisible());
    await search.fill('');
  }
  await shot('device-filters-floors-fa');
  await closeFilter(page, labels.floor);

  const filteredBy = async (label, ids) => ({ ...await applied(page, () => setFilterValues(page, label, ids)), summary: await filterSummary(page, label) });
  let result = await filteredBy(labels.building, [hall.id]);
  check('building: its devices, also a board and a reader without a floor', sameTitles(result.titles, [top.title, card.title, low.title, plain.title, hallBoard.title])
    && result.summary === chosen(1), `${result.titles.join(' | ')} / ${result.summary}`);
  check('the server gets the id of the building and not its title', result.condition.includes(`BuildingId=${hall.id}¤3`) && !result.condition.includes('BuildingTitle'), result.condition);
  await shot('device-filters-building-fa');
  await filteredBy(labels.type, [world.readerType.id]);
  result = await filteredBy(labels.door, [hallDoor.id]);
  check('three filters together', sameTitles(result.titles, [top.title]) && ['BuildingId=', 'DeviceTypeId=', 'DoorId='].every((part) => result.condition.includes(part)), result.condition);
  result = await applied(page, () => page.getByRole('button', { name: t.gridView.clearFilters, exact: true }).click());
  check('«پاک کردن فیلترها» empties the lists too', (await Promise.all(Object.values(labels).map((label) => filterCount(page, label)))).every((chosen) => chosen === 0));
}

async function choicesPart({ page }) {
  const cases = [
    ['a floor, not the one with the same title in the other building', labels.floor, [second.id], [card.title], 'BuildingFloorId'],
    ['floors of two buildings', labels.floor, [world.floorId, cellar.id], [lobby.readerDeviceTitle, yard.readerDeviceTitle, low.title], 'BuildingFloorId'],
    ['a door, not the one with the same title in the other building', labels.door, [hallDoor.id], [top.title], 'DoorId'],
    ['two doors', labels.door, [lobby.id, hallDoor.id], [lobby.readerDeviceTitle, top.title], 'DoorId'],
    ['a type', labels.type, [world.simpleReaderType.id], [card.title], 'DeviceTypeId'],
    ['two types', labels.type, [boardType.id, world.simpleReaderType.id], [boardTitle, hallBoard.title, card.title], 'DeviceTypeId'],
  ];
  await openPage(page);
  for (const [name, label, ids, titles, property] of cases) {
    const { condition, titles: shown } = await applied(page, () => setFilterValues(page, label, ids));
    const [, sent = ''] = condition.match(new RegExp(`α${property}=([^¤]+)¤3`)) ?? [];
    check(name, sameTitles(shown, titles) && sameIds(sent.split(','), ids) && await filterCount(page, label) === ids.length, `${shown.join(' | ')} / ${condition}`);
    await applied(page, () => setFilterValues(page, label, []));
  }

  await applied(page, () => setFilterValues(page, labels.floor, [world.floorId, cellar.id]));
  const event = page.waitForEvent('download', { timeout: 30000 });
  await page.locator('main').getByRole('button', { name: t.gridView.export.csv, exact: true }).click();
  const lines = readFileSync(await (await event).path(), 'utf8').split('\r\n').filter(Boolean);
  check('the file has the filtered rows, with titles and without ids', lines.length === 4 && [lobby.readerDeviceTitle, yard.readerDeviceTitle, low.title].every((title) => lines.some((line) => line.includes(title)))
    && !lines.join().includes(cellar.id) && lines[0].split(',').length === 9, lines.join(' / '));
  const heading = page.locator('thead tr.grid-view-headings th', { hasText: t.installPlace.building }).getByRole('button').first();
  const sorted = page.waitForRequest((request) => request.url().includes(GRID));
  await heading.click();
  check('the column is still sorted by its title', new URL((await sorted).url()).searchParams.get('S') === 'BuildingTitle¤1');
}

/** The lists follow the devices: a floor that a device gets, and one whose only device is deleted. */
async function changePart({ page, shot }) {
  const { floorId, addReader, addFloor, buildingId, buildingTitle } = desk;
  const attic = await addFloor(12, 'خرپشته');
  const moving = await addReader('ریدر جابجا');
  const atticLabel = `${buildingTitle} · ${attic.title}`;
  await openPage(page, desk.prefix);
  check('a floor without a device is not offered', !(await ownOptions(page, labels.floor, desk.prefix)).includes(atticLabel) && sameIds([(await deviceOf(moving.id)).buildingFloorId], [floorId]));
  await gridRow(page, moving.title).getByRole('button', { name: t.devices.reader.editTitle }).click();
  const dialog = page.getByRole('dialog', { name: `${t.devices.reader.editTitle} - ${moving.title}` });
  await waitForOptions(dialog, '#deviceBuilding', 2);
  await chooseOption(dialog, '#deviceFloor', { value: attic.id });
  const areAllRows = (response) => response.url().includes(GRID) && new URL(response.url()).searchParams.get('I') === ALL_ROWS;
  const read = page.waitForResponse(areAllRows);
  await dialog.locator('button[type=submit]').click();
  await dialog.waitFor({ state: 'detached' });
  await read;
  await page.waitForTimeout(200);
  check('after a save its new floor is offered', json((await ownOptions(page, labels.floor, desk.prefix)).slice(-1)) === json([atticLabel]), (await ownOptions(page, labels.floor, desk.prefix)).join(' | '));

  let result = await applied(page, () => setFilterValues(page, labels.floor, [attic.id]));
  check('and finds the device', sameTitles(result.titles, [moving.title]) && await filterSummary(page, labels.floor) === chosen(1));
  await gridRow(page, moving.title).getByRole('button', { name: t.common.delete }).click();
  const confirm = page.getByRole('dialog').last();
  await confirm.getByText(fill(t.devices.deleteConfirm, { title: moving.title })).waitFor();
  const readAgain = page.waitForResponse(areAllRows);
  await confirm.getByRole('button', { name: t.common.delete }).click();
  await page.getByText(t.devices.empty).waitFor();
  await readAgain;
  await page.waitForTimeout(200);
  check('a chosen floor that is not offered any more still says that the grid is filtered', !(await ownOptions(page, labels.floor, desk.prefix)).includes(atticLabel)
    && await filterCount(page, labels.floor) === 1 && await filterSummary(page, labels.floor) === chosen(1), await filterSummary(page, labels.floor));
  await shot('device-filters-missing-choice-fa');
  result = await applied(page, () => clearFilter(page, labels.floor));
  check('and can be cleared', sameTitles(result.titles, [desk.boardTitle, desk.lobby.readerDeviceTitle, desk.yard.readerDeviceTitle]) && await filterSummary(page, labels.floor) === t.gridView.allValues, result.titles.join(' | '));
  check('the deleted reader leaves its building in the list', (await ownOptions(page, labels.building, desk.prefix)).includes(buildingTitle) && Boolean(buildingId));

  await page.route((url) => url.pathname.endsWith(GRID) && url.searchParams.get('I') === ALL_ROWS, (route) => route.abort());
  await openPage(page, desk.prefix, t, false);
  const panel = await openFilter(page, labels.building);
  check('lists that cannot be read are empty, and the grid still has its rows', await panel.getByText(t.gridView.noOptions).isVisible() && await panel.locator('input[type=checkbox]').count() === 0
    && (await shownTitles(page)).length === 3);
  await closeFilter(page, labels.building);
}

/** The reader picker has the same columns. Its rows are in the browser, and its lists offer what the listed readers have. */
async function pickerPart({ page, shot }) {
  await page.goto(`${BASE_URL}/doors`, { waitUntil: 'commit' });
  await page.getByRole('button', { name: t.buildingDoors.addButton }).click();
  const dialog = page.getByRole('dialog', { name: t.buildingDoors.addTitle });
  await formReady(dialog);
  const reader = dialog.locator('#doorReader');
  const picker = await openPicker(reader, t.buildingDoors.fields.readerDevice);
  const requests = [];
  page.on('request', (request) => { if (request.url().includes('GridView')) requests.push(request.url()); });
  check('free readers: only their floors are offered', json(await ownOptions(picker, labels.floor)) === json(floorLabels.slice(1, 3)), (await ownOptions(picker, labels.floor)).join(' | '));
  const doors = await openFilter(picker, labels.door);
  check('and none of their doors, because they have none: the list says so', await doors.locator('input[type=checkbox]').count() === 0 && await doors.getByText(t.gridView.noOptions).isVisible());
  await closeFilter(picker, labels.door);
  check('no board and no type of a board', !(await filterOptionTexts(picker, labels.type)).includes(boardType.title));
  await selectableOnly(picker, t).uncheck();
  check('all readers: their floors and doors', json(await ownOptions(picker, labels.floor)) === json(floorLabels) && json(await ownOptions(picker, labels.door)) === json(doorLabels),
    `${(await ownOptions(picker, labels.floor)).join(' | ')} / ${(await ownOptions(picker, labels.door)).join(' | ')}`);

  const filteredBy = async (label, ids) => {
    await setFilterValues(picker, label, ids);
    await page.waitForTimeout(700);
    return shownTitles(picker);
  };
  check('a door finds its reader', sameTitles(await filteredBy(labels.door, [hallDoor.id]), [top.title]), (await shownTitles(picker)).join(' | '));
  await shot('device-filters-picker-fa');
  await filteredBy(labels.door, []);
  check('a building and a type', sameTitles((await filteredBy(labels.building, [hall.id]), await filteredBy(labels.type, [world.readerType.id])), [top.title, low.title, plain.title]), (await shownTitles(picker)).join(' | '));
  check('a floor besides them', sameTitles(await filteredBy(labels.floor, [cellar.id]), [low.title]), (await shownTitles(picker)).join(' | '));
  check('the browser filters by itself', requests.length === 0, requests.join(' | '));
  await gridRow(picker, low.title).locator('input.grid-view-checkbox').check();
  await confirmPicker(picker, t);
  check('and the found reader is chosen', await pickerText(reader) === `${low.title} ${hall.title} · ${cellar.title}`, await pickerText(reader));
}

async function viewOnlyPart({ page }) {
  await openPage(page);
  const { titles } = await applied(page, () => setFilterValues(page, labels.floor, [second.id]));
  check('view-only: the lists work and there are no buttons', sameTitles(titles, [card.title]) && await gridRow(page, card.title).getByRole('button').count() === 0, titles.join(' | '));
}

const languagePart = (language, locale, colorScheme, width) => browserPart(results, `${language} ${colorScheme} ${width}`, async ({ page, shot }) => {
  const texts = locales[language];
  const { floor } = labelsOf(texts);
  await openPage(page, prefix, texts);
  // On a phone the side menu takes half of the screen, and the column of the buttons covers the rest of the grid.
  if (width < 640) await page.locator('button[aria-controls="dashboard-side-menu"][aria-expanded="true"]').click();
  check(`${language} ${width}: the same floors in the same order`, json(await ownOptions(page, floor)) === json(floorLabels), (await ownOptions(page, floor)).join(' | '));
  const panel = await openFilter(page, floor);
  const box = await panel.boundingBox();
  check(`${language} ${width}: the list stays on the screen`, box.x >= 0 && box.x + box.width <= width + 1 && await fitsSideways(panel) && await fitsSideways(page.locator('html')), json(box));
  await shot(`device-filters-${language}-${colorScheme}-${width}`);
  await closeFilter(page, floor);
}, { language, locale, colorScheme, width });

try {
  await Promise.all([
    browserPart(results, 'the lists', listsPart), browserPart(results, 'the choices', choicesPart),
    browserPart(results, 'devices that change', changePart), browserPart(results, 'the reader picker', pickerPart),
  ]);
  await Promise.all([
    languagePart('en', 'en-US', 'dark', 1440), languagePart('ar', 'ar-SA', 'light', 390),
    ...(process.env.GUARDIAN_UI_VIEW_USER
      ? [browserPart(results, 'a view-only user', viewOnlyPart, { user: process.env.GUARDIAN_UI_VIEW_USER, password: process.env.GUARDIAN_UI_VIEW_PASSWORD })] : []),
  ]);
} finally {
  // One after the other: two that delete devices at the same time can block each other in the database.
  await world.cleanup();
  await desk.cleanup();
}
finish();
