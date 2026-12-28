// Live check of the door form (components/BuildingDoorFormDialog) on the page of a board: the door with its reader device in one
// form, where the reader is installed (building and floor; a new one starts at its board or its camera), the elevator and the parking of
// a door by its usage, the plate camera of a parking door and the hint on a board that does not ask the server, the special feature, the
// read-only levels, and what the server refuses. Test data: access-world.mjs (made and deleted through the API).
// Needs GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD (admin), GUARDIAN_API_URL and GUARDIAN_UI_URL.
// node tools/ui-check/building-door-form.mjs
import { BASE_URL, openSession } from './session.mjs';
import { createResults, createWorld, fill, fitsSideways, locales, openTab, sameIds, selectedTab } from './access-world.mjs';
import { chooseOption, isValid, openSelect, optionTexts, selectedLabel, selectedValue, waitForOptions } from './searchable-select.mjs';

const { check, section, finish } = createResults();
const world = await createWorld('Door');
const { api, prefix, boardId } = world;
const DOOR_URL = '/api/core/BuildingDoor';
const t = locales.fa;
const d = t.buildingDoors;
const doorOf = (id) => api(`${DOOR_URL}/GetById/${id}`);
const doorByNumber = async (number) => (await world.boardDoors()).find((door) => door.deviceId === boardId && door.doorNumber === number);
const standaloneHint = fill(d.standaloneBoardHint, { standalone: t.devices.connectionModes[1], push: t.devices.connectionModes[2] });
const deviceExists = async (id) => (await api('/api/core/Device/GetFullInfoByIds', { ids: [id] })).length === 1;

// ---------- what a door can point to ----------
const elevator = await world.addElevator('آسانسور', [1, 2]);
const parking = await world.addParking('پارکینگ');
const cameras = {
  gate: await world.addCamera('پلاک خوان ورودی'), exit: await world.addCamera('پلاک خوان خروجی'), watch: await world.addCamera('نظارتی', { cameraTask: 1 }),
};
const inactive = await world.addLevel('خاموش', [world.lobby], { isActive: false });
const group = await world.addGroup('مدیران', [world.residents]);

// ---------- the page of the board and its form ----------
async function openBoard(page) {
  await page.goto(`${BASE_URL}/devices/${boardId}`, { waitUntil: 'commit' });
  await page.locator('tbody tr', { hasText: world.lobby.title }).waitFor();
}
const doorRow = (page, title) => page.locator('tbody tr', { has: page.locator('td', { hasText: new RegExp(`^${title}$`) }) });
const isReady = (dialog) => dialog.locator('[role=tabpanel][aria-busy=true]').first().waitFor({ state: 'detached' });
async function openAdd(page, texts = t) {
  await page.getByRole('button', { name: texts.buildingDoors.addButton }).click();
  const dialog = page.getByRole('dialog', { name: texts.buildingDoors.addTitle });
  await isReady(dialog);
  return dialog;
}
async function openDoor(page, title, texts = t) {
  await doorRow(page, title).getByRole('button', { name: texts.buildingDoors.editTitle }).click();
  const dialog = page.getByRole('dialog', { name: `${texts.buildingDoors.editTitle} - ${title}` });
  await isReady(dialog);
  return dialog;
}
const submit = (dialog) => dialog.locator('button[type=submit]').click();
/** Saves; the form closes when the answer is good. */
async function save(page, dialog) {
  const answered = page.waitForResponse((response) => response.url().includes(`${DOOR_URL}/Save/`));
  await submit(dialog);
  const response = await answered;
  if (response.status() === 200) await dialog.waitFor({ state: 'detached' });
  return { status: response.status(), body: response.request().postDataJSON() };
}
const error = (dialog) => dialog.locator('form > div').last().locator('[role=alert], .alert').first();
const readerTile = (dialog) => dialog.locator('label', { hasText: d.hasReaderDevice }).locator('input');
/** The building and the floor of the reader as [building id, floor id]; an empty text while nothing is chosen. */
const placeOf = async (dialog) => {
  await waitForOptions(dialog, '#doorReaderBuilding', 1);
  return [await selectedValue(dialog, '#doorReaderBuilding'), await selectedValue(dialog, '#doorReaderFloor')];
};
const isPlace = async (dialog, buildingId, floorId = '') => JSON.stringify(await placeOf(dialog)) === JSON.stringify([buildingId, floorId]);
async function fillReader(dialog, ip) {
  await waitForOptions(dialog, '#doorReaderType', 1);
  await chooseOption(dialog, '#doorReaderType', { value: world.readerType.id });
  await dialog.locator('#doorReaderIp').fill(ip);
}

try {
  const { page, shot, close } = await openSession();
  page.setDefaultTimeout(8000);
  const pageErrors = [];
  page.on('pageerror', (problem) => pageErrors.push(problem.message));
  await openBoard(page);

  await section('add a door with its reader', async () => {
    const dialog = await openAdd(page);
    check('four tabs', JSON.stringify(await dialog.getByRole('tab').allInnerTexts()) === JSON.stringify([d.tabs.details, d.tabs.reader, d.tabs.accessFeature, d.tabs.accessLevels]));
    check('the board is the one of the page and cannot change', await dialog.locator('#doorBoard').isDisabled() && await selectedLabel(dialog, '#doorBoard') === world.boardTitle);
    await page.waitForFunction(() => document.querySelector('#doorNumber')?.value === '3');
    check('the first free number of the board', await dialog.locator('#doorNumber').inputValue() === '3');
    check('it starts as an entry door for people', await selectedLabel(dialog, '#doorIoType') === d.ioTypes[1] && await selectedLabel(dialog, '#doorUsage') === d.usages[1]
      && await dialog.locator('#doorElevator, #doorParking').count() === 0);
    check('the directions and the usages', JSON.stringify(await optionTexts(dialog, '#doorIoType')) === JSON.stringify([d.ioTypes[1], d.ioTypes[2], d.ioTypes[3]])
      && JSON.stringify(await optionTexts(dialog, '#doorUsage')) === JSON.stringify([d.usages[1], d.usages[2], d.usages[3]]), await optionTexts(dialog, '#doorUsage'));
    await shot('building-door-add');
    await openTab(dialog, d.tabs.accessLevels);
    check('a new door is in no level yet', await dialog.getByText(d.accessLevels.empty).isVisible());
    await submit(dialog);
    check('a missing title brings the details forward', await selectedTab(dialog) === d.tabs.details);
    await dialog.locator('#doorTitle').fill(`${prefix} درب انبار`);
    await submit(dialog);
    check('a missing reader field brings the reader forward', await selectedTab(dialog) === d.tabs.reader && !await isValid(dialog, '#doorReaderType'));
    check('the new reader is named after the door and has a number', await dialog.locator('#doorReaderTitle').inputValue() === `${prefix} درب انبار`
      && Number(await dialog.locator('#doorReaderNumber').inputValue()) > 0 && await dialog.getByText(d.newReaderHint).isVisible());
    await waitForOptions(dialog, '#doorReaderType', 1);
    check('a board is not offered as a reader', (await optionTexts(dialog, '#doorReaderType')).every((title) => !title.includes('Guardian')), await optionTexts(dialog, '#doorReaderType'));
    check('a new reader starts in the building of its board, without a floor', await isPlace(dialog, world.buildingId), (await placeOf(dialog)).join());
    check('the floors are those of that building', JSON.stringify(await optionTexts(dialog, '#doorReaderFloor')) === JSON.stringify([world.floorTitle]));
    await chooseOption(dialog, '#doorReaderFloor', { value: world.floorId });
    await fillReader(dialog, '999.1.1.1');
    await submit(dialog);
    await error(dialog).waitFor();
    check('a wrong address of the reader is named', (await error(dialog).innerText()).trim() === t.devices.errors['ip-invalid'] && await selectedTab(dialog) === d.tabs.reader);
    await shot('building-door-reader');
    await dialog.locator('#doorReaderIp').fill('10.97.0.3');
    const { status, body } = await save(page, dialog);
    const door = await doorOf((await doorByNumber(3)).id);
    check('saved: the door and its reader', status === 200 && door.title === `${prefix} درب انبار` && door.ioType === 1 && door.doorUsage === 1 && door.readerDevice.deviceIp === '10.97.0.3'
      && door.readerDevice.title === `${prefix} درب انبار` && body.readerCameraId === null && body.elevatorId === null, JSON.stringify(body));
    check('and where the reader is', sameIds([door.readerDevice.buildingId, door.readerDevice.buildingFloorId], [world.buildingId, world.floorId]), JSON.stringify(door.readerDevice));
    const row = await doorRow(page, `${prefix} درب انبار`).locator('td').allInnerTexts();
    check('and the table of the board shows it', JSON.stringify(row.slice(0, 7)) === JSON.stringify(['3', `${prefix} درب انبار`, d.ioTypes[1], d.usages[1], `${prefix} درب انبار`, '—', t.common.yes]), row.join(' | '));
  });

  await section('edit the door and its reader', async () => {
    const before = await doorOf((await doorByNumber(3)).id);
    const dialog = await openDoor(page, `${prefix} درب انبار`);
    check('the numbers of the door and the reader cannot change', await dialog.locator('#doorNumber').isDisabled() && await dialog.locator('#doorReaderNumber').isDisabled());
    await chooseOption(dialog, '#doorIoType', { value: '3' });
    await dialog.locator('#doorTitle').fill(`${prefix} درب انبار دو`);
    await dialog.locator('#doorHeldTimeout').fill('40');
    await openTab(dialog, d.tabs.reader);
    check('a saved reader keeps its own name', await dialog.locator('#doorReaderTitle').inputValue() === `${prefix} درب انبار` && await dialog.getByText(d.savedReaderHint).isVisible()
      && await selectedLabel(dialog, '#doorReaderType') === before.readerDevice.deviceTypeTitle || await selectedValue(dialog, '#doorReaderType') === world.readerType.id);
    await dialog.locator('#doorReaderTitle').fill(`${prefix} ریدر تازه`);
    await dialog.locator('#doorReaderIp').fill('10.97.0.4');
    await dialog.locator('label', { hasText: t.devices.settings.isAutomaticDataCollectActive }).locator('input').check();
    const { status } = await save(page, dialog);
    const door = await doorOf(before.id);
    check('both are changed and the reader is the same device', status === 200 && door.ioType === 3 && door.title === `${prefix} درب انبار دو` && door.doorHeldTimeoutInSecond === 40
      && sameIds([door.readerDevice.id], [before.readerDevice.id]) && door.readerDevice.title === `${prefix} ریدر تازه` && door.readerDevice.deviceIp === '10.97.0.4'
      && JSON.parse(door.readerDevice.deviceSettingInJson).IsAutomaticDataCollectActive === true, JSON.stringify(door.readerDevice));
    const again = await openDoor(page, `${prefix} درب انبار دو`);
    await openTab(again, d.tabs.reader);
    check('the settings of the reader come back', await again.locator('label', { hasText: t.devices.settings.isAutomaticDataCollectActive }).locator('input').isChecked());
    await page.keyboard.press('Escape');
    await again.waitFor({ state: 'detached' });
  });

  await section('an elevator door', async () => {
    const dialog = await openDoor(page, `${prefix} درب انبار دو`);
    await chooseOption(dialog, '#doorUsage', { value: '2' });
    await submit(dialog);
    check('its elevator is required', await selectedTab(dialog) === d.tabs.details && !await isValid(dialog, '#doorElevator'));
    await chooseOption(dialog, '#doorElevator', { value: elevator.id });
    await shot('building-door-elevator');
    const { status } = await save(page, dialog);
    const door = await doorOf((await doorByNumber(3)).id);
    check('saved with the elevator', status === 200 && door.doorUsage === 2 && sameIds([door.elevatorId], [elevator.id]) && door.parkingId === null);
    check('the table names the elevator', (await doorRow(page, `${prefix} درب انبار دو`).innerText()).includes(`${d.usages[2]} — ${elevator.title}`));
  });

  await section('a parking door', async () => {
    const readerId = (await doorOf((await doorByNumber(3)).id)).readerDevice.id;
    const dialog = await openDoor(page, `${prefix} درب انبار دو`);
    check('the saved elevator is shown', await selectedLabel(dialog, '#doorElevator') === elevator.title);
    await openTab(dialog, d.tabs.reader);
    check('only a parking door has a camera', await dialog.locator('#doorReaderCamera').count() === 0);
    await openTab(dialog, d.tabs.details);
    await chooseOption(dialog, '#doorUsage', { value: '3' });
    check('the elevator goes, the parking comes', await dialog.locator('#doorElevator').count() === 0 && !await isValid(dialog, '#doorParking'));
    check('the board is standalone: a warning that it does not ask the server', await dialog.getByText(standaloneHint).isVisible() && await dialog.getByText(d.parkingHint).count() === 0);
    const list = await openSelect(dialog, '#doorParking');
    check('the parking is listed with its building', (await list.locator(`[role=option][data-value="${parking.id}"]`).innerText()).includes(world.buildingTitle));
    await page.keyboard.press('Escape');
    await shot('building-door-standalone');
    await chooseOption(dialog, '#doorParking', { value: parking.id });
    await openTab(dialog, d.tabs.reader);
    const offered = await optionTexts(dialog, '#doorReaderCamera');
    check('only plate cameras are offered', offered.includes(cameras.gate.title) && offered.includes(cameras.exit.title) && !offered.includes(cameras.watch.title), offered.join(' | '));
    const placeLine = fill(d.cameraPlace, { place: `${world.buildingTitle} · ${world.floorTitle}` });
    check('no place of a camera while none is chosen', await dialog.getByText(d.cameraPlace.split('{{')[0]).count() === 0);
    await chooseOption(dialog, '#doorReaderCamera', { value: cameras.gate.id });
    check('the place of the camera is shown under it', await dialog.getByText(placeLine, { exact: true }).isVisible());
    check('it may have both a reader device and a camera', await readerTile(dialog).isChecked() && await dialog.getByText(d.parkingReadersHint).isVisible() && await dialog.locator('#doorReaderTitle').isVisible());
    await shot('building-door-parking');
    const { status, body } = await save(page, dialog);
    let door = await doorOf((await doorByNumber(3)).id);
    check('saved with both', status === 200 && sameIds([door.parkingId, door.readerCameraId, door.readerDevice.id], [parking.id, cameras.gate.id, readerId]) && door.elevatorId === null && body.elevatorId === null);

    const apart = await openDoor(page, `${prefix} درب انبار دو`);
    await openTab(apart, d.tabs.reader);
    check('a saved reader keeps its place', await isPlace(apart, world.buildingId, world.floorId));
    await chooseOption(apart, '#doorReaderFloor', { value: '' });
    await openTab(apart, d.tabs.details);
    const refused = await save(page, apart);
    await error(apart).waitFor();
    check('a reader on another floor than the camera of the door is refused on the reader tab', refused.status === 500 && refused.body.readerDevice.buildingFloorId === null
      && (await error(apart).innerText()).trim() === d.errors['readers-not-in-same-place'] && await selectedTab(apart) === d.tabs.reader);
    await shot('building-door-readers-apart');
    await chooseOption(apart, '#doorReaderFloor', { value: world.floorId });
    check('on the same floor it is saved', (await save(page, apart)).status === 200);

    const only = await openDoor(page, `${prefix} درب انبار دو`);
    await openTab(only, d.tabs.reader);
    check('the camera of the door itself can be chosen', await selectedValue(only, '#doorReaderCamera') === cameras.gate.id);
    await readerTile(only).uncheck();
    check('without the device a warning says it is deleted', await only.getByText(fill(d.readerWillBeDeleted, { title: `${prefix} ریدر تازه` })).isVisible() && await only.locator('#doorReaderTitle').count() === 0);
    await openTab(only, d.tabs.details);
    check('the camera asks the server itself: the plain hint instead of the warning', await only.getByText(d.parkingHint).isVisible() && await only.getByText(standaloneHint).count() === 0);
    await openTab(only, d.tabs.reader);
    await chooseOption(only, '#doorReaderCamera', { value: '' });
    await submit(only);
    await error(only).waitFor();
    check('one of the two is required', (await error(only).innerText()).trim() === d.errors['reader-required'] && await selectedTab(only) === d.tabs.reader);
    await chooseOption(only, '#doorReaderCamera', { value: cameras.gate.id });
    await shot('building-door-camera-only');
    const saved = await save(page, only);
    door = await doorOf(door.id);
    check('the camera alone: the device is deleted', saved.status === 200 && saved.body.readerDevice === null && door.readerDevice === null && !await deviceExists(readerId));

    const back = await openDoor(page, `${prefix} درب انبار دو`);
    await openTab(back, d.tabs.reader);
    check('a door with only a camera opens without a device', !await readerTile(back).isChecked());
    await readerTile(back).check();
    check('a new device is named after the door', await back.locator('#doorReaderTitle').inputValue() === `${prefix} درب انبار دو` && await back.getByText(d.newReaderHint).isVisible());
    check('and starts where the camera of the door is', await isPlace(back, world.buildingId, world.floorId), (await placeOf(back)).join());
    await fillReader(back, '10.97.0.5');
    const added = await save(page, back);
    door = await doorOf(door.id);
    check('and is added again', added.status === 200 && door.readerDevice?.deviceIp === '10.97.0.5' && sameIds([door.readerCameraId], [cameras.gate.id]));
  });

  await section('a parking door on a push board of another building', async () => {
    const other = await world.addBuilding('برج دو');
    const pushBoard = await world.addBoard('برد پوش', { connectionMode: 2, buildingId: other.id });
    await page.goto(`${BASE_URL}/doors`, { waitUntil: 'commit' });
    const dialog = await openAdd(page);
    await waitForOptions(dialog, '#doorBoard', 2);
    await chooseOption(dialog, '#doorBoard', { value: boardId });
    await chooseOption(dialog, '#doorUsage', { value: '3' });
    check('standalone: the warning', await dialog.getByText(standaloneHint).isVisible() && await dialog.getByText(d.parkingHint).count() === 0);
    await chooseOption(dialog, '#doorBoard', { value: pushBoard.id });
    check('push: the plain hint', await dialog.getByText(d.parkingHint).isVisible() && await dialog.getByText(standaloneHint).count() === 0);
    await openTab(dialog, d.tabs.reader);
    check('the new reader is in the building of the chosen board', await isPlace(dialog, other.id), (await placeOf(dialog)).join());
    check('a building without floors offers none', await dialog.locator('#doorReaderFloor').isDisabled());
    await openTab(dialog, d.tabs.details);
    await chooseOption(dialog, '#doorBoard', { value: boardId });
    check('and back again', await dialog.getByText(standaloneHint).isVisible());
    await openTab(dialog, d.tabs.reader);
    check('its place follows the board until a place is chosen', await isPlace(dialog, world.buildingId));
    await chooseOption(dialog, '#doorReaderCamera', { value: cameras.exit.id });
    check('and follows the camera of the door first', await isPlace(dialog, world.buildingId, world.floorId));
    await chooseOption(dialog, '#doorReaderBuilding', { value: other.id });
    check('another building takes the floor away', await isPlace(dialog, other.id));
    await chooseOption(dialog, '#doorReaderCamera', { value: '' });
    check('a chosen place stays', await isPlace(dialog, other.id));
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'detached' });
    await openBoard(page);
  });

  await section('a camera reads for one door', async () => {
    const dialog = await openDoor(page, world.yard.title);
    await chooseOption(dialog, '#doorUsage', { value: '3' });
    await openTab(dialog, d.tabs.reader);
    const list = await openSelect(dialog, '#doorReaderCamera');
    const taken = list.locator(`[role=option][data-value="${cameras.gate.id}"]`);
    check('the camera of another door is closed and says whose it is', await taken.getAttribute('aria-disabled') === 'true'
      && (await taken.innerText()).includes(fill(d.cameraOfDoor, { title: `${prefix} درب انبار دو` })), await taken.innerText());
    await shot('building-door-camera-taken');
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'detached' });
  });

  await section('what the server refuses', async () => {
    const dialog = await openAdd(page);
    await page.waitForFunction(() => document.querySelector('#doorNumber')?.value === '4');
    await dialog.locator('#doorNumber').fill('1');
    await dialog.locator('#doorTitle').fill(`${prefix} درب تکراری`);
    await openTab(dialog, d.tabs.reader);
    await fillReader(dialog, '10.97.0.6');
    let answer = await save(page, dialog);
    await error(dialog).waitFor();
    check('a used door number', answer.status === 500 && (await error(dialog).innerText()).trim() === d.errors['door-number-duplicate'] && await selectedTab(dialog) === d.tabs.details);
    await dialog.locator('#doorNumber').fill('9');
    answer = await save(page, dialog);
    check('a number outside the model of the board', answer.status === 500 && await dialog.getByText(d.errors['door-number-out-of-board-model']).isVisible());
    await dialog.locator('#doorNumber').fill('4');
    await openTab(dialog, d.tabs.reader);
    await dialog.locator('#doorReaderNumber').fill(String((await api('/api/core/Device/GetFullInfoByIds', { ids: [boardId] }))[0].deviceNumber));
    answer = await save(page, dialog);
    check('a used device number opens the reader', answer.status === 500 && await dialog.getByText(t.devices.errors['device-number-already-exists']).isVisible() && await selectedTab(dialog) === d.tabs.reader);
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'detached' });
    check('nothing was saved', !await doorByNumber(4));
  });

  await section('levels of a door', async () => {
    const dialog = await openDoor(page, world.lobby.title);
    await openTab(dialog, d.tabs.accessLevels);
    const texts = await dialog.locator('[role=tabpanel]:not([hidden]) tbody tr').allInnerTexts();
    check('exactly the levels of the door', texts.length === 3 && [world.residents.title, world.wholeSite.title, inactive.title].every((title) => texts.some((text) => text.includes(title))), texts.join(' | '));
    check('an inactive level is marked', texts.find((text) => text.includes(inactive.title))?.trim().endsWith(t.common.no));
    check('nothing can be changed there', await dialog.locator('[role=tabpanel]:not([hidden])').locator('input, button, select').count() === 0);
    await shot('building-door-levels');
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'detached' });
  });

  await section('special feature', async () => {
    const dialog = await openDoor(page, world.yard.title);
    await openTab(dialog, d.tabs.accessFeature);
    check('none by default', await selectedLabel(dialog, '#doorAccessFeature') === d.accessFeatures.none);
    await chooseOption(dialog, '#doorAccessFeature', { value: 'calendar' });
    await dialog.locator('#doorOpenCalendars').click();
    await page.locator('label', { hasText: world.calendar.title }).locator('input').check();
    await dialog.getByText(d.accessFeatureHint).click();
    await shot('building-door-feature');
    const { status } = await save(page, dialog);
    const full = await doorOf(world.yard.id);
    check('an open calendar is saved', status === 200 && full.calendarCodesFullInfo.length === 1 && sameIds([full.calendarCodesFullInfo[0].calendarId], [world.calendar.id]));

    const closed = await openDoor(page, world.yard.title);
    await openTab(closed, d.tabs.accessFeature);
    await chooseOption(closed, closed.getByLabel(d.fields.calendar, { exact: true }), { value: world.calendar.id });
    await submit(closed);
    check('a close calendar needs its group', !await isValid(closed, page.getByLabel(d.fields.accessGroup, { exact: true })) && await selectedTab(closed) === d.tabs.accessFeature);
    await chooseOption(closed, closed.getByLabel(d.fields.accessGroup, { exact: true }), { value: group.id });
    await closed.locator('#doorOpenCalendars').click();
    await page.locator('label', { hasText: world.calendar.title }).locator('input').uncheck();
    await closed.getByText(d.accessFeatureHint).click();
    await save(page, closed);
    const [closeRow, ...others] = (await doorOf(world.yard.id)).calendarCodesFullInfo;
    check('and is saved with it', others.length === 0 && closeRow.calendarMode === 2 && sameIds([closeRow.calendarId, closeRow.accessGroupId], [world.calendar.id, group.id]), JSON.stringify(closeRow));

    const primer = await openDoor(page, world.yard.title);
    await openTab(primer, d.tabs.accessFeature);
    check('the saved row is shown', await selectedLabel(primer, '#doorAccessFeature') === d.accessFeatures.calendar
      && (await primer.locator('[role=tabpanel]:not([hidden]) tbody').innerText()).includes(group.title));
    await chooseOption(primer, '#doorAccessFeature', { value: 'masterAccessPrimer' });
    await primer.locator('#doorMasterGroups').click();
    await page.locator('label', { hasText: group.title }).locator('input').check();
    await primer.getByText(d.accessFeatureHint).click();
    await chooseOption(primer, '#doorResetPeriod', { value: '2' });
    await primer.locator('#doorResetTime').fill('2');
    await primer.getByLabel(d.fields.minutes, { exact: true }).fill('30');
    await primer.locator('label', { hasText: d.fields.masterAccessPrimerToggleMode }).locator('input').check();
    await shot('building-door-primer');
    await save(page, primer);
    const manager = await doorOf(world.yard.id);
    check('the master groups replace the calendars', manager.calendarCodesFullInfo.length === 0 && sameIds(manager.masterAccessPrimerGroupsFullInfo.map((row) => row.accessGroupId), [group.id])
      && manager.masterAccessPrimerResetPeriod === 2 && manager.masterAccessPrimerResetTime === 230 && manager.masterAccessPrimerToggleMode && manager.masterAccessPrimerApplyToEnterOnly, JSON.stringify(manager));

    const off = await openDoor(page, world.yard.title);
    await openTab(off, d.tabs.accessFeature);
    check('they come back', await selectedLabel(off, '#doorAccessFeature') === d.accessFeatures.masterAccessPrimer && (await off.locator('#doorMasterGroups').innerText()).includes(group.title)
      && await off.locator('#doorResetTime').inputValue() === '2' && await off.getByLabel(d.fields.minutes, { exact: true }).inputValue() === '30');
    await chooseOption(off, '#doorAccessFeature', { value: 'none' });
    await save(page, off);
    const plain = await doorOf(world.yard.id);
    check('taken off again', plain.calendarCodesFullInfo.length + plain.masterAccessPrimerGroupsFullInfo.length === 0);
  });

  await section('delete', async () => {
    await doorRow(page, world.lobby.title).getByRole('button', { name: t.common.delete }).click();
    let confirm = page.getByRole('dialog').last();
    await confirm.getByText(fill(d.deleteConfirm, { title: world.lobby.title })).waitFor();
    await confirm.getByRole('button', { name: t.common.delete }).click();
    await confirm.getByText(d.errors['used-in-access-level']).waitFor();
    check('refused with its reason while a level has the door', (await world.boardDoors()).some(({ id }) => id === world.lobby.id));
    await shot('building-door-delete-refused');
    await confirm.getByRole('button', { name: t.common.cancel }).click();
    const door = await doorOf((await doorByNumber(3)).id);
    await doorRow(page, door.title).getByRole('button', { name: t.common.delete }).click();
    confirm = page.getByRole('dialog').last();
    await confirm.getByRole('button', { name: t.common.delete }).click();
    await doorRow(page, door.title).waitFor({ state: 'detached' });
    check('a free door goes with its reader', !await doorByNumber(3) && !await deviceExists(door.readerDevice.id));
  });

  await section('lists that cannot be read', async () => {
    await page.route('**/api/core/Elevator/GetAll', (route) => route.abort());
    await page.getByRole('button', { name: d.addButton }).click();
    const dialog = page.getByRole('dialog', { name: d.addTitle });
    await dialog.getByText(d.listsError).waitFor();
    await shot('building-door-lists-error');
    await page.unroute('**/api/core/Elevator/GetAll');
    await dialog.getByRole('button', { name: t.devices.retry }).click();
    await dialog.getByText(d.listsError).waitFor({ state: 'detached' });
    await isReady(dialog);
    await chooseOption(dialog, '#doorUsage', { value: '2' });
    check('the retry reads them', (await optionTexts(dialog, '#doorElevator')).includes(elevator.title));
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'detached' });

    await page.route('**/api/core/Building/Search', (route) => route.abort());
    const withoutBuildings = await openDoor(page, world.lobby.title);
    await openTab(withoutBuildings, d.tabs.reader);
    await withoutBuildings.getByText(t.installPlace.loadError).waitFor();
    await shot('building-door-buildings-error');
    await page.unroute('**/api/core/Building/Search');
    await withoutBuildings.getByRole('button', { name: t.devices.retry }).click();
    await withoutBuildings.getByText(t.installPlace.loadError).waitFor({ state: 'detached' });
    check('the buildings are read again and the saved place is named', await isPlace(withoutBuildings, world.buildingId, world.floorId)
      && await selectedLabel(withoutBuildings, '#doorReaderBuilding') === world.buildingTitle && await selectedLabel(withoutBuildings, '#doorReaderFloor') === world.floorTitle);
    await openTab(withoutBuildings, d.tabs.details); // the retry button is gone and took the focus along
    await page.keyboard.press('Escape');
    await withoutBuildings.waitFor({ state: 'detached' });
  });
  check('no page error', pageErrors.length === 0, pageErrors.join(' | '));
  await close();

  await Promise.all([['en', 'en-US', 'dark', 1440], ['ar', 'ar-SA', 'light', 390]].map(([language, locale, colorScheme, width]) =>
    section(`${language} ${width}`, async () => {
      const session = await openSession({ locale, colorScheme });
      session.page.setDefaultTimeout(15000);
      await session.page.evaluate((code) => localStorage.setItem('guardian.language', code), language);
      await session.page.setViewportSize({ width, height: 900 });
      const texts = locales[language];
      await openBoard(session.page);
      const dialog = await openDoor(session.page, world.lobby.title, texts);
      for (const tab of ['details', 'reader', 'accessFeature', 'accessLevels']) {
        await openTab(dialog, texts.buildingDoors.tabs[tab]);
        check(`${language} ${width}: the tab ${tab} fits`, await fitsSideways(dialog) && await fitsSideways(dialog.locator('[role=tabpanel]:not([hidden])')));
        await session.shot(`building-door-${language}-${colorScheme}-${width}-${tab}`);
      }
      await session.close();
    })));
} finally {
  await world.cleanup();
}
finish();
