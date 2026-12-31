// Live check of the page «دستگاه‌ها» (/devices, pages/DevicesPage) and of the page of one device (pages/DeviceDetailPage): boards and
// readers are added, edited and deleted here, each in its own form (components/DeviceFormDialog) with its place (building and floor) and
// its settings; of a saved one the number, the type and the building never change, but its floor does. A reader names the door that has
// chosen it, and is not deleted while one has.
// The parts run at the same time. Test data: access-world.mjs (made and deleted through the API), once for the parts that only read («PW
// Devices») and once for those that change something («PW Boards»).
// Needs GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD (admin), GUARDIAN_API_URL and GUARDIAN_UI_URL; optional: GUARDIAN_UI_VIEW_USER /
// GUARDIAN_UI_VIEW_PASSWORD (view-only). node tools/ui-check/devices-page.mjs
import { BASE_URL, browserPart } from './session.mjs';
import { createResults, createWorld, fill, filterGrid, fitsSideways, gridRow, locales, openTab, sameIds, selectedTab } from './access-world.mjs';
import { setFilterValues } from './multiselect-filter-helpers.mjs';
import { chooseOption, isValid, optionTexts, selectedLabel, selectedValue, waitForOptions } from './searchable-select.mjs';

const results = createResults();
const { check, finish } = results;
const [world, desk] = await Promise.all([createWorld('Devices'), createWorld('Boards')]);
const { api, prefix, boardId, boardTitle, lobby, yard } = world;
const GRID = 'Device/GridViewData';
const t = locales.fa;
const v = t.devices;
const place = t.installPlace;
const free = await world.addReader('ریدر آزاد');
const otherBuilding = await desk.addBuilding('برج دو');
const otherFloor = await desk.addFloor(1, 'طبقه دوم برج دو', otherBuilding.id);
const parking = await desk.addParking('پارکینگ');
const camera = await desk.addCamera('پلاک خوان');
const gate = await desk.addDoor(3, 'درب راهبند', { doorUsage: 3, parkingId: parking.id, readerCameraId: camera.id });
const deviceOf = async (id) => (await api('/api/core/Device/GetFullInfoByIds', { ids: [id] }))[0];
const rowOf = async (title) => (await api(`/api/core/${GRID}?C=&S=&P=1&I=100000`)).rows.find((row) => row.Title === title);
const settingsOf = (device) => JSON.parse(device.deviceSettingInJson || '{}');

/** Opens the page with the devices of one world only. */
async function openPage(page, { prefix: start }, texts = t) {
  const loaded = page.waitForResponse((response) => response.url().includes(GRID));
  await page.goto(`${BASE_URL}/devices`, { waitUntil: 'commit' });
  await loaded;
  await filterGrid(page, texts, texts.devices.fields.title, start, GRID);
}
const shownTitles = async (page) => (await page.locator('tr.grid-view-row').evaluateAll((rows, start) =>
  rows.map((row) => [...row.querySelectorAll('td')].map((cell) => cell.textContent.trim()).find((text) => text.startsWith(start))), prefix)).sort();
const sameTitles = (shown, titles) => JSON.stringify(shown) === JSON.stringify([...titles].sort());
const buttonsOf = (page, title) => gridRow(page, title).getByRole('button').evaluateAll((buttons) => buttons.map((button) => button.getAttribute('aria-label')));
const tile = (dialog, key) => dialog.locator('label', { hasText: v.settings[key] }).locator('input');
const submit = (dialog) => dialog.locator('button[type=submit]').click();
async function save(page, dialog) {
  const answered = page.waitForResponse((response) => response.url().includes('/api/core/Device/Save/'));
  await submit(dialog);
  const response = await answered;
  if (response.status() === 200) await dialog.waitFor({ state: 'detached' });
  return response.status();
}
async function openAdd(page, kind) {
  await page.getByRole('button', { name: v[kind].addTitle, exact: true }).click();
  const dialog = page.getByRole('dialog', { name: v[kind].addTitle });
  await waitForOptions(dialog, '#deviceType', 1);
  await waitForOptions(dialog, '#deviceBuilding', 2);
  check(`${v[kind].addTitle}: says beforehand what is fixed later`, await dialog.getByText(v.fixedAfterSaveHint).isVisible()
    && await dialog.getByText(v.errors['type-or-building-cannot-change']).count() === 0 && await dialog.locator('#deviceBuilding').isEnabled());
  return dialog;
}
async function openEdit(page, kind, title) {
  await gridRow(page, title).getByRole('button', { name: v[kind].editTitle }).click();
  const dialog = page.getByRole('dialog', { name: `${v[kind].editTitle} - ${title}` });
  await waitForOptions(dialog, '#deviceType', 1);
  await waitForOptions(dialog, '#deviceBuilding', 2);
  return dialog;
}
/** The number, the type and the building of a saved device are shown, but nobody can change them. The form says what to do instead. */
const hasFixedIdentity = async (dialog, type, building) => await dialog.locator('#deviceNumber').isDisabled()
  && await dialog.locator('#deviceType').isDisabled() && await selectedLabel(dialog, '#deviceType') === type
  && await dialog.locator('#deviceBuilding').isDisabled() && await selectedLabel(dialog, '#deviceBuilding') === building
  && await dialog.getByText(v.errors['type-or-building-cannot-change']).isVisible() && await dialog.getByText(v.fixedAfterSaveHint, { exact: true }).count() === 0;
/** Asks to delete a device; the answer is in the dialog. */
async function askDelete(page, title) {
  await gridRow(page, title).getByRole('button', { name: t.common.delete }).click();
  const confirm = page.getByRole('dialog').last();
  await confirm.getByText(fill(v.deleteConfirm, { title })).waitFor();
  await confirm.getByRole('button', { name: t.common.delete }).click();
  return confirm;
}

async function gridPart({ page, shot }) {
  await openPage(page, world);
  const cells = async (title) => (await gridRow(page, title).locator('td').allInnerTexts()).map((text) => text.trim());
  check('a board, the readers of its doors and a reader without a door', sameTitles(await shownTitles(page), [boardTitle, lobby.readerDeviceTitle, yard.readerDeviceTitle, free.title]), (await shownTitles(page)).join(' | '));
  const headers = (await page.locator('thead tr.grid-view-headings th').allInnerTexts()).map((text) => text.trim());
  const [doorColumn, buildingColumn, floorColumn] = [v.fields.door, place.building, place.floor].map((title) => headers.findIndex((text) => text.startsWith(title)));
  check('a reader names its door', (await cells(lobby.readerDeviceTitle))[doorColumn] === lobby.title && (await cells(free.title))[doorColumn] === '—' && (await cells(boardTitle))[doorColumn] === '—');
  check('each device has its building and its floor', (await cells(free.title))[buildingColumn] === world.buildingTitle && (await cells(free.title))[floorColumn] === world.floorTitle
    && (await cells(boardTitle))[buildingColumn] === world.buildingTitle && (await cells(boardTitle))[floorColumn] === '—', headers.join(' | '));
  check('a board and a reader can both be edited and deleted', JSON.stringify(await buttonsOf(page, boardTitle)) === JSON.stringify([v.board.editTitle, t.common.delete])
    && JSON.stringify(await buttonsOf(page, free.title)) === JSON.stringify([v.reader.editTitle, t.common.delete]), `${await buttonsOf(page, boardTitle)} / ${await buttonsOf(page, free.title)}`);
  check('each has its own add button, and the page says where a reader is chosen', await page.getByRole('button', { name: v.board.addTitle, exact: true }).isVisible()
    && await page.getByRole('button', { name: v.reader.addTitle, exact: true }).isVisible() && await page.getByText(v.readersHint).isVisible());
  await shot('devices-page-fa');

  const producerFilter = fill(t.gridView.filterColumn, { column: v.fields.producer });
  let loaded = page.waitForResponse((response) => response.url().includes(GRID));
  await setFilterValues(page, producerFilter, [16]);
  await loaded;
  await gridRow(page, free.title).waitFor({ state: 'detached' });
  check('the producer filters the rows', sameTitles(await shownTitles(page), [boardTitle]));
  loaded = page.waitForResponse((response) => response.url().includes(GRID));
  await setFilterValues(page, producerFilter, []);
  await loaded;
  for (const [column, text, titles] of [[v.fields.door, yard.title, [yard.readerDeviceTitle]], [place.floor, world.floorTitle, [lobby.readerDeviceTitle, yard.readerDeviceTitle, free.title]], [place.building, otherBuilding.title, []]]) {
    await filterGrid(page, t, column, text, GRID);
    if (titles.length === 0) await page.getByText(v.empty).waitFor();
    check(`text of «${column}»`, titles.length === 0 ? await gridRow(page, free.title).count() === 0 : sameTitles(await shownTitles(page), titles));
    await filterGrid(page, t, column, '', GRID);
  }
}

async function detailPart({ page, shot }) {
  const text = async (key) => page.locator(`section[aria-labelledby=device-section-${key}]`).innerText();
  await openPage(page, world);
  await gridRow(page, lobby.readerDeviceTitle).locator('td').first().click();
  await page.waitForURL('**/devices/*');
  await page.locator('#device-section-identity').waitFor();
  check('the page of a reader: its door, place and connection', [`${v.fields.door}\\s*${lobby.title}`, `${place.building}\\s*${world.buildingTitle}`, `${place.floor}\\s*${world.floorTitle}`].every((part, _, all) => all.length === 3 && part)
    && new RegExp(`${v.fields.door}\\s*${lobby.title}`).test(await text('identity')) && new RegExp(`${place.floor}\\s*${world.floorTitle}`).test(await text('identity')) && (await text('connection')).includes(v.connectionModes[1]), await text('identity'));
  check('no doors and no commands of a board', await page.getByRole('button', { name: t.buildingDoors.addButton }).count() === 0 && await page.getByRole('button', { name: t.boardDesigner.title }).count() === 0
    && await page.getByText(v.detail.withoutDoor).count() === 0);
  await shot('device-detail-reader');
  await page.getByRole('button', { name: v.reader.editTitle }).click();
  let dialog = page.getByRole('dialog', { name: `${v.reader.editTitle} - ${lobby.readerDeviceTitle}` });
  await waitForOptions(dialog, '#deviceType', 1);
  await openTab(dialog, v.sections.configuration);
  await tile(dialog, 'isMasterDevice').check();
  await save(page, dialog);
  await page.locator('section', { hasText: v.settings.isMasterDevice }).last().waitFor();
  await page.waitForFunction(([label, yes]) => new RegExp(`${label}\\s*${yes}`).test(document.querySelector('section[aria-labelledby=device-section-configuration]')?.innerText ?? ''), [v.settings.isMasterDevice, t.common.yes]);
  check('its edit is its own form, and the page shows the change', settingsOf(await deviceOf(lobby.readerDeviceId)).IsMasterDevice === true && sameIds([(await deviceOf(lobby.readerDeviceId)).doorId], [lobby.id]));

  await page.goto(`${BASE_URL}/devices/${free.id}`, { waitUntil: 'commit' });
  await page.getByText(v.detail.withoutDoor).waitFor();
  check('a reader without a door says where it is chosen', new RegExp(`${v.fields.door}\\s*—`).test(await text('identity')), await text('identity'));
  await shot('device-detail-reader-without-door');

  await page.goto(`${BASE_URL}/devices/${boardId}`, { waitUntil: 'commit' });
  await page.locator('tbody tr', { hasText: lobby.title }).waitFor();
  const rows = await page.locator('tbody tr').allInnerTexts();
  check('the page of a board: its doors with direction, usage and reader', rows.length === 2 && rows.some((row) => [lobby.title, t.buildingDoors.ioTypes[1], t.buildingDoors.usages[1], lobby.readerDeviceTitle].every((part) => row.includes(part))), rows.join(' | '));
  check('in the order of their numbers, with its designer', JSON.stringify(await page.locator('tbody tr td:first-child').allInnerTexts()) === JSON.stringify(['1', '2'])
    && await page.getByRole('button', { name: t.boardDesigner.title }).isVisible());
  await shot('device-detail-board');
  await page.getByRole('button', { name: v.board.editTitle }).click();
  dialog = page.getByRole('dialog', { name: `${v.board.editTitle} - ${boardTitle}` });
  await waitForOptions(dialog, '#deviceType', 1);
  check('its edit is the form of the board', (await selectedLabel(dialog, '#deviceType')).includes('Guardian'));
}

async function boardFormPart({ page, shot }) {
  const title = `${desk.prefix} برد تازه`;
  await openPage(page, desk);
  let dialog = await openAdd(page, 'board');
  check('three tabs', JSON.stringify(await dialog.getByRole('tab').allInnerTexts()) === JSON.stringify([v.sections.identity, v.sections.connection, v.sections.configuration]));
  check('only boards are offered', (await optionTexts(dialog, '#deviceType')).every((type) => type.includes('Guardian')), (await optionTexts(dialog, '#deviceType')).join(' | '));
  await page.waitForFunction(() => Number(document.querySelector('#deviceNumber')?.value) > 0);
  await openTab(dialog, v.sections.configuration);
  check('the settings wait for the type', await dialog.getByText(v.chooseTypeForSettings).isVisible());
  await openTab(dialog, v.sections.identity);
  await dialog.locator('#deviceTitle').fill(title);
  await chooseOption(dialog, '#deviceType', { value: (await deviceOf(desk.boardId)).deviceTypeId });
  check('a new board has no place yet, and no floor without a building', await selectedValue(dialog, '#deviceBuilding') === '' && await dialog.locator('#deviceFloor').isDisabled());
  await openTab(dialog, v.sections.connection);
  await dialog.locator('#deviceIp').fill('10.95.0.1');
  let isSent = false;
  page.on('request', (request) => { isSent ||= request.url().includes('/Device/Save/'); });
  await submit(dialog);
  await page.waitForTimeout(300);
  check('without a building nothing is sent', !isSent && !await isValid(dialog, '#deviceBuilding') && await selectedTab(dialog) === v.sections.identity);
  await chooseOption(dialog, '#deviceBuilding', { value: desk.buildingId });
  await chooseOption(dialog, '#deviceFloor', { value: desk.floorId });
  await chooseOption(dialog, '#deviceBuilding', { value: otherBuilding.id });
  check('another building takes the floor away and offers its own', await selectedValue(dialog, '#deviceFloor') === '' && JSON.stringify(await optionTexts(dialog, '#deviceFloor')) === JSON.stringify([otherFloor.title]));
  await chooseOption(dialog, '#deviceFloor', { value: otherFloor.id });
  await shot('devices-page-board-place');
  await openTab(dialog, v.sections.configuration);
  const labels = (await dialog.locator('[role=tabpanel]:not([hidden]) label:has(input[type=checkbox])').allInnerTexts()).map((label) => label.trim());
  check('the settings of a board, without those of a reader', JSON.stringify(labels) === JSON.stringify(['isAutomaticDataCollectActive', 'dontSaveAttendance', 'dontSaveInvalidAttendance', 'dontSaveEvents', 'isHookActive', 'useHttps']
    .map((key) => v.settings[key])), labels.join(' | '));
  await tile(dialog, 'isAutomaticDataCollectActive').check();
  await tile(dialog, 'useHttps').check();
  await shot('devices-page-board-settings');
  check('a board is added', await save(page, dialog) === 200);
  await gridRow(page, title).waitFor();
  let device = await deviceOf((await rowOf(title)).Id);
  check('with its settings', settingsOf(device).IsAutomaticDataCollectActive === true && settingsOf(device).GuardianControllerDeviceSettings?.UseHttps === true && !settingsOf(device).DontSaveAttendance, device.deviceSettingInJson);
  check('and its place', sameIds([device.buildingId, device.buildingFloorId], [otherBuilding.id, otherFloor.id]) && (await gridRow(page, title).innerText()).includes(otherFloor.title), JSON.stringify(device));

  await api('/api/core/Device/Save/1', { ...device, deviceSettingInJson: JSON.stringify({ ...settingsOf(device), DeviceNote: 'keep me' }) });
  await openPage(page, desk);
  dialog = await openEdit(page, 'board', title);
  check('the number, the type and the building of a saved board cannot change', await hasFixedIdentity(dialog, device.deviceTypeTitle, otherBuilding.title));
  check('its floor is shown and can change', await selectedLabel(dialog, '#deviceFloor') === otherFloor.title && await dialog.locator('#deviceFloor').isEnabled());
  await shot('devices-page-board-edit');
  await chooseOption(dialog, '#deviceFloor', { value: '' });
  await openTab(dialog, v.sections.configuration);
  check('the saved settings are shown', await tile(dialog, 'isAutomaticDataCollectActive').isChecked() && await tile(dialog, 'useHttps').isChecked() && !await tile(dialog, 'dontSaveEvents').isChecked());
  await tile(dialog, 'useHttps').uncheck();
  await tile(dialog, 'dontSaveEvents').check();
  await openTab(dialog, v.sections.connection);
  await dialog.locator('#deviceIp').fill('10.95.0.300');
  await submit(dialog);
  await dialog.getByText(v.errors['ip-invalid']).waitFor();
  check('a wrong address is named on its tab', await selectedTab(dialog) === v.sections.connection);
  await dialog.locator('#deviceIp').fill('10.95.0.30');
  await save(page, dialog);
  device = await deviceOf(device.id);
  const saved = settingsOf(device);
  check('changed; a setting that the form does not know stays', device.deviceIp === '10.95.0.30' && saved.IsAutomaticDataCollectActive === true && saved.GuardianControllerDeviceSettings.UseHttps === false
    && saved.DontSaveEvents === true && saved.DeviceNote === 'keep me', JSON.stringify(saved));
  check('without a floor, in the same building', sameIds([device.buildingId], [otherBuilding.id]) && device.buildingFloorId === null, JSON.stringify(device));

  let confirm = await askDelete(page, desk.boardTitle);
  await confirm.getByText(v.errors['in-use']).or(confirm.getByText(v.errors['has-doors-or-ports'])).waitFor();
  check('a board with doors stays and the dialog says why', Boolean(await deviceOf(desk.boardId)), await confirm.innerText());
  await shot('devices-page-delete-refused');
  await confirm.getByRole('button', { name: t.common.cancel }).click();
  confirm = await askDelete(page, title);
  await gridRow(page, title).waitFor({ state: 'detached' });
  check('a free board is deleted', !await rowOf(title));
}

async function readerFormPart({ page, shot }) {
  const title = `${desk.prefix} ریدر تازه`;
  await openPage(page, desk);
  let dialog = await openAdd(page, 'reader');
  const types = await optionTexts(dialog, '#deviceType');
  check('only readers are offered', types.length > 0 && types.every((type) => !type.includes('Guardian')), types.join(' | '));
  await page.waitForFunction(() => Number(document.querySelector('#deviceNumber')?.value) > 0);
  const freeNumber = await dialog.locator('#deviceNumber').inputValue();
  await dialog.locator('#deviceTitle').fill(title);
  await chooseOption(dialog, '#deviceType', { value: desk.readerType.id });
  await chooseOption(dialog, '#deviceBuilding', { value: desk.buildingId });
  await openTab(dialog, v.sections.connection);
  await dialog.locator('#deviceIp').fill('10.95.1.1');
  await openTab(dialog, v.sections.configuration);
  check('a reader has the settings of its producer', await tile(dialog, 'isMasterDevice').isVisible() && await tile(dialog, 'useHttps').count() === 0);
  await shot('devices-page-reader-settings');
  await openTab(dialog, v.sections.identity);
  await dialog.locator('#deviceNumber').fill(String((await deviceOf(desk.boardId)).deviceNumber));
  const refused = await save(page, dialog);
  await dialog.getByText(v.errors['device-number-already-exists']).waitFor();
  check('a used number is refused', refused === 500 && await selectedTab(dialog) === v.sections.identity);
  await dialog.locator('#deviceNumber').fill(String(Number(freeNumber) + 500));
  await shot('devices-page-reader-add');
  check('a reader is added', await save(page, dialog) === 200);
  await gridRow(page, title).waitFor();
  let device = await deviceOf((await rowOf(title)).Id);
  check('it has no door yet', device.doorId === null && sameIds([device.buildingId], [desk.buildingId]) && device.buildingFloorId === null, JSON.stringify(device));

  dialog = await openEdit(page, 'reader', title);
  check('the number, the type and the building of a saved reader cannot change', await hasFixedIdentity(dialog, desk.readerType.title, desk.buildingTitle));
  await shot('devices-page-reader-edit');
  await chooseOption(dialog, '#deviceFloor', { value: desk.floorId });
  await dialog.locator('#deviceSerialNumber').fill(`${desk.prefix}-SN`);
  await save(page, dialog);
  device = await deviceOf(device.id);
  check('its floor and its other fields change', device.serialNumber === `${desk.prefix}-SN` && sameIds([device.buildingId, device.buildingFloorId], [desk.buildingId, desk.floorId]), JSON.stringify(device));

  // The reader and the plate camera of a door stay on one floor: the camera goes first.
  dialog = await openEdit(page, 'reader', gate.readerDeviceTitle);
  await chooseOption(dialog, '#deviceFloor', { value: '' });
  await save(page, dialog);
  await dialog.getByText(v.errors['not-in-place-of-camera']).waitFor();
  check('a reader does not leave the floor of the camera of its door', sameIds([(await deviceOf(gate.readerDeviceId)).buildingFloorId], [desk.floorId]) && await selectedTab(dialog) === v.sections.identity);
  await shot('devices-page-reader-camera');
  await api('/api/core/Camera/Save/1', { ...await api(`/api/core/Camera/GetById/${camera.id}`), buildingFloorId: null });
  check('it follows a camera that has changed its floor', await save(page, dialog) === 200 && (await deviceOf(gate.readerDeviceId)).buildingFloorId === null);

  let confirm = await askDelete(page, gate.readerDeviceTitle);
  await confirm.getByText(fill(v.readerOfDoor, { door: gate.title })).waitFor();
  check('a reader that a door has is not deleted, and the dialog names the door', Boolean(await deviceOf(gate.readerDeviceId)));
  await shot('devices-page-reader-delete-refused');
  await confirm.getByRole('button', { name: t.common.cancel }).click();
  confirm = await askDelete(page, title);
  await gridRow(page, title).waitFor({ state: 'detached' });
  check('a free reader is deleted', !await rowOf(title));
}

async function viewOnlyPart({ page, shot }) {
  await openPage(page, world);
  check('view-only: rows without buttons, and no add buttons', (await buttonsOf(page, boardTitle)).length === 0 && (await buttonsOf(page, free.title)).length === 0
    && await page.getByRole('button', { name: v.board.addTitle }).count() + await page.getByRole('button', { name: v.reader.addTitle }).count() === 0);
  await page.goto(`${BASE_URL}/devices/${boardId}`, { waitUntil: 'commit' });
  const row = page.locator('tbody tr', { hasText: lobby.title });
  await row.waitFor();
  check('view-only: the page of a board without buttons that write', await row.getByRole('button').count() === 0
    && await page.getByRole('button', { name: v.board.editTitle }).count() === 0 && await page.getByRole('button', { name: t.buildingDoors.addButton }).count() === 0);
  await shot('device-detail-view-only');
}

const languagePart = (language, locale, colorScheme, width) => browserPart(results, `${language} ${colorScheme} ${width}`, async ({ page, shot }) => {
  await openPage(page, world, locales[language]);
  check(`${language} ${width}: the page fits`, await page.getByText(locales[language].devices.readersHint).isVisible() && await fitsSideways(page.locator('html')));
  await shot(`devices-page-${language}-${colorScheme}-${width}`);
  await page.goto(`${BASE_URL}/devices/${boardId}`, { waitUntil: 'commit' });
  await page.locator('tbody tr', { hasText: lobby.title }).waitFor();
  check(`${language} ${width}: the page of a board fits`, await fitsSideways(page.locator('html')));
  await shot(`device-detail-${language}-${colorScheme}-${width}`);
}, { language, locale, colorScheme, width });

try {
  await Promise.all([
    browserPart(results, 'the grid', gridPart), browserPart(results, 'the page of a device', detailPart),
    browserPart(results, 'the form of a board', boardFormPart), browserPart(results, 'the form of a reader', readerFormPart),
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
