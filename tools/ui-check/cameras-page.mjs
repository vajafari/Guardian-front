// Live check of the page «دوربین‌ها» (/cameras, pages/CamerasPage) and its form (CameraFormDialog): where a camera is installed
// (building, required, and floor; the building of a saved camera never changes), a camera has no direction and no usage (the door has
// them), the grid names the door a plate camera reads for, and such a camera neither changes its task nor is deleted while the door has
// it. The recorder and the rules of a camera (its last tab) are in camera-actions.mjs, the button of the camera service in
// network-video-recorders.mjs.
// The parts that only read run at the same time. Test data: access-world.mjs, made and deleted through the API.
// Needs GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD (admin), GUARDIAN_API_URL and GUARDIAN_UI_URL; optional: GUARDIAN_UI_VIEW_USER /
// GUARDIAN_UI_VIEW_PASSWORD (view-only). node tools/ui-check/cameras-page.mjs
import { BASE_URL, browserPart } from './session.mjs';
import { createResults, createWorld, fill, filterGrid, fitsSideways, gridRow, locales, openTab, sameIds, selectedTab } from './access-world.mjs';
import { filterOptionTexts } from './multiselect-filter-helpers.mjs';
import { chooseOption, isValid, optionTexts, selectedLabel, selectedValue, waitForOptions } from './searchable-select.mjs';

const results = createResults();
const { check, section, finish } = results;
const world = await createWorld('Cameras');
const { api, prefix, buildingId, floorId } = world;
const GRID = 'Camera/GridView';
const t = locales.fa;
const v = t.cameras;
const gate = `${prefix} پلاک خوان درب`;
const newCamera = `${prefix} دوربین تازه`;
const place = t.installPlace;
const SAVED_TABS = ['identity', 'connection', 'authentication', 'actions'];
const allCameras = async () => (await api('/api/core/Camera/GetAllCameras')).filter((row) => row.title.startsWith(prefix));
const rowOf = async (title) => (await api(`/api/core/Camera/GridViewData?C=&S=&P=1&I=100000`)).rows.find((row) => row.Title === title);

async function openPage(page) {
  const loaded = page.waitForResponse((response) => response.url().includes(GRID));
  await page.goto(`${BASE_URL}/cameras`, { waitUntil: 'commit' });
  await loaded;
}
const onlyOwn = (page, texts = t) => filterGrid(page, texts, texts.cameras.fields.title, prefix, GRID);
const cellsOf = async (page, title) => (await gridRow(page, title).locator('td').allInnerTexts()).map((text) => text.trim());
const headersOf = async (page) => (await page.locator('thead th').allInnerTexts()).map((text) => text.trim());
async function submit(page, dialog) {
  const answered = page.waitForResponse((response) => response.url().includes('/api/core/Camera/Save/'));
  await dialog.locator('button[type=submit]').click();
  const response = await answered;
  if (response.status() === 200) await dialog.waitFor({ state: 'detached' });
  return { status: response.status(), body: response.request().postDataJSON() };
}
async function openEdit(page, title) {
  await gridRow(page, title).getByRole('button').first().click();
  const dialog = page.getByRole('dialog', { name: `${v.editTitle} - ${title}` });
  await waitForOptions(dialog, '#cameraBuilding', 1);
  return dialog;
}

const parking = await world.addParking('پارکینگ');
const other = await world.addBuilding('برج دو');
const otherFloor = await world.addFloor(3, 'طبقه سه', other.id);
const gateCamera = await world.addCamera('پلاک خوان درب', { cameraProducer: 2 });
const door = await world.addDoor(3, 'درب پارکینگ', { doorUsage: 3, parkingId: parking.id, readerCameraId: gateCamera.id, readerDeviceId: null });

async function gridPart({ page, shot }) {
  await openPage(page);
  await onlyOwn(page);
  const headers = await headersOf(page);
  check('columns: the place and the door, without direction and usage', [...['title', 'ipAddress', 'port', 'cameraProducer', 'cameraTask', 'door', 'networkVideoRecorder', 'channelNumber', 'isActive'].map((key) => v.fields[key]), place.building, place.floor]
    .every((title) => headers.some((text) => text.startsWith(title))) && !headers.some((text) => /ورود و خروج|ماژول|منطقه/.test(text)), headers.join(' | '));
  const cells = await cellsOf(page, gate);
  check('a camera names its building and its floor', cells.includes(world.buildingTitle) && cells.includes(world.floorTitle), cells.join(' | '));
  check('a plate camera names its door', cells.includes(door.title) && cells.includes(v.cameraTasks[2]) && cells.includes(v.cameraProducers[2]), cells.join(' | '));
  await filterGrid(page, t, v.fields.door, door.title, GRID);
  check('the door filters the rows', await page.locator('tr.grid-view-row').count() === 1 && await gridRow(page, gate).count() === 1);
  await shot('cameras-page-fa');
  await filterGrid(page, t, v.fields.door, '', GRID);
  for (const [header, text] of [[place.building, world.buildingTitle], [place.floor, world.floorTitle]]) {
    await filterGrid(page, t, header, text, GRID);
    check(`«${header}» = «${text}» → its camera`, await page.locator('tr.grid-view-row').count() === 1 && await gridRow(page, gate).count() === 1);
    await filterGrid(page, t, header, '', GRID);
  }
  check('a building without a camera is not offered', !(await filterOptionTexts(page, fill(t.gridView.filterColumn, { column: place.building }))).includes(other.title));
}

async function changePart({ page, shot }) {
  await openPage(page);
  await onlyOwn(page);
  await section('add', async () => {
    await page.getByRole('button', { name: v.addButton }).click();
    const dialog = page.getByRole('dialog', { name: v.addTitle });
    check('three tabs, no configuration', JSON.stringify(await dialog.getByRole('tab').allInnerTexts()) === JSON.stringify(['identity', 'connection', 'authentication'].map((tab) => v.formSections[tab])));
    await waitForOptions(dialog, '#cameraBuilding', 2);
    check('it says beforehand that the building is fixed later', await dialog.getByText(v.fixedAfterSaveHint).isVisible() && await dialog.getByText(v.errors['building-cannot-change']).count() === 0);
    check('the tasks: monitoring and plate recognition', JSON.stringify(await optionTexts(dialog, '#cameraTask')) === JSON.stringify([v.cameraTasks[1], v.cameraTasks[2]]));
    check('no field of a door', await dialog.getByText(/ورود و خروج|ماژول|کاربری درب/).count() === 0);
    await dialog.locator('#cameraTitle').fill(newCamera);
    let sent = false;
    const watch = (request) => { if (request.url().includes('/Camera/Save/')) sent = true; };
    page.on('request', watch);
    await dialog.locator('button[type=submit]').click();
    await page.waitForTimeout(300);
    page.off('request', watch);
    check('without a building nothing is sent, and there is no floor to choose', !sent && !await isValid(dialog, '#cameraBuilding') && await selectedTab(dialog) === v.formSections.identity
      && await dialog.locator('#cameraFloor').isDisabled());
    await chooseOption(dialog, '#cameraBuilding', { value: other.id });
    check('the floors are those of the chosen building', JSON.stringify(await optionTexts(dialog, '#cameraFloor')) === JSON.stringify([otherFloor.title]));
    await chooseOption(dialog, '#cameraFloor', { value: otherFloor.id });
    await chooseOption(dialog, '#cameraBuilding', { value: buildingId });
    check('another building takes the floor away', await selectedValue(dialog, '#cameraFloor') === '');
    await chooseOption(dialog, '#cameraFloor', { value: floorId });
    await shot('camera-form-place');
    await chooseOption(dialog, '#cameraProducer', { value: '1' });
    await dialog.locator('button[type=submit]').click();
    await dialog.locator('#cameraIpAddress').waitFor();
    check('a missing address opens its tab', await selectedTab(dialog) === v.formSections.connection);
    await dialog.locator('#cameraIpAddress').fill('10.98.1.2');
    await dialog.locator('#cameraPort').fill('8080');
    await dialog.locator('#cameraRtspString').fill('rtsp://10.98.1.2:554/ch1');
    await openTab(dialog, v.formSections.authentication);
    await dialog.locator('#cameraUserName').fill('viewer');
    await dialog.locator('#cameraPassword').fill('viewer-pass');
    await shot('camera-form-authentication');
    const { status, body } = await submit(page, dialog);
    await gridRow(page, newCamera).waitFor();
    const row = await rowOf(newCamera);
    check('saved with its fields', status === 200 && row.IpAddress === '10.98.1.2' && row.Port === 8080 && row.CameraProducer === 1 && row.CameraTask === 1
      && row.RtspString === 'rtsp://10.98.1.2:554/ch1' && sameIds([row.BuildingId, row.BuildingFloorId], [buildingId, floorId]) && row.DoorTitle === '', JSON.stringify(row));
    check('no direction and no usage are sent', !('ioType' in body) && !('moduleId' in body), Object.keys(body).join(', '));
  });

  await section('edit', async () => {
    const dialog = await openEdit(page, newCamera);
    check('a saved camera has a fourth tab', JSON.stringify(await dialog.getByRole('tab').allInnerTexts()) === JSON.stringify(SAVED_TABS.map((tab) => v.formSections[tab])));
    check('the saved values are shown', await selectedValue(dialog, '#cameraTask') === '1' && await selectedValue(dialog, '#cameraProducer') === '1' && await dialog.locator('#cameraPort').inputValue() === '8080'
      && await selectedLabel(dialog, '#cameraBuilding') === world.buildingTitle && await selectedLabel(dialog, '#cameraFloor') === world.floorTitle);
    check('its building cannot change, and the form says what to do instead', await dialog.locator('#cameraBuilding').isDisabled() && await dialog.locator('#cameraFloor').isEnabled()
      && await dialog.getByText(v.errors['building-cannot-change']).isVisible() && await dialog.getByText(v.fixedAfterSaveHint, { exact: true }).count() === 0);
    await shot('camera-form-edit');
    await chooseOption(dialog, '#cameraTask', { value: '2' });
    await dialog.getByRole('checkbox').uncheck();
    await submit(page, dialog);
    const row = await rowOf(newCamera);
    check('a camera without a door changes its task', row.CameraTask === 2 && row.IsActive === false && row.Port === 8080, JSON.stringify(row));
    const moved = await openEdit(page, newCamera);
    await chooseOption(moved, '#cameraFloor', { value: '' });
    await submit(page, moved);
    check('the floor can be taken off', (await rowOf(newCamera)).BuildingFloorId === '' && (await cellsOf(page, newCamera)).includes('—'), JSON.stringify(await rowOf(newCamera)));
  });

  await section('another building that reaches the server all the same', async () => {
    const before = await rowOf(newCamera);
    await page.route('**/Camera/Save/1', (route) => route.continue({ postData: JSON.stringify({ ...route.request().postDataJSON(), buildingId: other.id }) }));
    const dialog = await openEdit(page, newCamera);
    const refused = await submit(page, dialog);
    await dialog.locator('.alert', { hasText: v.errors['building-cannot-change'] }).waitFor();
    check('the server refuses it and changes nothing', refused.status === 500 && await selectedTab(dialog) === v.formSections.identity && JSON.stringify(await rowOf(newCamera)) === JSON.stringify(before));
    await page.unroute('**/Camera/Save/1');
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'detached' });
  });

  await section('a floor that has gone meanwhile', async () => {
    const goneFloor = await world.addFloor(4, 'طبقه چهار');
    const dialog = await openEdit(page, newCamera);
    await chooseOption(dialog, '#cameraFloor', { value: goneFloor.id });
    await api(`/api/core/BuildingFloor/Delete/${goneFloor.id}`, {});
    const refused = await submit(page, dialog);
    await dialog.getByText(v.errors['floor-not-in-building']).waitFor();
    check('the server refuses it and the form names the reason', refused.status === 500 && await selectedTab(dialog) === v.formSections.identity);
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'detached' });
  });

  await section('a camera that reads for a door', async () => {
    const dialog = await openEdit(page, gate);
    await chooseOption(dialog, '#cameraTask', { value: '1' });
    const refused = await submit(page, dialog);
    await dialog.getByText(v.errors['reads-for-a-door']).waitFor();
    check('its task stays and the form says why', refused.status === 500 && (await rowOf(gate)).CameraTask === 2 && await selectedTab(dialog) === v.formSections.identity);
    await shot('camera-form-reads-for-a-door');
    await chooseOption(dialog, '#cameraTask', { value: '2' });
    await openTab(dialog, v.formSections.connection);
    await dialog.locator('#cameraPort').fill('81');
    check('its other fields change', (await submit(page, dialog)).status === 200 && (await rowOf(gate)).Port === 81 && (await rowOf(gate)).DoorTitle === door.title);

    await gridRow(page, gate).getByRole('button').last().click();
    const confirm = page.getByRole('dialog').last();
    await confirm.getByText(fill(v.deleteConfirm, { title: gate })).waitFor();
    await confirm.getByRole('button', { name: t.common.delete }).click();
    await confirm.getByText(v.errors['in-use']).waitFor();
    check('it is not deleted and the dialog says why', Boolean(await rowOf(gate)));
    await shot('camera-delete-refused');
    await confirm.getByRole('button', { name: t.common.cancel }).click();
    await confirm.waitFor({ state: 'detached' });
  });

  await section('after the door is gone', async () => {
    await api(`/api/core/BuildingDoor/Delete/${door.id}`, {});
    await openPage(page);
    await onlyOwn(page);
    check('the door is no longer named', !(await cellsOf(page, gate)).includes(door.title));
    const dialog = await openEdit(page, gate);
    await chooseOption(dialog, '#cameraTask', { value: '1' });
    check('its task changes', (await submit(page, dialog)).status === 200 && (await rowOf(gate)).CameraTask === 1);
    for (const title of [gate, newCamera]) {
      await gridRow(page, title).getByRole('button').last().click();
      const confirm = page.getByRole('dialog').last();
      await confirm.getByRole('button', { name: t.common.delete }).click();
      await gridRow(page, title).waitFor({ state: 'detached' });
    }
    check('both are deleted', (await allCameras()).length === 0);
  });
}

async function viewOnlyPart({ page }) {
  await openPage(page);
  await onlyOwn(page);
  await gridRow(page, gate).waitFor();
  check('view-only: the rows without buttons', await gridRow(page, gate).getByRole('button').count() === 0 && await page.getByRole('button', { name: v.addButton }).count() === 0
    && await page.getByRole('button', { name: t.cameraService.syncButton }).count() === 0);
}

const languagePart = (language, locale, colorScheme, width) => browserPart(results, `${language} ${colorScheme} ${width}`, async ({ page, shot }) => {
  const texts = locales[language];
  await openPage(page);
  await onlyOwn(page, texts);
  check(`${language} ${width}: the page fits`, await fitsSideways(page.locator('html')));
  await shot(`cameras-page-${language}-${colorScheme}-${width}`);
  await gridRow(page, gate).getByRole('button').first().click();
  const dialog = page.getByRole('dialog', { name: `${texts.cameras.editTitle} - ${gate}` });
  await waitForOptions(dialog, '#cameraBuilding', 1);
  check(`${language} ${width}: the form fits and is translated`, await fitsSideways(dialog) && !/cameras\./.test(await dialog.innerText())
    && JSON.stringify(await dialog.getByRole('tab').allInnerTexts()) === JSON.stringify(SAVED_TABS.map((tab) => texts.cameras.formSections[tab])));
  await shot(`camera-form-${language}-${colorScheme}-${width}`);
}, { language, locale, colorScheme, width });

try {
  await Promise.all([
    browserPart(results, 'the grid', gridPart), languagePart('en', 'en-US', 'dark', 1440), languagePart('ar', 'ar-SA', 'light', 390),
    ...(process.env.GUARDIAN_UI_VIEW_USER
      ? [browserPart(results, 'a view-only user', viewOnlyPart, { user: process.env.GUARDIAN_UI_VIEW_USER, password: process.env.GUARDIAN_UI_VIEW_PASSWORD })] : []),
  ]);
  await browserPart(results, 'add, edit and delete', changePart);
} finally {
  await world.cleanup();
}
finish();
