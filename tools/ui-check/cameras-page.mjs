// Live check of the page «دوربین‌ها» (/cameras, pages/CamerasPage) and its form (CameraFormDialog): a camera has no direction and no
// usage (the door has them), the grid names the door a plate camera reads for, and such a camera neither changes its task nor is
// deleted while the door has it.
// Test data: access-world.mjs and a parking, all made and deleted through the API.
// Needs GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD (admin), GUARDIAN_API_URL and GUARDIAN_UI_URL; optional: GUARDIAN_UI_VIEW_USER /
// GUARDIAN_UI_VIEW_PASSWORD (view-only). node tools/ui-check/cameras-page.mjs
import { BASE_URL, openSession } from './session.mjs';
import { createResults, createWorld, fill, filterGrid, fitsSideways, gridRow, locales, openTab, sameIds, selectedTab } from './access-world.mjs';
import { chooseOption, isValid, optionTexts, selectedValue, waitForOptions } from './searchable-select.mjs';

const { check, section, finish } = createResults();
const world = await createWorld('Cameras');
const { api, prefix, location } = world;
const GRID = 'Camera/GridView';
const t = locales.fa;
const v = t.cameras;
const parkingTitle = `${prefix} پارکینگ`;
const gate = `${prefix} پلاک خوان درب`;
const newCamera = `${prefix} دوربین تازه`;
const allCameras = async () => (await api('/api/core/Camera/GetAllCameras')).filter((row) => row.title.startsWith(prefix));
const rowOf = async (title) => (await api(`/api/core/Camera/GridViewData?C=&S=&P=1&I=100000`)).rows.find((row) => row.Title === title);
async function cleanup() {
  await world.cleanup(); // the doors go first: a camera and a parking that a door uses are not deleted
  for (const camera of await allCameras()) await api(`/api/core/Camera/Delete/${camera.id}`, {});
  for (const row of (await api('/api/core/Parking/GetAll')).filter((parking) => parking.title === parkingTitle)) await api(`/api/core/Parking/Delete/${row.id}`, {});
}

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
  await waitForOptions(dialog, '#cameraLocation', 1);
  return dialog;
}

try {
  for (const camera of await allCameras()) await api(`/api/core/Camera/Delete/${camera.id}`, {});
  for (const row of (await api('/api/core/Parking/GetAll')).filter((parking) => parking.title === parkingTitle)) await api(`/api/core/Parking/Delete/${row.id}`, {});
  await api('/api/core/Parking/Add', { locationId: location.id, title: parkingTitle });
  const parking = (await api('/api/core/Parking/GetAll')).find((row) => row.title === parkingTitle);
  await api('/api/core/Camera/Save/0', {
    title: gate, ipAddress: '10.98.1.1', port: 80, userName: 'u', password: 'p', locationId: location.id, cameraProducer: 2, cameraTask: 2, cameraSettingsInJson: '{}', isActive: true,
  });
  const gateCamera = (await allCameras()).find((row) => row.title === gate);
  const door = await world.addDoor(3, 'درب پارکینگ', { doorUsage: 3, parkingId: parking.id, readerCameraId: gateCamera.id, readerDevice: null });

  const { page, shot, close } = await openSession();
  page.setDefaultTimeout(8000);
  const pageErrors = [];
  page.on('pageerror', (problem) => pageErrors.push(problem.message));

  await section('grid', async () => {
    await openPage(page);
    await onlyOwn(page);
    const headers = await headersOf(page);
    check('columns: the door, without direction and usage', ['title', 'ipAddress', 'port', 'location', 'cameraProducer', 'cameraTask', 'door', 'isActive'].every((key) => headers.some((text) => text.startsWith(v.fields[key])))
      && !headers.some((text) => /ورود و خروج|ماژول/.test(text)), headers.join(' | '));
    const cells = await cellsOf(page, gate);
    check('a plate camera names its door', cells.includes(door.title) && cells.includes(v.cameraTasks[2]) && cells.includes(v.cameraProducers[2]), cells.join(' | '));
    await filterGrid(page, t, v.fields.door, door.title, GRID);
    check('the door filters the rows', await page.locator('tr.grid-view-row').count() === 1 && await gridRow(page, gate).count() === 1);
    await shot('cameras-page-fa');
    await filterGrid(page, t, v.fields.door, '', GRID);
  });

  await section('add', async () => {
    await page.getByRole('button', { name: v.addButton }).click();
    const dialog = page.getByRole('dialog', { name: v.addTitle });
    check('three tabs, no configuration', JSON.stringify(await dialog.getByRole('tab').allInnerTexts()) === JSON.stringify(['identity', 'connection', 'authentication'].map((tab) => v.formSections[tab])));
    await waitForOptions(dialog, '#cameraLocation', 1);
    check('the tasks: monitoring and plate recognition', JSON.stringify(await optionTexts(dialog, '#cameraTask')) === JSON.stringify([v.cameraTasks[1], v.cameraTasks[2]]));
    check('no field of a door', await dialog.getByText(/ورود و خروج|ماژول|کاربری درب/).count() === 0);
    await dialog.locator('#cameraTitle').fill(newCamera);
    let sent = false;
    const watch = (request) => { if (request.url().includes('/Camera/Save/')) sent = true; };
    page.on('request', watch);
    await dialog.locator('button[type=submit]').click();
    await page.waitForTimeout(300);
    page.off('request', watch);
    check('without a location nothing is sent', !sent && !await isValid(dialog, '#cameraLocation') && await selectedTab(dialog) === v.formSections.identity);
    await chooseOption(dialog, '#cameraLocation', { value: location.id });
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
      && row.RtspString === 'rtsp://10.98.1.2:554/ch1' && sameIds([row.LocationId], [location.id]) && row.DoorTitle === '', JSON.stringify(row));
    check('no direction and no usage are sent', !('ioType' in body) && !('moduleId' in body), Object.keys(body).join(', '));
  });

  await section('edit', async () => {
    const dialog = await openEdit(page, newCamera);
    check('the saved values are shown', await selectedValue(dialog, '#cameraTask') === '1' && await selectedValue(dialog, '#cameraProducer') === '1' && await dialog.locator('#cameraPort').inputValue() === '8080');
    await chooseOption(dialog, '#cameraTask', { value: '2' });
    await dialog.getByRole('checkbox').uncheck();
    await submit(page, dialog);
    const row = await rowOf(newCamera);
    check('a camera without a door changes its task', row.CameraTask === 2 && row.IsActive === false && row.Port === 8080, JSON.stringify(row));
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
  check('no page error', pageErrors.length === 0, pageErrors.join(' | '));
  await close();

  await api('/api/core/Camera/Save/0', {
    title: gate, ipAddress: '10.98.1.1', port: 80, userName: 'u', password: 'p', locationId: location.id, cameraProducer: 3, cameraTask: 2, cameraSettingsInJson: '{}', isActive: true,
  });
  if (process.env.GUARDIAN_UI_VIEW_USER) {
    await section('a view-only user', async () => {
      const session = await openSession({ user: process.env.GUARDIAN_UI_VIEW_USER, password: process.env.GUARDIAN_UI_VIEW_PASSWORD });
      session.page.setDefaultTimeout(15000);
      await openPage(session.page);
      await onlyOwn(session.page);
      await gridRow(session.page, gate).waitFor();
      check('view-only: the rows without buttons', await gridRow(session.page, gate).getByRole('button').count() === 0 && await session.page.getByRole('button', { name: v.addButton }).count() === 0);
      await session.close();
    });
  }
  await Promise.all([['en', 'en-US', 'dark', 1440], ['ar', 'ar-SA', 'light', 390]].map(([language, locale, colorScheme, width]) =>
    section(`${language} ${width}`, async () => {
      const texts = locales[language];
      const session = await openSession({ locale, colorScheme });
      session.page.setDefaultTimeout(15000);
      await session.page.evaluate((code) => localStorage.setItem('guardian.language', code), language);
      await session.page.setViewportSize({ width, height: 900 });
      await openPage(session.page);
      await onlyOwn(session.page, texts);
      check(`${language} ${width}: the page fits`, await fitsSideways(session.page.locator('html')));
      await session.shot(`cameras-page-${language}-${colorScheme}-${width}`);
      await gridRow(session.page, gate).getByRole('button').first().click();
      const dialog = session.page.getByRole('dialog', { name: `${texts.cameras.editTitle} - ${gate}` });
      await waitForOptions(dialog, '#cameraLocation', 1);
      check(`${language} ${width}: the form fits and is translated`, await fitsSideways(dialog) && !/cameras\./.test(await dialog.innerText())
        && JSON.stringify(await dialog.getByRole('tab').allInnerTexts()) === JSON.stringify(['identity', 'connection', 'authentication'].map((tab) => texts.cameras.formSections[tab])));
      await session.shot(`camera-form-${language}-${colorScheme}-${width}`);
      await session.close();
    })));
} finally {
  await cleanup();
}
finish();
