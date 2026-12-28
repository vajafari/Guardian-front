// Live check of the page «دستگاه‌ها» (/devices, pages/DevicesPage) and of the page of one device (pages/DeviceDetailPage): a board is
// added, edited and deleted here with its place (building and floor) and its settings; a reader is shown with its door and is edited in
// the form of that door.
// Test data: access-world.mjs (made and deleted through the API).
// Needs GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD (admin), GUARDIAN_API_URL and GUARDIAN_UI_URL; optional: GUARDIAN_UI_VIEW_USER /
// GUARDIAN_UI_VIEW_PASSWORD (view-only). node tools/ui-check/devices-page.mjs
import { BASE_URL, openSession } from './session.mjs';
import { createResults, createWorld, filterGrid, fill, fitsSideways, gridRow, locales, openTab, sameIds, selectedTab } from './access-world.mjs';
import { setFilterValues } from './multiselect-filter-helpers.mjs';
import { chooseOption, isValid, optionTexts, selectedLabel, selectedValue, waitForOptions } from './searchable-select.mjs';

const { check, section, finish } = createResults();
const world = await createWorld('Devices');
const { api, prefix, boardId, boardTitle, lobby, yard } = world;
const GRID = 'Device/GridViewData';
const t = locales.fa;
const v = t.devices;
const readerTitle = `${prefix} ریدر درب لابی`;
const newBoard = `${prefix} برد تازه`;
const place = t.installPlace;
const otherBuilding = await world.addBuilding('برج دو');
const otherFloor = await world.addFloor(1, 'طبقه دوم برج دو', otherBuilding.id);
const deviceOf = async (id) => (await api('/api/core/Device/GetFullInfoByIds', { ids: [id] }))[0];
const rowOf = async (title) => (await api(`/api/core/${GRID}?C=&S=&P=1&I=100000`)).rows.find((row) => row.Title === title);
const settingsOf = (device) => JSON.parse(device.deviceSettingInJson || '{}');

async function openPage(page) {
  const loaded = page.waitForResponse((response) => response.url().includes(GRID));
  await page.goto(`${BASE_URL}/devices`, { waitUntil: 'commit' });
  await loaded;
}
const onlyOwn = (page, texts = t) => filterGrid(page, texts, texts.devices.fields.title, prefix, GRID);
const shownTitles = async (page) => (await page.locator('tr.grid-view-row').evaluateAll((rows, start) =>
  rows.map((row) => [...row.querySelectorAll('td')].map((cell) => cell.textContent.trim()).find((text) => text.startsWith(start))), prefix)).sort();
const sameTitles = (shown, titles) => JSON.stringify(shown) === JSON.stringify([...titles].sort());
const buttonsOf = (page, title) => gridRow(page, title).getByRole('button').evaluateAll((buttons) => buttons.map((button) => button.getAttribute('aria-label')));
const isReady = (dialog) => dialog.locator('[role=tabpanel][aria-busy=true]').first().waitFor({ state: 'detached' });
const tile = (dialog, key) => dialog.locator('label', { hasText: v.settings[key] }).locator('input');
async function save(page, dialog, path = '/api/core/Device/Save/') {
  const answered = page.waitForResponse((response) => response.url().includes(path));
  await dialog.locator('button[type=submit]').click();
  const response = await answered;
  if (response.status() === 200) await dialog.waitFor({ state: 'detached' });
  return response.status();
}

try {
  const { page, shot, close } = await openSession();
  page.setDefaultTimeout(8000);
  const pageErrors = [];
  page.on('pageerror', (problem) => pageErrors.push(problem.message));

  await section('grid', async () => {
    await openPage(page);
    await onlyOwn(page);
    check('a board and the readers of its doors', sameTitles(await shownTitles(page), [boardTitle, readerTitle, `${prefix} ریدر درب حیاط`]), (await shownTitles(page)).join(' | '));
    const cells = async (title) => (await gridRow(page, title).locator('td').allInnerTexts()).map((text) => text.trim());
    check('a reader names its door', (await cells(readerTitle)).includes(lobby.title) && (await cells(boardTitle)).includes('—'), (await cells(readerTitle)).join(' | '));
    const headers = (await page.locator('thead tr.grid-view-headings th').allInnerTexts()).map((text) => text.trim());
    const [buildingColumn, floorColumn] = [place.building, place.floor].map((title) => headers.findIndex((text) => text.startsWith(title)));
    check('each device has its building and its floor', (await cells(readerTitle))[buildingColumn] === world.buildingTitle && (await cells(readerTitle))[floorColumn] === world.floorTitle
      && (await cells(boardTitle))[buildingColumn] === world.buildingTitle && (await cells(boardTitle))[floorColumn] === '—' && !headers.some((text) => text.includes('منطقه')), headers.join(' | '));
    check('a board can be edited and deleted, a reader only edited', JSON.stringify(await buttonsOf(page, boardTitle)) === JSON.stringify([v.board.editTitle, t.common.delete])
      && JSON.stringify(await buttonsOf(page, readerTitle)) === JSON.stringify([v.reader.editTitle]), `${await buttonsOf(page, boardTitle)} / ${await buttonsOf(page, readerTitle)}`);
    check('where a reader is defined is said', await page.getByText(v.readersHint).isVisible());
    await shot('devices-page-fa');

    const producerFilter = fill(t.gridView.filterColumn, { column: v.fields.producer });
    let loaded = page.waitForResponse((response) => response.url().includes(GRID));
    await setFilterValues(page, producerFilter, [16]);
    await loaded;
    await gridRow(page, readerTitle).waitFor({ state: 'detached' });
    check('the producer filters the rows', sameTitles(await shownTitles(page), [boardTitle]));
    loaded = page.waitForResponse((response) => response.url().includes(GRID));
    await setFilterValues(page, producerFilter, []);
    await loaded;
    await filterGrid(page, t, v.fields.door, yard.title, GRID);
    check('the door filters the rows', sameTitles(await shownTitles(page), [`${prefix} ریدر درب حیاط`]), (await shownTitles(page)).join(' | '));
    await filterGrid(page, t, v.fields.door, '', GRID);
    await filterGrid(page, t, place.floor, world.floorTitle, GRID);
    check('the floor filters the rows', sameTitles(await shownTitles(page), [readerTitle, `${prefix} ریدر درب حیاط`]), (await shownTitles(page)).join(' | '));
    await filterGrid(page, t, place.floor, '', GRID);
    await filterGrid(page, t, place.building, otherBuilding.title, GRID);
    check('the building filters the rows', await page.locator('tr.grid-view-row').count() === 0);
    await filterGrid(page, t, place.building, '', GRID);
  });

  await section('add a board', async () => {
    await page.getByRole('button', { name: v.addButton }).click();
    const dialog = page.getByRole('dialog', { name: v.board.addTitle });
    check('three tabs', JSON.stringify(await dialog.getByRole('tab').allInnerTexts()) === JSON.stringify([v.sections.identity, v.sections.connection, v.sections.configuration]));
    await waitForOptions(dialog, '#deviceType', 1);
    check('only boards are offered', (await optionTexts(dialog, '#deviceType')).every((title) => title.includes('Guardian')), (await optionTexts(dialog, '#deviceType')).join(' | '));
    await page.waitForFunction(() => Number(document.querySelector('#deviceNumber')?.value) > 0);
    await openTab(dialog, v.sections.configuration);
    check('the settings wait for the type', await dialog.getByText(v.chooseTypeForSettings).isVisible());
    await openTab(dialog, v.sections.identity);
    await dialog.locator('#deviceTitle').fill(newBoard);
    const boardType = (await deviceOf(boardId)).deviceTypeId;
    await chooseOption(dialog, '#deviceType', { value: boardType });
    await waitForOptions(dialog, '#deviceBuilding', 2);
    check('a new board has no place yet, and no floor without a building', await selectedValue(dialog, '#deviceBuilding') === '' && await dialog.locator('#deviceFloor').isDisabled());
    await openTab(dialog, v.sections.connection);
    await dialog.locator('#deviceIp').fill('10.95.0.1');
    let sent = false;
    const watch = (request) => { if (request.url().includes('/Device/Save/')) sent = true; };
    page.on('request', watch);
    await dialog.locator('button[type=submit]').click();
    await page.waitForTimeout(300);
    page.off('request', watch);
    check('without a building nothing is sent', !sent && !await isValid(dialog, '#deviceBuilding') && await selectedTab(dialog) === v.sections.identity);
    await chooseOption(dialog, '#deviceBuilding', { value: world.buildingId });
    await chooseOption(dialog, '#deviceFloor', { value: world.floorId });
    await chooseOption(dialog, '#deviceBuilding', { value: otherBuilding.id });
    check('another building takes the floor away and offers its own', await selectedValue(dialog, '#deviceFloor') === ''
      && JSON.stringify(await optionTexts(dialog, '#deviceFloor')) === JSON.stringify([otherFloor.title]));
    await chooseOption(dialog, '#deviceFloor', { value: otherFloor.id });
    await shot('devices-page-board-place');
    await openTab(dialog, v.sections.configuration);
    const labels = (await dialog.locator('[role=tabpanel]:not([hidden]) label:has(input[type=checkbox])').allInnerTexts()).map((text) => text.trim());
    check('the settings of a board, without those of a reader', JSON.stringify(labels) === JSON.stringify(['isAutomaticDataCollectActive', 'dontSaveAttendance', 'dontSaveInvalidAttendance', 'dontSaveEvents', 'isHookActive', 'useHttps']
      .map((key) => v.settings[key])), labels.join(' | '));
    await tile(dialog, 'isAutomaticDataCollectActive').check();
    await tile(dialog, 'useHttps').check();
    await shot('devices-page-board-settings');
    check('saved', await save(page, dialog) === 200);
    await gridRow(page, newBoard).waitFor();
    const device = await deviceOf((await rowOf(newBoard)).Id);
    const saved = settingsOf(device);
    check('with its settings', saved.IsAutomaticDataCollectActive === true && saved.GuardianControllerDeviceSettings?.UseHttps === true && !saved.DontSaveAttendance, JSON.stringify(saved));
    check('and its place', sameIds([device.buildingId, device.buildingFloorId], [otherBuilding.id, otherFloor.id]) && (await gridRow(page, newBoard).innerText()).includes(otherFloor.title), JSON.stringify(device));
  });

  await section('edit a board', async () => {
    const before = await deviceOf((await rowOf(newBoard)).Id);
    await api('/api/core/Device/Save/1', { ...before, deviceSettingInJson: JSON.stringify({ ...settingsOf(before), DeviceNote: 'keep me' }) });
    await openPage(page);
    await onlyOwn(page);
    await gridRow(page, newBoard).getByRole('button', { name: v.board.editTitle }).click();
    const dialog = page.getByRole('dialog', { name: `${v.board.editTitle} - ${newBoard}` });
    await waitForOptions(dialog, '#deviceType', 1);
    check('the number cannot change', await dialog.locator('#deviceNumber').isDisabled());
    await waitForOptions(dialog, '#deviceBuilding', 2);
    check('the saved place is shown', await selectedLabel(dialog, '#deviceBuilding') === otherBuilding.title && await selectedLabel(dialog, '#deviceFloor') === otherFloor.title);
    await chooseOption(dialog, '#deviceBuilding', { value: world.buildingId });
    await openTab(dialog, v.sections.configuration);
    check('the saved settings are shown', await tile(dialog, 'isAutomaticDataCollectActive').isChecked() && await tile(dialog, 'useHttps').isChecked() && !await tile(dialog, 'dontSaveEvents').isChecked());
    await tile(dialog, 'useHttps').uncheck();
    await tile(dialog, 'dontSaveEvents').check();
    await openTab(dialog, v.sections.connection);
    await dialog.locator('#deviceIp').fill('10.95.0.300');
    await dialog.locator('button[type=submit]').click();
    await dialog.getByText(v.errors['ip-invalid']).waitFor();
    check('a wrong address is named on its tab', await selectedTab(dialog) === v.sections.connection);
    await dialog.locator('#deviceIp').fill('10.95.0.30');
    await save(page, dialog);
    const after = await deviceOf(before.id);
    const saved = settingsOf(after);
    check('changed; the rest of the settings stays', after.deviceIp === '10.95.0.30' && saved.IsAutomaticDataCollectActive === true && saved.GuardianControllerDeviceSettings.UseHttps === false
      && saved.DontSaveEvents === true && saved.DeviceNote === 'keep me', JSON.stringify(saved));
    check('moved to the other building, without a floor', sameIds([after.buildingId], [world.buildingId]) && after.buildingFloorId === null && after.buildingTitle === world.buildingTitle, JSON.stringify(after));
  });

  await section('edit a reader', async () => {
    const before = await rowOf(readerTitle);
    await gridRow(page, readerTitle).getByRole('button', { name: v.reader.editTitle }).click();
    const dialog = page.getByRole('dialog', { name: `${t.buildingDoors.editTitle} - ${lobby.title}` });
    await isReady(dialog);
    check('the form of its door opens on the reader', await selectedTab(dialog) === t.buildingDoors.tabs.reader && await dialog.locator('#doorReaderTitle').inputValue() === readerTitle);
    await dialog.locator('#doorReaderSerialNumber').fill(`${prefix}-SN`);
    await dialog.locator('label', { hasText: v.settings.isMasterDevice }).locator('input').check();
    const loaded = page.waitForResponse((response) => response.url().includes(GRID));
    check('saved with the door', await save(page, dialog, '/api/core/BuildingDoor/Save/1') === 200);
    await loaded;
    const after = await deviceOf(before.Id);
    check('the same device has the changes', after.serialNumber === `${prefix}-SN` && settingsOf(after).IsMasterDevice === true && sameIds([after.doorId], [lobby.id]), JSON.stringify(after));
  });

  await section('delete a board', async () => {
    await gridRow(page, boardTitle).getByRole('button', { name: t.common.delete }).click();
    let confirm = page.getByRole('dialog').last();
    await confirm.getByText(fill(v.deleteConfirm, { title: boardTitle })).waitFor();
    await confirm.getByRole('button', { name: t.common.delete }).click();
    await confirm.locator('text=/./').first().waitFor();
    await confirm.getByText(v.errors['in-use']).or(confirm.getByText(v.errors['has-doors-or-ports'])).waitFor();
    check('a board with doors stays and the dialog says why', Boolean(await deviceOf(boardId)), await confirm.innerText());
    await shot('devices-page-delete-refused');
    await confirm.getByRole('button', { name: t.common.cancel }).click();
    await gridRow(page, newBoard).getByRole('button', { name: t.common.delete }).click();
    confirm = page.getByRole('dialog').last();
    await confirm.getByRole('button', { name: t.common.delete }).click();
    await gridRow(page, newBoard).waitFor({ state: 'detached' });
    check('a free board is deleted', !await rowOf(newBoard));
  });

  await section('the page of a reader', async () => {
    await gridRow(page, readerTitle).locator('td').first().click();
    await page.waitForURL('**/devices/*');
    await page.locator('#device-section-identity').waitFor();
    const text = async (key) => page.locator(`section[aria-labelledby=device-section-${key}]`).innerText();
    check('its door, its connection and its settings', (await text('identity')).includes(lobby.title) && (await text('connection')).includes(v.connectionModes[1])
      && new RegExp(`${v.settings.isMasterDevice}\\s*${t.common.yes}`).test(await text('configuration')), await text('configuration'));
    check('its building and its floor', new RegExp(`${place.building}\\s*${world.buildingTitle}`).test(await text('identity')) && new RegExp(`${place.floor}\\s*${world.floorTitle}`).test(await text('identity')), await text('identity'));
    check('no doors and no commands of a board', await page.getByRole('button', { name: t.buildingDoors.addButton }).count() === 0 && await page.getByRole('button', { name: t.boardDesigner.title }).count() === 0);
    await shot('device-detail-reader');
    await page.getByRole('button', { name: v.reader.editTitle }).click();
    const dialog = page.getByRole('dialog', { name: `${t.buildingDoors.editTitle} - ${lobby.title}` });
    await isReady(dialog);
    check('its edit is the form of the door too', await selectedTab(dialog) === t.buildingDoors.tabs.reader);
    await dialog.locator('#doorReaderTitle').fill(`${readerTitle} دو`);
    await save(page, dialog, '/api/core/BuildingDoor/Save/1');
    await page.getByRole('heading', { name: `${readerTitle} دو` }).waitFor();
    check('the page shows the change', true);
  });

  await section('the page of a board', async () => {
    await page.goto(`${BASE_URL}/devices/${boardId}`, { waitUntil: 'commit' });
    await page.locator('tbody tr', { hasText: lobby.title }).waitFor();
    const rows = await page.locator('tbody tr').allInnerTexts();
    check('its doors with direction, usage and reader', rows.length === 2 && rows.some((text) => [lobby.title, t.buildingDoors.ioTypes[1], t.buildingDoors.usages[1], `${readerTitle} دو`].every((part) => text.includes(part))), rows.join(' | '));
    check('in the order of their numbers', JSON.stringify(await page.locator('tbody tr td:first-child').allInnerTexts()) === JSON.stringify(['1', '2']));
    check('its designer and commands', await page.getByRole('button', { name: t.boardDesigner.title }).isVisible());
    await shot('device-detail-board');
    await page.getByRole('button', { name: v.board.editTitle }).click();
    const dialog = page.getByRole('dialog', { name: `${v.board.editTitle} - ${boardTitle}` });
    await waitForOptions(dialog, '#deviceType', 1);
    check('its edit is the form of the board', (await selectedLabel(dialog, '#deviceType')).includes('Guardian'));
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'detached' });
  });
  check('no page error', pageErrors.length === 0, pageErrors.join(' | '));
  await close();

  if (process.env.GUARDIAN_UI_VIEW_USER) {
    await section('a view-only user', async () => {
      const session = await openSession({ user: process.env.GUARDIAN_UI_VIEW_USER, password: process.env.GUARDIAN_UI_VIEW_PASSWORD });
      session.page.setDefaultTimeout(15000);
      await openPage(session.page);
      await onlyOwn(session.page);
      check('view-only: rows without buttons', (await buttonsOf(session.page, boardTitle)).length === 0 && (await buttonsOf(session.page, `${readerTitle} دو`)).length === 0
        && await session.page.getByRole('button', { name: v.addButton }).count() === 0);
      await session.page.goto(`${BASE_URL}/devices/${boardId}`, { waitUntil: 'commit' });
      const row = session.page.locator('tbody tr', { hasText: lobby.title });
      await row.waitFor();
      check('view-only: the page of a board without buttons that write', await row.getByRole('button').count() === 0
        && await session.page.getByRole('button', { name: v.board.editTitle }).count() === 0 && await session.page.getByRole('button', { name: t.buildingDoors.addButton }).count() === 0);
      await session.shot('device-detail-view-only');
      await session.close();
    });
  }
  await Promise.all([['en', 'en-US', 'dark', 1440], ['ar', 'ar-SA', 'light', 390]].map(([language, locale, colorScheme, width]) =>
    section(`${language} ${width}`, async () => {
      const session = await openSession({ locale, colorScheme });
      session.page.setDefaultTimeout(15000);
      await session.page.evaluate((code) => localStorage.setItem('guardian.language', code), language);
      await session.page.setViewportSize({ width, height: 900 });
      await openPage(session.page);
      await onlyOwn(session.page, locales[language]);
      check(`${language} ${width}: the page fits`, await session.page.getByText(locales[language].devices.readersHint).isVisible() && await fitsSideways(session.page.locator('html')));
      await session.shot(`devices-page-${language}-${colorScheme}-${width}`);
      await session.page.goto(`${BASE_URL}/devices/${boardId}`, { waitUntil: 'commit' });
      await session.page.locator('tbody tr', { hasText: lobby.title }).waitFor();
      check(`${language} ${width}: the page of a board fits`, await fitsSideways(session.page.locator('html')));
      await session.shot(`device-detail-${language}-${colorScheme}-${width}`);
      await session.close();
    })));
} finally {
  await world.cleanup();
}
finish();
