// Live check of «مانیتورینگ تردد» (/traffic-monitoring) with traffics that happen while the page is open: a new card without a new request,
// its short glow, its place by its own time, the filters and the number of traffics, the photo of the person, the readings of a plate camera
// and its late picture, opening a door, a lost connection and what happened meanwhile, the way without a WebSocket, a token that has
// expired, a server that cannot renew it now, a page that stays open and renews its sign-in, the screen that stays on, full screen, leaving
// and signing out, and what a user sees who has one building, only the view access or no menu.
// Needs what traffic-monitoring.mjs needs, and the users GUARDIAN_UI_MONITOR_USER (menu 1005 with write access), GUARDIAN_UI_MONITOR_VIEW_USER
// (menu 1005, view only) and GUARDIAN_UI_MONITOR_NONE_USER (without menu 1005), all with GUARDIAN_UI_MONITOR_PASSWORD; the first two see
// the building of some people door, not all buildings. A parking door with a plate camera, a car whose plate it accepts and a person with a
// photo cover the rest; what the database does not have is named at the end.   node tools/ui-check/traffic-monitoring-live.mjs
import { BASE_URL, openSession } from './session.mjs';
import { createResults, fill, locales, signIn } from './access-world.mjs';
import { chooseOption, optionTexts, selectedValue } from './searchable-select.mjs';
import {
  attendanceOf, card, cards, dataOf, expectedTexts, LATEST, mediaBytes, pass, readCards, readLatest, readPlate, refuse, sendPhoto, setTrafficFilter,
  startWithDefaultView, trafficFilterOptions, trafficIds, trafficsAreRead,
} from './traffic-helpers.mjs';

const { check, section, finish } = createResults();
const t = locales.fa;
const m = t.trafficMonitoring;
const json = JSON.stringify;
const untested = [];
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

const api = await signIn();
const latest = (recordCount, filters) => readLatest(api, recordCount, filters);
const doors = (await api('/api/core/BuildingDoor/SearchFullInfo', { filter: {} }));
const activeDoors = doors.filter((door) => door.isActive);
const monitorPassword = process.env.GUARDIAN_UI_MONITOR_PASSWORD;
const viewApi = await signIn(process.env.GUARDIAN_UI_MONITOR_VIEW_USER, monitorPassword);
const ownBuildings = (await viewApi('/api/core/Building/Search', { filter: {} })).map(({ id }) => id);
/** A door in the building of the limited users, and one that they do not see. */
const ownDoor = activeDoors.find((door) => door.doorUsage === 1 && ownBuildings.includes(door.buildingId));
const farDoor = activeDoors.find((door) => !ownBuildings.includes(door.buildingId));
const plateDoor = activeDoors.find((door) => door.readerCameraId);
const people = await api('/api/core/Person/SearchSummaryByFullName/10/1?q=');
if (!ownDoor || !farDoor || people.length < 2) throw new Error('The database needs a people door in the building of the limited users, a door in another building and two people');
/** Person/GetImage answers nothing without a photo, and a photo is no JSON. */
const hasPhoto = (id) => api(`/api/core/Person/GetImage/${id}`).then(() => false, (error) => error instanceof SyntaxError);
let pictured = null;
for (const person of people) pictured ??= await hasPhoto(person.id) ? person : null;

const monitorApi = await signIn(process.env.GUARDIAN_UI_MONITOR_USER, monitorPassword);
const givesViewBack = [await startWithDefaultView(api), await startWithDefaultView(viewApi), await startWithDefaultView(monitorApi)];
const { page, context, browser, apiLog, shot, close } = await openSession();
page.setDefaultTimeout(10000);
const pageErrors = [];
page.on('pageerror', (problem) => pageErrors.push(problem.message));
const callsOf = (part, log = apiLog) => log.filter(({ url }) => url.includes(part)).length;
const status = (value, target = page, timeout = 15000) => target.locator(`[data-testid=live-status][data-status=${value}]`).waitFor({ timeout }).then(() => true, () => false);

/** The connections to the hub, which the check can cut and refuse. */
const line = { isDown: false, open: [], count: 0 };
await page.routeWebSocket(/\/api\/hub\/device\/monitoring/, (socket) => {
  line.count += 1;
  if (line.isDown) {
    void socket.close({ code: 1011 });
    return;
  }
  socket.connectToServer();
  line.open.push(socket);
});

/** What the page asks of the screen: a headless browser has none to keep on. */
await page.addInitScript(() => {
  window.screenLocks = [];
  WakeLock.prototype.request = async () => {
    const lock = { released: false, release: async () => { lock.released = true; } };
    window.screenLocks.push(lock);
    return lock;
  };
});
/** How many locks the page has: on the screen, and against being put to sleep in the background. */
const locks = (target = page) => target.evaluate(async () => [
  window.screenLocks.filter(({ released }) => !released).length, (await navigator.locks.query()).held.filter(({ name }) => name === 'guardian-live-traffic').length,
]);

async function openPage(target = page) {
  await target.goto(`${BASE_URL}/traffic-monitoring`, { waitUntil: 'commit' });
  await target.getByTestId('traffic-summary').waitFor();
  await status('live', target);
  await trafficsAreRead(target);
}
/** Makes a traffic and returns it as the API gives it. */
async function happens(run) {
  const before = new Set(trafficIds(await latest(100)));
  await run();
  const event = (await latest(100)).find(({ validAttendanceEventData: allowed, invalidAttendanceEventData: refused }) => !before.has((allowed ?? refused).attendance.id));
  if (!event) throw new Error('The traffic was not saved');
  return event;
}
const appears = (event, target = page) => card(target, event).waitFor({ timeout: 5000 }).then(() => true, () => false);
/** The page keeps `count` traffics, the API counts the replaced readings of a plate camera too, so the page may have a few older ones more. */
const showsLatest = async (count = 50, filters = {}) => {
  const shown = (await readCards(page)).map(({ id }) => id);
  const listed = trafficIds(await latest(count, filters));
  return shown.length <= count && json(shown.slice(0, listed.length)) === json(listed);
};

/**
 * Another browser, whose page is left open while the rest runs. The page looks after its connection 30 seconds after it was made, and then
 * every 10 minutes: the section «a page that stays open» sees what happened meanwhile.
 */
const steady = await as(process.env.GUARDIAN_UI_MONITOR_USER);
const steadySockets = [];
const steadyCalls = [];
steady.on('websocket', (socket) => {
  if (socket.url().includes('/hub/')) steadySockets.push(socket); // not the one of the dev server
});
steady.on('response', (response) => steadyCalls.push({ url: response.url(), code: response.status() }));
await openPage(steady);
const steadySince = Date.now();

// ---------------------------------------------------------------- new traffics

await section('a traffic comes', async () => {
  await openPage();
  check('the page renews the sign-in, then opens one WebSocket', callsOf('/Auth/RefreshToken') === 1 && line.count === 1 && await status('live'));
  check('it keeps the screen on and the tab awake', json(await locks()) === '[1,1]', json(await locks()));
  await page.evaluate(() => {
    // The browser lets go of the screen when the page is hidden.
    window.screenLocks.forEach((lock) => { lock.released = true; });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.waitForTimeout(100);
  check('and again when the page comes back to the front', json(await locks()) === '[1,1]', json(await locks()));
  const calls = callsOf(LATEST);
  const event = await happens(() => pass(ownDoor, people[0].personNumberOnDevice));
  check('its card is there at once, the first one, without a request', await appears(event) && (await readCards(page))[0].id === attendanceOf(event).id && callsOf(LATEST) === calls);
  const [first] = await readCards(page);
  const texts = expectedTexts(event, t);
  check('with the same texts as a stored one', Object.entries(first.texts).every(([name, text]) => texts[name] === text) && first.texts.fullName === texts.fullName, `${json(first.texts)} / ${json(texts)}`);
  check('it glows', first.isFresh);
  await shot('traffic-live-1-new');
  const refused = await happens(() => refuse(ownDoor, 'PW-LIVE-1'));
  check('a refused card that nobody has', await appears(refused) && (await readCards(page))[0].texts.fullName === m.unknownPerson && (await readCards(page))[0].result === 2);
  const late = await happens(() => pass(ownDoor, people[1].personNumberOnDevice, Date.now() - 3 * 60_000));
  check('one that a board sends a little late stands at its own time', await appears(late) && (await readCards(page))[0].id !== attendanceOf(late).id && await showsLatest());
  await page.waitForTimeout(5200);
  check('the glow ends', !(await readCards(page)).some(({ isFresh }) => isFresh));
  await page.getByTestId('traffic-option-table').click();
  const inTable = await happens(() => pass(ownDoor, people[0].personNumberOnDevice));
  const row = page.locator('tr.grid-view-row').first();
  await page.waitForTimeout(800);
  check('the table gets it too', (await row.innerText()).includes(expectedTexts(inTable, t).fullName) && (await row.getAttribute('class')).includes('traffic-fresh') && callsOf(LATEST) === calls);
  await page.getByTestId('traffic-option-cards').click();
  // The server sends nothing live that is older than HardwareEventSendIntervalInMinute (10 minutes by default). All 100 are shown for it,
  // because a database that has just been through other checks has many newer ones.
  await page.getByTestId('traffic-count').selectOption('100');
  await trafficsAreRead(page);
  const old = await happens(() => pass(ownDoor, people[1].personNumberOnDevice, Date.now() - 12 * 60_000));
  await page.waitForTimeout(800);
  const cameLive = await card(page, old).count() > 0;
  await page.getByTestId('refresh').click();
  await trafficsAreRead(page);
  check('one that comes much too late does not come live, it is there after reading them again', !cameLive && await appears(old) && await showsLatest(100));
  await page.getByTestId('traffic-count').selectOption('50');
  await trafficsAreRead(page);
});

await section('filters and number', async () => {
  await page.getByTestId('toggle-filters').click();
  await setTrafficFilter(page, 'trafficFilterResults', [m.results[2]]);
  await setTrafficFilter(page, 'trafficFilterDoors', [`${ownDoor.title} — ${ownDoor.buildingTitle}`]);
  await trafficsAreRead(page);
  const allowed = await happens(() => pass(ownDoor, people[0].personNumberOnDevice));
  const elsewhere = await happens(() => refuse(farDoor, 'PW-LIVE-2'));
  const wanted = await happens(() => refuse(ownDoor, 'PW-LIVE-3'));
  check('only what fits the filters comes', await appears(wanted) && await card(page, allowed).count() + await card(page, elsewhere).count() === 0
    && await showsLatest(50, { eventTypes: [2], doorIds: [ownDoor.id] }));
  await page.getByTestId('clear-filters').click();
  check('without the filters the others are there', await appears(allowed) && await appears(elsewhere));
  await page.getByTestId('traffic-count').selectOption('10');
  await trafficsAreRead(page);
  const next = await happens(() => pass(ownDoor, people[1].personNumberOnDevice));
  check('the number of traffics stays: the oldest one leaves', await appears(next) && await cards(page).count() === 10 && await showsLatest(10));
  await page.getByTestId('traffic-count').selectOption('50');
  await page.getByTestId('toggle-filters').click();
  await trafficsAreRead(page);
});

// ---------------------------------------------------------------- photos

await section('photos', async () => {
  if (!pictured) untested.push('the photo of a person: none of the first ten people has one');
  else {
    const event = await happens(() => pass(ownDoor, pictured.personNumberOnDevice));
    await appears(event);
    const photo = card(page, event).getByTestId('traffic-photo');
    await photo.waitFor();
    const calls = callsOf('/GetMonitoringPersonImage/');
    check('the photo of the person', (await mediaBytes(photo)).length > 100);
    const again = await happens(() => pass(ownDoor, pictured.personNumberOnDevice));
    await card(page, again).getByTestId('traffic-photo').waitFor();
    check('is read once, however often they pass', callsOf('/GetMonitoringPersonImage/') === calls);
  }
  const file = await happens(() => refuse(ownDoor, 'PW-LIVE-4'));
  await appears(file);
  await sendPhoto(file, plateDoor?.readerCameraId ?? crypto.randomUUID(), PNG).catch(() => untested.push('a photo of the camera service'));
  await card(page, file).getByTestId('traffic-open').click();
  const dialog = page.getByRole('dialog', { name: t.attendanceReports.details.attendanceTitle, exact: true });
  await dialog.locator(`img[alt="${t.attendanceReports.details.photo}"]`).waitFor();
  check('a click opens the details of a live traffic with its photo', (await mediaBytes(dialog.locator(`img[alt="${t.attendanceReports.details.photo}"]`))) === PNG);
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'detached' });
});

await section('a plate camera', async () => {
  if (!plateDoor) {
    untested.push('a plate camera: no parking door has one');
    return;
  }
  const uniqueId = `pw${Date.now()}`;
  const first = await happens(() => readPlate(plateDoor.readerCameraId, '99 الف 999 99', uniqueId, PNG));
  check('a plate that nobody has is refused', await appears(first) && (await readCards(page))[0].result === 2);
  await card(page, first).getByTestId('traffic-photo').waitFor({ timeout: 9000 });
  check('its card shows what the camera saw, although the picture is written later', await mediaBytes(card(page, first).getByTestId('traffic-photo')) === PNG);
  await page.waitForTimeout(1100);
  const second = await happens(() => readPlate(plateDoor.readerCameraId, '99 الف 999 98', uniqueId, PNG));
  check('the next reading of the same car takes the place of the refused one', await appears(second) && await card(page, first).count() === 0 && await showsLatest());
  const cars = (await api('/api/core/Car/GridViewData?C=&S=&P=1&I=50')).rows.filter((car) => car.PlateString && car.IsActive);
  let accepted = null;
  for (const car of cars) {
    const answer = accepted ?? await readPlate(plateDoor.readerCameraId, car.PlateString, uniqueId, PNG);
    if (!accepted && answer.isSuccessfullyProcessed) accepted = car;
  }
  if (!accepted) untested.push('an accepted plate: the camera accepts no car of the database now');
  else {
    const [event] = await latest(3);
    check('an accepted one takes the place of all the refused ones', await appears(event) && event.eventType === 1 && await card(page, second).count() === 0 && await showsLatest());
    check('its card has the plate', (await readCards(page))[0].texts.plate?.replaceAll(' ', '') === accepted.PlateString.replaceAll(' ', ''));
  }
  await page.getByTestId('refresh').click();
  await trafficsAreRead(page);
  check('reading them again gives the same cards', await card(page, first).count() + await card(page, second).count() === 0 && await showsLatest());
});

// ---------------------------------------------------------------- opening a door

const doorDialog = (target = page) => target.getByRole('dialog').filter({ has: target.locator('#openDoorDoor') });
await section('opening a door', async () => {
  await page.getByTestId('open-door').click();
  const dialog = doorDialog();
  await dialog.waitFor();
  const button = dialog.getByRole('button', { name: m.openDoor.button, exact: true });
  check('from the toolbar the door must be chosen', (await button.getAttribute('class')).includes('cursor-not-allowed') && await selectedValue(dialog, '#openDoorDoor') === '');
  check('every active door is offered', (await optionTexts(dialog, '#openDoorDoor')).length === activeDoors.length);
  await chooseOption(dialog, '#openDoorDoor', { value: ownDoor.id });
  const sent = page.waitForResponse((response) => response.url().includes('/OpenDoorById/') && response.request().method() === 'POST');
  await button.dblclick();
  check('one command goes for the chosen door', (await sent).url().endsWith(ownDoor.id) && (await sent).status() === 200);
  await dialog.getByRole('status').waitFor();
  await page.waitForTimeout(300);
  check('a double click sends it once and the answer names the door', callsOf('/OpenDoorById/') === 1 && (await dialog.getByRole('status').innerText()) === fill(m.openDoor.sent, { door: ownDoor.title }));
  await shot('traffic-live-2-open-door');
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'detached' });

  await cards(page).filter({ has: page.locator('[data-field=door]', { hasText: farDoor.title }) }).first().getByTestId('traffic-open-door').click();
  await dialog.waitFor();
  check('from a card its own door is already chosen', await selectedValue(dialog, '#openDoorDoor') === farDoor.id);
  await page.route('**/OpenDoorById/**', (route) => route.fulfill({
    status: 400, contentType: 'application/json', headers: { 'access-control-allow-origin': BASE_URL }, body: json({ errorCodes: [23000] }),
  }));
  await button.click();
  await dialog.getByRole('alert').waitFor();
  check('a refused command says why', (await dialog.getByRole('alert').innerText()).trim().length > 5 && await dialog.getByRole('status').count() === 0);
  await page.unroute('**/OpenDoorById/**');
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'detached' });
  check('the details did not open behind it', await page.getByRole('dialog').count() === 0);
});

// ---------------------------------------------------------------- the connection

await section('a lost connection', async () => {
  // Every status that the page shows from now on.
  await page.getByTestId('live-status').evaluate((element) => {
    window.statuses = [];
    new MutationObserver(() => window.statuses.push(element.dataset.status)).observe(element, { attributeFilter: ['data-status'] });
  });
  const sockets = line.count;
  for (const socket of line.open.splice(0)) await socket.close({ code: 1006 }).catch(() => socket.close());
  await page.waitForFunction(() => window.statuses.includes('live'), undefined, { timeout: 2500 }).catch(() => undefined);
  check('a short break is mended at once, without a warning', line.count === sockets + 1 && json(await page.evaluate(() => window.statuses)) === json(['connecting', 'live']),
    `${line.count - sockets} ${json(await page.evaluate(() => window.statuses))}`);

  line.isDown = true;
  await page.route('**/api/hub/device/monitoring**', (route) => route.abort());
  for (const socket of line.open.splice(0)) await socket.close({ code: 1006 }).catch(() => socket.close());
  check('the page says that it is not live', await status('offline') && await page.getByTestId('live-offline').isVisible());
  await shot('traffic-live-3-offline');
  const missed = await happens(() => pass(ownDoor, people[0].personNumberOnDevice));
  await page.waitForTimeout(3500);
  check('what happens meanwhile is not shown, the old ones stay', await card(page, missed).count() === 0 && await cards(page).count() > 0 && await status('offline'));
  line.isDown = false;
  await page.unroute('**/api/hub/device/monitoring**');
  check('it connects again by itself', await status('live') && await page.getByTestId('live-offline').count() === 0);
  check('and brings the missed one', await appears(missed) && await showsLatest());
  const next = await happens(() => pass(ownDoor, people[1].personNumberOnDevice));
  check('new ones come again', await appears(next));
});

await section('traffics that could not be read', async () => {
  await page.route(`**${LATEST}`, (route) => route.fulfill({ status: 500, headers: { 'access-control-allow-origin': BASE_URL } }));
  await page.getByTestId('refresh').click();
  const problem = page.getByRole('alert').filter({ hasText: m.loadError });
  await problem.waitFor();
  const old = await happens(() => pass(ownDoor, people[0].personNumberOnDevice));
  check('the page says so, and the live ones still come', await appears(old));
  await page.unroute(`**${LATEST}`);
  check('they are read again by itself', await problem.waitFor({ state: 'detached', timeout: 20000 }).then(() => true, () => false) && await showsLatest());
});

await section('without a WebSocket', async () => {
  line.isDown = true;
  await openPage();
  check('the page is live by polling', await status('live') && callsOf('/monitoring/negotiate') >= 1);
  const event = await happens(() => pass(ownDoor, people[0].personNumberOnDevice));
  check('and gets the traffics', await appears(event));
  // The network dies without a word: nothing closes the connection, only the heartbeat of the page gets no answer.
  await page.route('**/Ping/KeepMeOnline', (route) => route.abort());
  const isMadeAgain = await page.waitForRequest((request) => request.url().includes('/monitoring/negotiate'), { timeout: 25000 }).then(() => true, () => false);
  await page.unroute('**/Ping/KeepMeOnline');
  check('a server that does not answer is noticed, and the line is made again', isMadeAgain && await status('live'));
  line.isDown = false;
});

await section('an expired token', async () => {
  const expire = async () => {
    await context.clearCookies();
    await page.evaluate(() => localStorage.setItem('guardian.token', 'expired'));
    await page.goto(`${BASE_URL}/traffic-monitoring`, { waitUntil: 'commit' });
  };
  const answerRenewal = (code) => page.route('**/api/core/Auth/RefreshToken', (route) => route.fulfill({
    status: code, headers: { 'access-control-allow-origin': BASE_URL, 'access-control-allow-credentials': 'true' },
  }));
  const stored = (name) => page.evaluate((key) => localStorage.getItem(`guardian.${key}`), name);
  const session = await stored('refreshToken');
  const asked = [];
  page.on('request', (request) => {
    if (request.url().includes('/Auth/RefreshToken')) asked.push(request.postDataJSON()?.id);
  });
  const sockets = line.count;
  await expire();
  await cards(page).first().waitFor();
  // Once for all the first requests, and once for the connection when they were quicker.
  check('is renewed, and the session stays the same one', [1, 2].includes(asked.length) && asked.every((id) => id === session) && await stored('refreshToken') === session
    && (await stored('token')).length > 100, json([session, asked]));
  check('the answer brings the session cookie, so the WebSocket opens', await status('live') && line.count === sockets + 1 && (await context.cookies()).some(({ httpOnly }) => httpOnly));

  await answerRenewal(500);
  await expire();
  check('a server that cannot renew it now signs nobody out', await status('offline') && new URL(page.url()).pathname === '/traffic-monitoring' && await stored('refreshToken') === session);
  await page.unroute('**/api/core/Auth/RefreshToken');
  check('and the page goes on by itself when it can', await status('live') && await cards(page).first().waitFor().then(() => true, () => false) && await showsLatest());

  await answerRenewal(403);
  await expire();
  await page.locator('#username').waitFor();
  check('a session that is over ends at the sign-in form', new URL(page.url()).pathname === '/login');
  await page.unroute('**/api/core/Auth/RefreshToken');
  await page.fill('#username', process.env.GUARDIAN_UI_USER);
  await page.fill('#password', process.env.GUARDIAN_UI_PASSWORD);
  await page.click('button[type=submit]');
  await page.waitForURL((url) => url.pathname !== '/login');
  await openPage();
});

// ---------------------------------------------------------------- full screen, leaving

await section('full screen', async () => {
  await page.getByTestId('toggle-fullscreen').click();
  await page.locator('[data-testid=traffic-monitoring][data-fullscreen=true]').waitFor();
  const box = await page.getByTestId('traffic-monitoring').boundingBox();
  const size = await page.evaluate(() => [window.innerWidth, window.innerHeight]);
  check('the page covers the whole screen', box.x === 0 && box.y === 0 && box.width === size[0] && box.height === size[1], json([box, size]));
  await cards(page).first().getByTestId('traffic-open').click();
  const dialog = page.getByRole('dialog', { name: t.attendanceReports.details.attendanceTitle, exact: true });
  await dialog.waitFor();
  await page.waitForTimeout(300);
  check('the details stand over it', await dialog.evaluate((element) => {
    const { left, top, width, height } = element.getBoundingClientRect();
    return element.contains(document.elementFromPoint(left + width / 2, top + height / 2));
  }));
  await page.screenshot({ path: 'tools/ui-check/out/traffic-live-4-fullscreen.png' });
  await dialog.getByRole('button', { name: t.attendanceReports.details.close, exact: true }).click();
  await dialog.waitFor({ state: 'detached' });
  const event = await happens(() => pass(ownDoor, people[0].personNumberOnDevice));
  check('traffics come in full screen too', await appears(event));
  await page.getByTestId('toggle-fullscreen').click();
  await page.locator('[data-testid=traffic-monitoring][data-fullscreen=false]').waitFor();
  check('the same button ends it', await page.evaluate(() => document.fullscreenElement === null));
});

await section('leaving and signing out', async () => {
  await page.locator('#dashboard-side-menu').getByText(t.menu.dashboard, { exact: true }).click();
  await page.waitForURL('**/dashboard');
  await page.waitForTimeout(500);
  const sockets = line.count;
  const online = callsOf('/Ping/KeepMeOnline');
  await page.waitForTimeout(4000);
  check('after leaving the page nothing connects any more', line.count === sockets && callsOf('/Ping/KeepMeOnline') === online);
  check('the screen may go off again, and the tab may sleep', json(await locks()) === '[0,0]', json(await locks()));
  await openPage();
  await page.locator('header').getByText(new RegExp(process.env.GUARDIAN_UI_USER)).click();
  // The cards have an «exit» badge, and the side menu a longer title, with the same word.
  await page.locator('li.menu-item', { hasText: t.header.logout }).click();
  await page.waitForURL('**/login');
  await page.waitForTimeout(800);
  check('signing out drops the session cookie', (await context.cookies()).length === 0, json(await context.cookies()));
});

// ---------------------------------------------------------------- other users

/** Signs a user in, in the same browser. */
async function as(user) {
  const own = await browser.newContext({ locale: 'fa-IR', viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
  const target = await own.newPage();
  target.setDefaultTimeout(10000);
  await target.goto(`${BASE_URL}/login`, { waitUntil: 'commit' });
  await target.fill('#username', user);
  await target.fill('#password', monitorPassword);
  await target.click('button[type=submit]');
  await target.waitForURL('**/dashboard');
  return target;
}
const menuHas = async (target) => {
  await target.locator('#dashboard-side-menu input').first().fill(t.menu.trafficMonitoring);
  await target.waitForTimeout(300);
  return await target.locator('#dashboard-side-menu').getByText(t.menu.trafficMonitoring, { exact: true }).count() > 0;
};

await section('a user with one building and view access', async () => {
  const target = await as(process.env.GUARDIAN_UI_MONITOR_VIEW_USER);
  check('has the page in the menu', await menuHas(target));
  await openPage(target);
  const events = await readLatest(viewApi);
  check('sees the traffics of the own building only', json((await readCards(target)).map(({ id }) => id)) === json(trafficIds(events)) && events.length > 0
    && events.every((event) => ownBuildings.includes(dataOf(event).buildingInfo.buildingId)));
  check('opens no door', await target.getByTestId('open-door').count() + await target.getByTestId('traffic-open-door').count() === 0);
  await target.getByTestId('toggle-filters').click();
  const offered = await trafficFilterOptions(target, 'trafficFilterDoors');
  check('chooses among the own doors', offered.length === doors.filter((door) => ownBuildings.includes(door.buildingId)).length && !offered.some((text) => text.includes(farDoor.buildingTitle)), json(offered));
  const elsewhere = await happens(() => pass(farDoor, (pictured ?? people[0]).personNumberOnDevice));
  const own = await happens(() => pass(ownDoor, (pictured ?? people[0]).personNumberOnDevice));
  check('gets the new traffics of the own building only', await appears(own, target) && await card(target, elsewhere).count() === 0);
  if (pictured) {
    await card(target, own).getByTestId('traffic-photo').waitFor();
    check('sees the face of a person who passes there', (await mediaBytes(card(target, own).getByTestId('traffic-photo'))).length > 100);
  }
  await target.context().close();
});

await section('a user with write access', async () => {
  const target = await as(process.env.GUARDIAN_UI_MONITOR_USER);
  await openPage(target);
  await target.getByTestId('open-door').click();
  const dialog = doorDialog(target);
  await dialog.waitFor();
  check('opens the own doors only', (await optionTexts(dialog, '#openDoorDoor')).length === activeDoors.filter((door) => ownBuildings.includes(door.buildingId)).length);
  await chooseOption(dialog, '#openDoorDoor', { value: ownDoor.id });
  await dialog.getByRole('button', { name: m.openDoor.button, exact: true }).click();
  await dialog.getByRole('status').waitFor();
  check('and the server takes the command', await dialog.getByRole('alert').count() === 0);
  await target.context().close();
});

await section('a user without the menu', async () => {
  const target = await as(process.env.GUARDIAN_UI_MONITOR_NONE_USER);
  check('does not have it in the menu', !await menuHas(target));
  await target.goto(`${BASE_URL}/traffic-monitoring`, { waitUntil: 'commit' });
  await target.getByText(t.noAccess.title).first().waitFor();
  check('and the address says so', await target.getByTestId('traffic-monitoring').count() === 0);
  await target.context().close();
});

await section('a page that stays open', async () => {
  const answers = (part) => json(steadyCalls.filter(({ url, code }) => url.includes(part) && code !== 204).map(({ code }) => code));
  while (answers('/Ping/KeepMeOnline') === '[]' && Date.now() - steadySince < 45000) await steady.waitForTimeout(500);
  check('has renewed its sign-in, and says that the user is still there', answers('/Auth/RefreshToken') === '[200,200]' && answers('/Ping/KeepMeOnline') === '[200]',
    `${answers('/Auth/RefreshToken')} ${answers('/Ping/KeepMeOnline')}`);
  check('its connection took the new sign-in over, without a break', answers('/monitoring/refresh') === '[200]' && steadySockets.length === 1 && !steadySockets[0].isClosed(),
    `${answers('/monitoring/refresh')} ${steadySockets.length}`);
  const event = await happens(() => pass(ownDoor, people[0].personNumberOnDevice));
  check('and still brings the traffics', await appears(event, steady));
  await steady.context().close();
});

check('no error on the page', pageErrors.length === 0, json(pageErrors));
const unexpected = apiLog.filter(({ status: code, url }) => code >= 400 && code !== 401 && !['/OpenDoorById/', '/Auth/RefreshToken', LATEST].some((part) => url.includes(part)));
check('no unexpected answer of the API', unexpected.length === 0, json(unexpected));
if (untested.length) console.log(`not covered by this database:\n  ${untested.join('\n  ')}`);
await close();
for (const giveViewBack of givesViewBack) await giveViewBack();
finish();
