// Live check of the page «دستگاه‌های ضبط تصویر (NVR)» (/network-video-recorders, pages/NetworkVideoRecordersPage): the grid with its filters,
// the form (add, edit, what it requires and what the server refuses), a recorder that a camera is connected to is not deleted, and the
// button that sends the list to the camera service by hand, here and on the cameras page (a recorder and a camera are also sent by
// themselves after every save, which is the backend's work).
// Test data: access-world.mjs, made and deleted through the API. The camera service itself is not needed: its answers are simulated.
// Needs GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD (admin), GUARDIAN_API_URL and GUARDIAN_UI_URL; optional: GUARDIAN_UI_VIEW_USER /
// GUARDIAN_UI_VIEW_PASSWORD (view-only) and GUARDIAN_UI_LEVEL_USER / GUARDIAN_UI_LEVEL_PASSWORD (a user without this menu).
// node tools/ui-check/network-video-recorders.mjs
import { BASE_URL, openSession } from './session.mjs';
import { createResults, createWorld, fill, filterGrid, fitsSideways, gridRow, locales } from './access-world.mjs';
import { chooseOption, isValid, optionTexts, selectedValue } from './searchable-select.mjs';

const { check, section, finish } = createResults();
const world = await createWorld('Recorders');
const { api, prefix } = world;
const GRID = 'NetworkVideoRecorder/GridView';
const SAVE = '/api/core/NetworkVideoRecorder/Save/';
const t = locales.fa;
const v = t.networkVideoRecorders;
const s = t.cameraService;
const used = `${prefix} ضبط با دوربین`;
const fresh = `${prefix} ضبط تازه`;
const rowOf = async (title) => (await api('/api/core/NetworkVideoRecorder/GridViewData?C=&S=&P=1&I=100000')).rows.find((row) => row.Title === title);

async function openPage(page) {
  const loaded = page.waitForResponse((response) => response.url().includes(GRID));
  await page.goto(`${BASE_URL}/network-video-recorders`, { waitUntil: 'commit' });
  await loaded;
}
const onlyOwn = (page, texts = t) => filterGrid(page, texts, texts.networkVideoRecorders.fields.title, prefix, GRID);
const cellsOf = async (page, title) => (await gridRow(page, title).locator('td').allInnerTexts()).map((text) => text.trim());
const rowButton = (page, title, name) => gridRow(page, title).getByRole('button', { name, exact: true });
async function submit(page, dialog) {
  const answered = page.waitForResponse((response) => response.url().includes(SAVE));
  await dialog.locator('button[type=submit]').click();
  const response = await answered;
  if (response.status() === 200) await dialog.waitFor({ state: 'detached' });
  return { status: response.status(), body: response.request().postDataJSON() };
}
const menuItem = (page) => page.locator('#side-menu-navigation').getByText(t.menu.networkVideoRecorders, { exact: true });
const tile = (dialog, name) => dialog.getByRole('checkbox', { name, exact: true });

try {
  const recorder = await world.addRecorder('ضبط با دوربین', { vendorType: 2, ipAddress: '10.97.0.2', isActive: false, isOnVifSupported: true, description: 'اتاق نگهبانی' });
  await world.addRecorder('ضبط تنها', { vendorType: 9, ipAddress: '10.97.0.3', userName: 'other' });
  await world.addCamera('دوربین', { cameraTask: 1, networkVideoRecorderId: recorder.id, channelNumber: 4 });

  const { page, apiLog, shot, close } = await openSession();
  page.setDefaultTimeout(8000);
  const pageErrors = [];
  page.on('pageerror', (problem) => pageErrors.push(problem.message));

  await section('menu and grid', async () => {
    await page.goto(`${BASE_URL}/cameras`, { waitUntil: 'commit' });
    const item = menuItem(page);
    await item.waitFor();
    const loaded = page.waitForResponse((response) => response.url().includes(GRID));
    await item.click();
    check('the menu opens the page', (await loaded).status() === 200 && new URL(page.url()).pathname === '/network-video-recorders'
      && await page.getByRole('heading', { level: 1, name: v.title, exact: true }).count() === 1);
    await onlyOwn(page);
    const headers = (await page.locator('thead tr.grid-view-headings th').allInnerTexts()).map((text) => text.trim());
    const wanted = ['title', 'vendorType', 'ipAddress', 'userName', 'isOnVifSupported', 'isActive', 'description'].map((key) => v.fields[key]);
    check('its columns, and no password', wanted.every((title) => headers.some((text) => text.startsWith(title))) && !headers.some((text) => text.startsWith(v.fields.password)), headers.join(' | '));
    const cells = await cellsOf(page, used);
    check('a row names its vendor, its state and its description', [v.vendors[2], '10.97.0.2', 'u', t.common.yes, t.common.no, 'اتاق نگهبانی'].every((text) => cells.includes(text)), cells.join(' | '));
    check('nothing for an empty description', (await cellsOf(page, `${prefix} ضبط تنها`)).includes('—'));
    await shot('network-video-recorders-fa');
    for (const [header, text, title] of [[v.fields.ipAddress, '10.97.0.3', `${prefix} ضبط تنها`], [v.fields.userName, 'other', `${prefix} ضبط تنها`], [v.fields.description, 'نگهبانی', used]]) {
      await filterGrid(page, t, header, text, GRID);
      check(`«${header}» = «${text}» finds one row`, await page.locator('tr.grid-view-row').count() === 1 && await gridRow(page, title).count() === 1);
      await filterGrid(page, t, header, '', GRID);
    }
  });

  await section('add', async () => {
    await page.getByRole('button', { name: v.addButton, exact: true }).click();
    const dialog = page.getByRole('dialog', { name: v.addTitle, exact: true });
    await dialog.waitFor();
    check('a new recorder is active and without ONVIF', await tile(dialog, v.fields.isActive).isChecked() && !await tile(dialog, v.fields.isOnVifSupported).isChecked());
    check('31 vendors, by name', (await optionTexts(dialog, '#recorderVendor')).length === 31);
    let sent = 0;
    const watch = (request) => { if (request.url().includes(SAVE)) sent += 1; };
    page.on('request', watch);
    await dialog.locator('button[type=submit]').click();
    await dialog.locator('#recorderTitle').fill(fresh);
    await dialog.locator('button[type=submit]').click();
    check('the vendor is required', !await isValid(dialog, '#recorderVendor'));
    await chooseOption(dialog, '#recorderVendor', { search: 'Dah', label: 'Dahua' });
    for (const [field, value] of [['#recorderIpAddress', '10.97.1.2'], ['#recorderUserName', 'admin'], ['#recorderPassword', ' pass word ']]) {
      await dialog.locator('button[type=submit]').click();
      check(`${field} is required`, await dialog.locator(field).evaluate((input) => !input.validity.valid));
      await dialog.locator(field).fill(value);
    }
    page.off('request', watch);
    check('nothing was sent before', sent === 0, String(sent));
    await tile(dialog, v.fields.isOnVifSupported).check();
    await dialog.locator('#recorderDescription').fill('خط یک\nخط دو');
    await shot('network-video-recorder-form');
    const { status, body } = await submit(page, dialog);
    await gridRow(page, fresh).waitFor();
    const row = await rowOf(fresh);
    check('saved with its fields; the password keeps its blanks', status === 200 && row.VendorType === 1 && row.IpAddress === '10.97.1.2' && row.UserName === 'admin' && row.Password === ' pass word '
      && row.IsOnVifSupported === true && row.IsActive === true && row.Description === 'خط یک\nخط دو', JSON.stringify({ row, body }));
  });

  await section('edit', async () => {
    await rowButton(page, fresh, v.editTitle).click();
    let dialog = page.getByRole('dialog', { name: `${v.editTitle} - ${fresh}`, exact: true });
    await dialog.waitFor();
    check('the saved values are shown', await selectedValue(dialog, '#recorderVendor') === '1' && await dialog.locator('#recorderIpAddress').inputValue() === '10.97.1.2'
      && await dialog.locator('#recorderPassword').inputValue() === ' pass word ' && await dialog.locator('#recorderDescription').inputValue() === 'خط یک\nخط دو' && await tile(dialog, v.fields.isOnVifSupported).isChecked());
    await dialog.locator('#recorderIpAddress').fill('300.1.1.1');
    const refused = await submit(page, dialog);
    await dialog.getByText(v.errors['ip-invalid']).waitFor();
    check('the server refuses a wrong address and the form names the reason', refused.status === 500 && (await rowOf(fresh)).IpAddress === '10.97.1.2');
    await shot('network-video-recorder-form-refused');
    await dialog.locator('#recorderIpAddress').fill('10.97.1.9');
    await chooseOption(dialog, '#recorderVendor', { value: '31' });
    await tile(dialog, v.fields.isActive).uncheck();
    await dialog.locator('#recorderDescription').fill('');
    await submit(page, dialog);
    const row = await rowOf(fresh);
    check('the change is saved and the list shows it', row.IpAddress === '10.97.1.9' && row.VendorType === 31 && row.IsActive === false && row.Description === '' && (await cellsOf(page, fresh)).includes(v.vendors[31]), JSON.stringify(row));

    await page.getByRole('button', { name: v.addButton, exact: true }).click();
    dialog = page.getByRole('dialog', { name: v.addTitle, exact: true });
    check('the next new form is empty', await dialog.locator('#recorderTitle').inputValue() === '' && await selectedValue(dialog, '#recorderVendor') === '' && await dialog.getByText(v.errors['ip-invalid']).count() === 0);
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'detached' });
  });

  await section('delete', async () => {
    await rowButton(page, used, t.common.delete).click();
    let confirm = page.getByRole('dialog').last();
    await confirm.getByText(fill(v.deleteConfirm, { title: used })).waitFor();
    await confirm.getByRole('button', { name: t.common.delete, exact: true }).click();
    await confirm.getByText(v.errors['in-use']).waitFor();
    check('a recorder with a camera stays and the window says why', Boolean(await rowOf(used)));
    await shot('network-video-recorder-delete-refused');
    await confirm.getByRole('button', { name: t.common.cancel, exact: true }).click();
    await confirm.waitFor({ state: 'detached' });
    await rowButton(page, fresh, t.common.delete).click();
    confirm = page.getByRole('dialog').last();
    check('the next window has no old error', await confirm.getByText(v.errors['in-use']).count() === 0);
    await confirm.getByRole('button', { name: t.common.delete, exact: true }).click();
    await gridRow(page, fresh).waitFor({ state: 'detached' });
    check('a recorder without a camera is deleted', !await rowOf(fresh));
  });

  for (const [route, list, call] of [['/network-video-recorders', 'networkVideoRecorders', 'RegisterNvrs'], ['/cameras', 'cameras', 'RegisterCameras']]) {
    await section(`${route}: sending the list by hand`, async () => {
      if (new URL(page.url()).pathname !== route) await page.goto(`${BASE_URL}${route}`, { waitUntil: 'commit' });
      const url = `**/${call}`;
      const button = page.getByRole('button', { name: s.syncButton, exact: true });
      const calls = () => apiLog.filter((entry) => entry.url.endsWith(call)).length;
      await button.click();
      let dialog = page.getByRole('dialog').last();
      await dialog.getByText(s.confirm[list]).waitFor();
      await dialog.getByRole('heading', { name: s.syncButton, exact: true }).waitFor();
      await dialog.getByRole('button', { name: t.common.cancel, exact: true }).click();
      await dialog.waitFor({ state: 'detached' });
      check(`${route}: it asks first, and cancel sends nothing`, calls() === 0);

      await button.click();
      dialog = page.getByRole('dialog').last();
      const send = dialog.getByRole('button', { name: s.send, exact: true });
      await page.route(url, (request) => request.abort());
      await send.click();
      await dialog.getByText(s.errors['network-error']).waitFor();
      await page.unroute(url);
      await page.route(url, (request) => request.fulfill({ status: 500, contentType: 'application/json', body: '{"errorCodes":[10009002]}' }));
      await send.click();
      await dialog.getByText(s.errors.unknown).waitFor();
      check(`${route}: a camera service that is off is named and the window stays`, await dialog.getByText(s.errors['network-error']).count() === 0 && await page.getByText(s.done[list]).count() === 0);
      await shot(`camera-service-refused-${list}`);
      await page.unroute(url);
      await page.route(url, (request) => request.fulfill({ status: 200, body: '' }));
      await send.click();
      await dialog.waitFor({ state: 'detached' });
      await page.getByText(s.done[list]).waitFor();
      await shot(`camera-service-sent-${list}`);
      await page.unroute(url);
      const answered = page.waitForResponse((response) => response.url().endsWith(call), { timeout: 60000 });
      await button.click();
      dialog = page.getByRole('dialog').last();
      await dialog.waitFor();
      check(`${route}: a new question takes the old result away`, await page.getByText(s.done[list]).count() === 0 && await dialog.getByText(s.errors.unknown).count() === 0);
      await send.click();
      const real = await answered;
      // The real answer depends on the camera service of this backend: it took the list, or the window says that it did not arrive.
      await (real.status() === 200 ? page.getByText(s.done[list]) : dialog.getByText(s.errors.unknown)).waitFor();
      check(`${route}: the real call goes to the server and its answer is shown`, [200, 500].includes(real.status()), String(real.status()));
      if (real.status() !== 200) await page.keyboard.press('Escape');
    });
  }
  check('no page error', pageErrors.length === 0, pageErrors.join(' | '));
  await close();

  if (process.env.GUARDIAN_UI_VIEW_USER) {
    await section('a view-only user', async () => {
      const session = await openSession({ user: process.env.GUARDIAN_UI_VIEW_USER, password: process.env.GUARDIAN_UI_VIEW_PASSWORD });
      try {
        session.page.setDefaultTimeout(15000);
        await openPage(session.page);
        await onlyOwn(session.page);
        await gridRow(session.page, used).waitFor();
        check('view-only: the rows, without a button to change or to send', await gridRow(session.page, used).getByRole('button').count() === 0
          && await session.page.getByRole('button', { name: v.addButton }).count() === 0 && await session.page.getByRole('button', { name: s.syncButton }).count() === 0);
        await session.shot('network-video-recorders-view-only');
      } finally {
        await session.close();
      }
    });
  }
  if (process.env.GUARDIAN_UI_LEVEL_USER) {
    await section('a user without the menu', async () => {
      const session = await openSession({ user: process.env.GUARDIAN_UI_LEVEL_USER, password: process.env.GUARDIAN_UI_LEVEL_PASSWORD });
      try {
        session.page.setDefaultTimeout(15000);
        check('no menu item', await menuItem(session.page).count() === 0);
        await session.page.goto(`${BASE_URL}/network-video-recorders`, { waitUntil: 'commit' });
        await session.page.waitForTimeout(1500);
        check('and the page does not open by its address', await session.page.getByRole('heading', { level: 1, name: v.title, exact: true }).count() === 0 && !session.apiLog.some(({ url }) => url.includes('NetworkVideoRecorder/')));
      } finally {
        await session.close();
      }
    });
  }
  await Promise.all([['en', 'en-US', 'dark', 1440], ['ar', 'ar-SA', 'light', 390]].map(([language, locale, colorScheme, width]) =>
    section(`${language} ${width}`, async () => {
      const texts = locales[language].networkVideoRecorders;
      const session = await openSession({ locale, colorScheme });
      try {
        session.page.setDefaultTimeout(15000);
        await session.page.evaluate((code) => localStorage.setItem('guardian.language', code), language);
        await session.page.setViewportSize({ width, height: 900 });
        await openPage(session.page);
        await onlyOwn(session.page, locales[language]);
        check(`${language} ${width}: the page fits and is translated`, await fitsSideways(session.page.locator('html')) && !/networkVideoRecorders\.|cameraService\./.test(await session.page.locator('main').innerText()));
        await session.shot(`network-video-recorders-${language}-${colorScheme}-${width}`);
        await rowButton(session.page, used, texts.editTitle).click();
        const dialog = session.page.getByRole('dialog', { name: `${texts.editTitle} - ${used}`, exact: true });
        await dialog.waitFor();
        check(`${language} ${width}: the form fits and is translated`, await fitsSideways(dialog) && !/networkVideoRecorders\./.test(await dialog.innerText()) && (await dialog.innerText()).includes(texts.fields.isOnVifSupported));
        await session.shot(`network-video-recorder-form-${language}-${colorScheme}-${width}`);
      } finally {
        await session.close();
      }
    })));
} finally {
  await world.cleanup();
}
finish();
