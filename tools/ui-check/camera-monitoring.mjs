// Live check of «مانیتورینگ دوربین» (/camera-monitoring): the wall of live camera pictures.
//
// What the test environment needs:
//   - the backend with MediamtxServiceSettings pointing at a running live server (MediaMTX), and CORS for GUARDIAN_UI_URL;
//   - an admin (GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD) who sees these cameras:
//       «دوربین لابی», «دوربین ورودی پارکینگ» (task: plate reader), «دوربین پشت بام»   -> RTSP addresses that really give a picture
//       «دوربین راهرو طبقه سوم»                                                      -> an RTSP address nobody answers on
//       «دوربین حیاط»                                                                -> a reachable camera with a wrong stream path
//       «دوربین درب پشتی»                                                            -> a reachable camera with a wrong password
//       «دوربین انبار»                                                               -> no RTSP address
//       «دوربین قدیمی»                                                               -> inactive
//   - the users of the permission part, all with GUARDIAN_UI_TEST_PASSWORD:
//       pw_view_1007 (menu 1007 view), pw_none (no camera menu), live_limited (menu 1007, no access to the building of
//       «دوربین پشت بام»), live_cammgr (menu 1001 only).
//   - optional MEDIAMTX_DIR (a folder with mediamtx.exe and mediamtx.yml): the script then runs the live server itself and also checks what
//     the page does while the live server is down and after it was restarted. Without it those parts are skipped.
//
// Usage: GUARDIAN_UI_URL=... GUARDIAN_UI_USER=... GUARDIAN_UI_PASSWORD=... GUARDIAN_UI_TEST_PASSWORD=... [MEDIAMTX_DIR=...]
//        node tools/ui-check/camera-monitoring.mjs
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { BASE_URL, OUT_DIR, openSession } from './session.mjs';

const locales = Object.fromEntries(['fa', 'en', 'ar'].map((language) => [
  language, JSON.parse(readFileSync(new URL(`../../src/i18n/locales/${language}.json`, import.meta.url), 'utf8')),
]));
const fa = locales.fa;
const m = fa.cameraMonitoring;
const testPassword = process.env.GUARDIAN_UI_TEST_PASSWORD;
const liveServerDir = process.env.MEDIAMTX_DIR;

const LOBBY = 'دوربین لابی';
const PARKING = 'دوربین ورودی پارکینگ';
const ROOF = 'دوربین پشت بام';
const CORRIDOR = 'دوربین راهرو طبقه سوم';
const YARD = 'دوربین حیاط';
const BACK_DOOR = 'دوربین درب پشتی';
const STORE = 'دوربین انبار';
const OLD = 'دوربین قدیمی';
const WORKING = [LOBBY, PARKING, ROOF];

let passed = 0;
let failed = 0;
function check(name, ok, detail = '') {
  if (ok) passed += 1; else failed += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${!ok && detail !== '' ? ` — ${detail}` : ''}`);
}

// ---------------------------------------------------------------- the live server (only with MEDIAMTX_DIR)

let liveServer = null;

async function startLiveServer() {
  liveServer = spawn(join(liveServerDir, 'mediamtx.exe'), ['mediamtx.yml'], { cwd: liveServerDir, stdio: 'ignore' });
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const isUp = await fetch('http://127.0.0.1:8888/', { signal: AbortSignal.timeout(1000) }).then(() => true, () => false);
    if (isUp) return;
    await new Promise((resolve) => { setTimeout(resolve, 250); });
  }
  throw new Error('The live server did not start');
}

async function stopLiveServer() {
  if (!liveServer || liveServer.exitCode !== null) return;
  liveServer.kill();
  await once(liveServer, 'exit');
}

// ---------------------------------------------------------------- page helpers

const tiles = (page) => page.getByTestId('camera-tile');
const tile = (page, title) => tiles(page).filter({ has: page.getByTestId('camera-tile-title').getByText(title, { exact: true }) });
const listItem = (page, title) => page.getByTestId('camera-list-item').filter({ hasText: title });
const statusOf = (page, title) => tile(page, title).getAttribute('data-status');

async function waitStatus(page, title, status, timeout = 60000) {
  await page.waitForFunction(([wanted, cameraTitle]) => [...document.querySelectorAll('[data-testid=camera-tile]')]
    .some((node) => node.querySelector('[data-testid=camera-tile-title]')?.textContent === cameraTitle && node.dataset.status === wanted),
  [status, title], { timeout }).catch(() => {});
  return (await statusOf(page, title)) === status;
}

/** The picture really moves: the play position goes on and the video has a size. */
async function isPlaying(page, title) {
  const video = tile(page, title).locator('video');
  if (await video.count() === 0) return false;
  const before = await video.evaluate((node) => node.currentTime);
  await page.waitForTimeout(2500);
  const after = await video.evaluate((node) => ({ time: node.currentTime, width: node.videoWidth, paused: node.paused }));
  return after.time > before + 1 && after.width > 0 && !after.paused;
}

async function openWall(page) {
  await page.goto(`${BASE_URL}/camera-monitoring`, { waitUntil: 'commit' });
  await page.getByTestId('wall-summary').waitFor({ timeout: 30000 });
}

/** Brings the saved view back to the default: every camera, automatic columns, the list open. */
async function resetView(page) {
  if (await page.locator('#camera-wall-list').count() === 0) await page.getByTestId('toggle-camera-list').click();
  await page.getByTestId('camera-list-all').click();
  await page.getByTestId('columns-auto').click();
  await page.waitForTimeout(1500);
}

const gridColumnCount = (page) => page.getByTestId('camera-wall').locator('.grid').evaluate(
  (node) => getComputedStyle(node).gridTemplateColumns.split(' ').length,
);

const liveViewCalls = (apiLog) => apiLog.filter(({ url }) => url.includes('/Camera/GetLiveViewModel/')).length;

/** Whether the side menu offers the page: asked through the menu search, so a closed menu group does not hide it. */
async function menuHas(page, title) {
  const search = page.locator('#dashboard-side-menu input').first();
  await search.fill(title);
  await page.waitForTimeout(400);
  const found = await page.locator('#dashboard-side-menu').getByText(title, { exact: true }).count() > 0;
  await search.fill('');
  return found;
}

/** Waits until every one of the cameras really plays. */
async function allPlaying(page, titles, timeout) {
  const deadline = Date.now() + timeout;
  for (;;) {
    const playing = [];
    for (const title of titles) playing.push(await statusOf(page, title) === 'live' && await isPlaying(page, title));
    if (playing.every(Boolean)) return true;
    if (Date.now() > deadline) return false;
    await page.waitForTimeout(1000);
  }
}

async function withSession(options, name, run) {
  const session = await openSession(options);
  session.page.setDefaultTimeout(20000);
  try {
    await run(session);
  } catch (error) {
    failed += 1;
    console.log(`FAIL (exception, ${name})`, error.message.split('\n')[0]);
    await session.shot(`camera-monitoring-99-${name}`).catch(() => {});
  } finally {
    await session.close();
  }
}

// ---------------------------------------------------------------- the admin: the wall and everything on it

if (liveServerDir) await startLiveServer();

await withSession({}, 'admin', async ({ page, shot, apiLog }) => {
  // How often the browser asked the live server for each camera's play list.
  const playListRequests = [];
  page.on('request', (request) => {
    if (/\/cam_[0-9a-f-]+\/index\.m3u8/.test(request.url())) playListRequests.push(request.url());
  });
  // A headless browser has no screen to keep on: the locks that the page holds are counted.
  await page.addInitScript(() => {
    window.screenLocks = 0;
    WakeLock.prototype.request = async () => {
      window.screenLocks += 1;
      return { released: false, release: async () => { window.screenLocks -= 1; } };
    };
  });

  check('the menu has «مانیتورینگ دوربین»', await menuHas(page, fa.menu.cameraMonitoring));
  await openWall(page);
  await resetView(page);
  await openWall(page);

  check('the page keeps the screen on', await page.evaluate(() => window.screenLocks) === 1);
  check('seven tiles: every active camera', await tiles(page).count() === 7, String(await tiles(page).count()));
  check('the inactive camera is not on the wall or in the list', await tile(page, OLD).count() === 0 && await listItem(page, OLD).count() === 0);

  for (const title of WORKING) check(`«${title}» goes live`, await waitStatus(page, title, 'live', 90000), await statusOf(page, title));
  for (const title of WORKING) check(`«${title}»: the picture moves`, await isPlaying(page, title));
  check('a live tile has the LIVE badge', (await tile(page, LOBBY).getByTestId('camera-tile-live').innerText()).trim() === m.tile.live);
  check('the plate reader camera has its badge', (await tile(page, PARKING).innerText()).includes(m.tile.plate)
    && !(await tile(page, LOBBY).innerText()).includes(m.tile.plate));

  check('unreachable camera: error tile', await waitStatus(page, CORRIDOR, 'error'));
  check('unreachable camera: says the camera does not answer',
    (await tile(page, CORRIDOR).getByTestId('camera-tile-error').innerText()).includes(m.errors.cameraUnreachable.title));
  check('wrong stream path: error tile', await waitStatus(page, YARD, 'error', 90000));
  check('wrong stream path: says no picture came',
    (await tile(page, YARD).getByTestId('camera-tile-error').innerText()).includes(m.errors.streamUnavailable.title)
    && (await tile(page, YARD).getByTestId('camera-tile-error-hint').innerText()).includes('HTTP 500'));
  check('wrong password: error tile', await waitStatus(page, BACK_DOOR, 'error', 90000));
  check('wrong password: says no picture came',
    (await tile(page, BACK_DOOR).getByTestId('camera-tile-error').innerText()).includes(m.errors.streamUnavailable.title));
  check('camera without an address: its own state', await statusOf(page, STORE) === 'no-address'
    && (await tile(page, STORE).getByTestId('camera-tile-error').innerText()).includes(m.errors.noAddress.title));
  check('camera without an address: nothing to reload', await tile(page, STORE).getByTestId('camera-tile-reload-text').count() === 0);
  check('an error tile offers «دریافت دوباره تصویر»', (await tile(page, YARD).getByTestId('camera-tile-reload-text').innerText()).trim() === m.tile.reload);
  // The whole error, with its button, is inside the tile whatever the size of the tile.
  for (const title of [YARD, CORRIDOR, STORE]) {
    const fits = await tile(page, title).evaluate((node) => {
      const box = node.getBoundingClientRect();
      return [...node.querySelectorAll('[role=alert] > *')].filter((part) => getComputedStyle(part).display !== 'none')
        .every((part) => { const inner = part.getBoundingClientRect(); return inner.top >= box.top + 36 && inner.bottom <= box.bottom + 0.5; });
    });
    check(`«${title}»: the error fits in the tile, below its title`, fits);
  }

  const summary = await page.getByTestId('wall-summary').innerText();
  check('the summary counts the cameras and the live pictures', summary === m.summaryAll.replace('{{total}}', '۷').replace('{{live}}', '۳'), summary);
  check('the live server chip says it is available', await page.getByTestId('live-server-status').getAttribute('data-status') === 'up');
  check('the clock runs', /[۰-۹]{2}:[۰-۹]{2}:[۰-۹]{2}/.test(await page.getByTestId('wall-clock').innerText()));
  check('no raw translation key on the page', !(await page.locator('main').innerText()).includes('cameraMonitoring.'));
  await shot('camera-monitoring-01-wall-fa-light');

  // A camera whose picture never came is not asked for again by itself, so a wrong password never locks the camera's account.
  const backDoorId = await tile(page, BACK_DOOR).getAttribute('data-camera-id');
  const backDoorRequests = () => playListRequests.filter((url) => url.includes(`cam_${backDoorId}/`)).length;
  const requestsAtError = backDoorRequests();
  await page.waitForTimeout(12000);
  check('wrong password: the page does not ask the live server again by itself', backDoorRequests() === requestsAtError && requestsAtError > 0,
    `${requestsAtError} -> ${backDoorRequests()}`);

  // The list: search and choosing the cameras of the wall.
  check('the list has every active camera', await page.getByTestId('camera-list-item').count() === 7);
  check('the list shows what each camera does', await listItem(page, LOBBY).getAttribute('data-status') === 'live'
    && await listItem(page, YARD).getAttribute('data-status') === 'error' && await listItem(page, STORE).getAttribute('data-status') === 'no-address');
  await page.getByPlaceholder(m.list.search).fill('انبار');
  check('search by camera name', await page.getByTestId('camera-list-item').count() === 1, String(await page.getByTestId('camera-list-item').count()));
  await page.getByPlaceholder(m.list.search).fill('پاركينگ');
  check('search by building or floor, with Arabic letters typed', await page.getByTestId('camera-list-item').count() === 2, String(await page.getByTestId('camera-list-item').count()));
  await page.getByPlaceholder(m.list.search).fill('چیزی که نیست');
  check('search without a match says so', (await page.getByTestId('camera-list').innerText()).includes(m.list.noMatch));
  await page.getByPlaceholder(m.list.search).fill('');

  const callsBeforeSelect = liveViewCalls(apiLog);
  await listItem(page, LOBBY).click();
  await listItem(page, PARKING).click();
  check('two chosen cameras: two tiles', await tiles(page).count() === 2);
  // The first click left only that camera on the wall, so the second camera came back with a new address; the first was never interrupted.
  check('the first chosen camera keeps playing; only the camera that came back asks for an address', await isPlaying(page, LOBBY)
    && liveViewCalls(apiLog) === callsBeforeSelect + 1, `${callsBeforeSelect} -> ${liveViewCalls(apiLog)}`);
  check('the camera that came back plays again', await waitStatus(page, PARKING, 'live') && await isPlaying(page, PARKING));
  check('a camera that is not on the wall is marked so in the list', await listItem(page, ROOF).getAttribute('data-status') === 'off-wall');
  const someSummary = await page.getByTestId('wall-summary').innerText();
  check('the summary says two of seven', someSummary === m.summarySome.replace('{{shown}}', '۲').replace('{{total}}', '۷').replace('{{live}}', '۲'), someSummary);
  await shot('camera-monitoring-02-two-cameras');

  // Columns.
  await page.getByTestId('columns-1').click();
  check('one column', await gridColumnCount(page) === 1 && await page.getByTestId('camera-wall').getAttribute('data-columns') === '1');
  await page.getByTestId('columns-2').click();
  check('two columns', await gridColumnCount(page) === 2);

  // The view is kept in the user's profile.
  await page.waitForTimeout(1500);
  await openWall(page);
  await tiles(page).first().waitFor();
  check('after opening the page again: the same two cameras', await tiles(page).count() === 2 && await tile(page, LOBBY).count() === 1 && await tile(page, PARKING).count() === 1);
  check('after opening the page again: the same columns', await page.getByTestId('columns-2').getAttribute('aria-pressed') === 'true');
  check('after opening the page again: the pictures come back', await waitStatus(page, LOBBY, 'live') && await waitStatus(page, PARKING, 'live'));

  await page.getByTestId('toggle-camera-list').click();
  check('the list can be hidden', await page.locator('#camera-wall-list').count() === 0);
  await page.waitForTimeout(1500);
  await openWall(page);
  await tiles(page).first().waitFor();
  check('a hidden list stays hidden after opening the page again', await page.locator('#camera-wall-list').count() === 0);
  await resetView(page);
  check('«همه دوربین‌ها» brings every camera back', await tiles(page).count() === 7);
  for (const title of WORKING) await waitStatus(page, title, 'live', 90000);
  await waitStatus(page, YARD, 'error', 90000);
  await waitStatus(page, BACK_DOOR, 'error', 90000);

  // Focus: one camera large, the others stay on the wall and nothing connects again.
  const callsBeforeFocus = liveViewCalls(apiLog);
  await tile(page, PARKING).hover();
  await tile(page, PARKING).getByRole('button', { name: m.tile.focusOf.replace('{{title}}', PARKING) }).click();
  const focusedBox = await tile(page, PARKING).boundingBox();
  const lobbyBox = await tile(page, LOBBY).boundingBox();
  const wallBox = await page.getByTestId('camera-wall').boundingBox();
  check('focus: the camera is first and as wide as the wall', focusedBox.y < lobbyBox.y && focusedBox.width > wallBox.width - 2,
    JSON.stringify({ focusedBox, lobbyBox, wallBox }));
  const focusPlaying = [await isPlaying(page, PARKING), await isPlaying(page, LOBBY), await isPlaying(page, ROOF)];
  check('focus: every picture goes on, also the ones pushed out of view, without a new address', focusPlaying.every(Boolean)
    && liveViewCalls(apiLog) === callsBeforeFocus, `${JSON.stringify(focusPlaying)} ${callsBeforeFocus} -> ${liveViewCalls(apiLog)}`);
  await page.mouse.move(5, 5);
  await shot('camera-monitoring-03-focus');
  await tile(page, PARKING).hover();
  await tile(page, PARKING).getByRole('button', { name: m.tile.unfocusOf.replace('{{title}}', PARKING) }).click();
  check('focus off: back in the grid', (await tile(page, PARKING).boundingBox()).width < wallBox.width - 2);

  // Reload of one tile.
  const callsBeforeReload = liveViewCalls(apiLog);
  await tile(page, ROOF).hover();
  await tile(page, ROOF).getByRole('button', { name: m.tile.reloadOf.replace('{{title}}', ROOF) }).click();
  check('reload of a tile: connects', await waitStatus(page, ROOF, 'connecting', 5000));
  check('reload of a tile: live again with a new address', await waitStatus(page, ROOF, 'live') && liveViewCalls(apiLog) === callsBeforeReload + 1
    && await isPlaying(page, ROOF));

  // Another user who opens the wall does not disturb the pictures of this one.
  await page.evaluate(() => {
    window.statusChanges = [];
    for (const node of document.querySelectorAll('[data-testid=camera-tile]')) {
      new MutationObserver(() => window.statusChanges.push(node.dataset.status)).observe(node, { attributes: true, attributeFilter: ['data-status'] });
    }
  });
  await withSession({ user: 'pw_view_1007', password: testPassword }, 'second-viewer', async (second) => {
    await openWall(second.page);
    for (const title of WORKING) await waitStatus(second.page, title, 'live', 90000);
    check('a second viewer gets the same pictures', await isPlaying(second.page, LOBBY));
  });
  check('a second viewer does not interrupt the first one', (await page.evaluate(() => window.statusChanges.length)) === 0 && await isPlaying(page, LOBBY),
    JSON.stringify(await page.evaluate(() => window.statusChanges)));

  // Full screen.
  await page.getByTestId('enter-fullscreen').click();
  const isFullscreen = await page.getByTestId('exit-fullscreen').waitFor({ timeout: 5000 }).then(() => true, () => false);
  check('full screen: the wall fills the screen and offers the way out', isFullscreen);
  if (isFullscreen) {
    await page.screenshot({ path: join(OUT_DIR, 'camera-monitoring-04-fullscreen.png') });
    await page.getByTestId('exit-fullscreen').click();
    await page.waitForTimeout(500);
    check('full screen: back to the page', await page.getByTestId('exit-fullscreen').count() === 0 && await isPlaying(page, LOBBY));
  }

  // Narrow window.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('button[aria-controls=dashboard-side-menu]').first().click();
  await page.waitForTimeout(800);
  check('narrow window: one column and no sideways scroll', await gridColumnCount(page) === 1
    && await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  await shot('camera-monitoring-05-narrow');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.locator('button[aria-controls=dashboard-side-menu]').first().click();

  // Four columns with the list open: the smallest tiles.
  await page.getByTestId('columns-4').click();
  await page.waitForTimeout(500);
  for (const title of [YARD, CORRIDOR, STORE]) {
    const fits = await tile(page, title).evaluate((node) => {
      const box = node.getBoundingClientRect();
      return [...node.querySelectorAll('[role=alert] > *')].filter((part) => getComputedStyle(part).display !== 'none')
        .every((part) => { const inner = part.getBoundingClientRect(); return inner.top >= box.top + 36 && inner.bottom <= box.bottom + 0.5; });
    });
    check(`four columns: «${title}»: the error still fits in the small tile`, fits);
  }
  await shot('camera-monitoring-05b-four-columns');
  await page.getByTestId('columns-auto').click();
  await page.waitForTimeout(1500);

  if (liveServerDir) {
    // The live server is restarted while the pictures play: they come back by themselves.
    await stopLiveServer();
    await page.waitForTimeout(1500);
    await startLiveServer();
    const callsBeforeRestart = liveViewCalls(apiLog);
    check('restart of the live server: the tiles show that they connect again', await waitStatus(page, LOBBY, 'connecting', 15000));
    const restartedAt = Date.now();
    const recovered = await allPlaying(page, WORKING, 120000);
    check('after a restart of the live server the pictures come back by themselves', recovered && liveViewCalls(apiLog) === callsBeforeRestart + 3,
      `${callsBeforeRestart} -> ${liveViewCalls(apiLog)}`);
    console.log(`     (back after about ${Math.round((Date.now() - restartedAt) / 1000)} s)`);

    // The live server is down.
    await stopLiveServer();
    await page.getByTestId('reload-all').click();
    await page.getByTestId('live-server-down').waitFor({ timeout: 30000 }).catch(() => {});
    check('live server down: the chip and the banner say so', await page.getByTestId('live-server-status').getAttribute('data-status') === 'down'
      && (await page.getByTestId('live-server-down').innerText()).includes(m.liveServer.downHint));
    check('live server down: the tiles say the live server did not answer', await waitStatus(page, LOBBY, 'error', 60000)
      && (await tile(page, LOBBY).getByTestId('camera-tile-error').innerText()).includes(m.errors.liveServerError.title));
    await shot('camera-monitoring-06-live-server-down');

    await startLiveServer();
    await page.getByTestId('live-server-down').getByRole('button', { name: m.liveServer.retry }).click();
    check('live server back: «بررسی دوباره» clears the banner', await page.getByTestId('live-server-down').waitFor({ state: 'detached', timeout: 30000 }).then(() => true, () => false)
      && await page.locator('[data-testid=live-server-status][data-status=up]').waitFor({ timeout: 30000 }).then(() => true, () => false));
    for (const title of WORKING) check(`live server back: «${title}» is live again`, await waitStatus(page, title, 'live', 90000));
  } else {
    console.log('SKIP the live-server-down and restart parts (no MEDIAMTX_DIR)');
  }

  // No camera, and a list that cannot be loaded.
  await page.route('**/api/core/Camera/GetAllCameras', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
  await openWall(page);
  check('no camera: the empty state', (await page.getByTestId('wall-empty').innerText()).includes(m.empty.title) && await tiles(page).count() === 0
    && await page.getByTestId('reload-all').count() === 0);
  await shot('camera-monitoring-07-empty');
  await page.unroute('**/api/core/Camera/GetAllCameras');
  await page.route('**/api/core/Camera/GetAllCameras', (route) => route.fulfill({ status: 500, contentType: 'application/json', body: '{}' }));
  await page.goto(`${BASE_URL}/camera-monitoring`, { waitUntil: 'commit' });
  await page.getByRole('alert').filter({ hasText: m.loadError }).waitFor();
  check('list not loaded: the error with «تلاش دوباره»', await page.getByRole('button', { name: m.retry }).count() === 1);
  await page.unroute('**/api/core/Camera/GetAllCameras');
  await page.getByRole('button', { name: m.retry }).click();
  check('list not loaded: «تلاش دوباره» loads the wall', await tiles(page).first().waitFor().then(() => true, () => false) && await tiles(page).count() === 7);

  // The user group form offers the menu of this page.
  await page.goto(`${BASE_URL}/user-groups`, { waitUntil: 'commit' });
  await page.getByRole('button', { name: fa.userGroups.addButton, exact: true }).click();
  await page.locator('#userGroupMenus').waitFor();
  check('the user group form lists «مانیتورینگ دوربین» once, with the communication menus', await page.locator('#userGroupMenu-1007').count() === 1
    && (await page.locator('label[for="userGroupMenu-1007"]').innerText()).trim() === 'مانیتورینگ دوربین'
    && await page.locator('#userGroupMenu-1007').evaluate((select) => select.closest('.mb-3').children[0].textContent.trim()) === '1000 ارتباطات');

  // The server errors seen while the live server was on are only the expected ones.
  const unexpected = apiLog.filter(({ status, url }) => status >= 400 && !url.includes('/Camera/GetLiveViewModel/') && !url.includes('/Camera/PingMediaMtx')
    && !url.includes('/Camera/GetAllCameras'));
  check('no unexpected API error', unexpected.length === 0, JSON.stringify(unexpected));
});

// ---------------------------------------------------------------- languages and the dark theme

for (const [language, colorScheme, direction] of [['en', 'dark', 'ltr'], ['ar', 'light', 'rtl'], ['fa', 'dark', 'rtl']]) {
  await withSession({}, `${language}-${colorScheme}`, async ({ page, shot }) => {
    const texts = locales[language].cameraMonitoring;
    await page.evaluate(([lng, theme]) => {
      localStorage.setItem('guardian.language', lng);
      localStorage.setItem('guardian.theme', theme);
    }, [language, colorScheme]);
    await openWall(page);
    for (const title of WORKING) await waitStatus(page, title, 'live', 90000);
    for (const title of [CORRIDOR, YARD, BACK_DOOR]) await waitStatus(page, title, 'error', 90000);
    const main = await page.locator('main').innerText();
    check(`${language}/${colorScheme}: direction ${direction}`, await page.evaluate(() => document.documentElement.dir) === direction);
    check(`${language}/${colorScheme}: the theme`, await page.evaluate(() => document.documentElement.classList.contains('dark')) === (colorScheme === 'dark'));
    check(`${language}/${colorScheme}: the texts are of this language`, main.includes(texts.title) && main.includes(texts.toolbar.reloadAll)
      && main.includes(texts.errors.cameraUnreachable.title) && main.includes(texts.list.all) && !main.includes('cameraMonitoring.'));
    check(`${language}/${colorScheme}: the menu entry`, await menuHas(page, locales[language].menu.cameraMonitoring));
    check(`${language}/${colorScheme}: the picture moves`, await isPlaying(page, LOBBY));
    await page.mouse.move(5, 5);
    await shot(`camera-monitoring-08-${language}-${colorScheme}`);
  });
}

// ---------------------------------------------------------------- who may see what

await withSession({ user: 'pw_view_1007', password: testPassword }, 'pw_view_1007', async ({ page, shot, apiLog }) => {
  check('view only: the menu has the page', await menuHas(page, fa.menu.cameraMonitoring));
  await openWall(page);
  await resetView(page);
  check('view only: every active camera', await tiles(page).count() === 7);
  check('view only: the picture plays', await waitStatus(page, LOBBY, 'live', 90000) && await isPlaying(page, LOBBY));
  check('view only: the buttons of the wall are there', await page.getByTestId('reload-all').isVisible() && await page.getByTestId('enter-fullscreen').isVisible()
    && await page.getByTestId('toggle-camera-list').isVisible());
  await listItem(page, LOBBY).click();
  await page.waitForTimeout(1500);
  await openWall(page);
  await tiles(page).first().waitFor();
  check('view only: their own view is saved too', await tiles(page).count() === 1 && await tile(page, LOBBY).count() === 1);
  await resetView(page);
  check('view only: no refused request', apiLog.filter(({ status }) => status === 401 || status === 403).length === 0);
  await shot('camera-monitoring-09-view-only');
});

await withSession({ user: 'live_limited', password: testPassword }, 'live_limited', async ({ page }) => {
  await openWall(page);
  await tiles(page).first().waitFor();
  check('limited buildings: only the cameras of their buildings', await tiles(page).count() === 6 && await tile(page, ROOF).count() === 0
    && await tile(page, LOBBY).count() === 1, String(await tiles(page).count()));
  check('limited buildings: their camera plays', await waitStatus(page, LOBBY, 'live', 90000) && await isPlaying(page, LOBBY));
});

await withSession({ user: 'live_cammgr', password: testPassword }, 'live_cammgr', async ({ page }) => {
  check('camera manager (menu «دوربین‌ها» only): the menu has the page', await menuHas(page, fa.menu.cameraMonitoring));
  await openWall(page);
  await tiles(page).first().waitFor();
  check('camera manager: the wall opens and plays', await tiles(page).count() === 7 && await waitStatus(page, LOBBY, 'live', 90000));
});

await withSession({ user: 'pw_none', password: testPassword }, 'pw_none', async ({ page, shot }) => {
  check('no camera menu: the menu does not have the page', !(await menuHas(page, fa.menu.cameraMonitoring)) && await menuHas(page, fa.menu.dashboard));
  await page.goto(`${BASE_URL}/camera-monitoring`, { waitUntil: 'commit' });
  await page.getByText(fa.noAccess.title).waitFor();
  check('no camera menu: the address shows «دسترسی ندارید»', await page.getByTestId('camera-wall').count() === 0);
  await shot('camera-monitoring-10-no-access');
});

await stopLiveServer();
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
