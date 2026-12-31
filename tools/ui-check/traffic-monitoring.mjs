// Live check of «مانیتورینگ تردد» (/traffic-monitoring) with the traffics that are already stored: the cards and the table show what the API
// answers, each filter asks the API for the same thing, the user's fields and their order, the cards' size and the number of traffics, and
// that all of it comes back when the page is opened again. Also the exports, the details window, the errors of the API, the other
// languages, dark and a phone. The live part is traffic-monitoring-live.mjs; run them one after the other, both make traffics.
// Needs GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD (admin), the hardware application of traffic-helpers.mjs, GUARDIAN_API_URL and GUARDIAN_UI_URL,
// and at least two active doors in different buildings and two people.
// What the database has no traffic for is named at the end.   node tools/ui-check/traffic-monitoring.mjs
import { readFileSync } from 'node:fs';
import { BASE_URL, openSession } from './session.mjs';
import { createResults, fill, locales, sameIds, signIn } from './access-world.mjs';
import { filterCount, setFilterValues } from './multiselect-filter-helpers.mjs';
import {
  ALL_FIELDS, attendanceOf, card, cardTexts, cards, dataOf, DEFAULT_FIELDS, expectedTexts, LATEST, mediaBytes, pass, plain, readCards, readLatest, readMonitoringProfile,
  refuse, setTrafficFilter, startWithDefaultView, trafficFilterOptions, trafficIds, trafficsAreRead, withoutDirection,
} from './traffic-helpers.mjs';

const { check, section, finish } = createResults();
const t = locales.fa;
const m = t.trafficMonitoring;
const f = t.attendanceReports.fields;
const untested = [];
const json = JSON.stringify;

const api = await signIn();
const latest = (recordCount, filters) => readLatest(api, recordCount, filters);
const doors = (await api('/api/core/BuildingDoor/SearchFullInfo', { filter: {} })).filter((door) => door.isActive);
const firstDoor = doors.find((door) => door.doorUsage === 1);
const farDoor = doors.find((door) => door.buildingId !== firstDoor?.buildingId);
const people = await api('/api/core/Person/SearchSummaryByFullName/10/1?q=');
if (!firstDoor || !farDoor || people.length < 2) throw new Error('The database needs two active doors in different buildings and two active people');

// Something of every kind, a few minutes old, so that every filter has something to find and something to leave out.
await pass(firstDoor, people[0].personNumberOnDevice, Date.now() - 180_000);
await refuse(firstDoor, 'PW-CARD-1', { moment: Date.now() - 170_000 });
await pass(farDoor, people[1].personNumberOnDevice, Date.now() - 160_000);
await refuse(farDoor, 'PW-CARD-2', { userIdOnDevice: people[1].personNumberOnDevice, moment: Date.now() - 150_000 });
await withoutDirection(api, firstDoor, async () => {
  await pass(firstDoor, people[1].personNumberOnDevice, Date.now() - 140_000);
  await refuse(firstDoor, 'PW-CARD-3', { moment: Date.now() - 130_000 });
});

const giveViewBack = await startWithDefaultView(api);
const { 7: cameraView } = await readMonitoringProfile(api);

const { page, browser, apiLog, shot, close } = await openSession();
page.setDefaultTimeout(10000);
const pageErrors = [];
page.on('pageerror', (problem) => pageErrors.push(problem.message));

const latestCalls = () => apiLog.filter(({ url }) => url.endsWith(LATEST)).length;
/** Does something that asks the API for the last traffics again and returns the body of that request, when the page has its answer. */
async function readsAgain(run, wanted = () => true, target = page) {
  const [response] = await Promise.all([
    target.waitForResponse((answer) => answer.url().endsWith(LATEST) && answer.request().method() === 'POST' && wanted(answer.request().postDataJSON())), run(),
  ]);
  await response.finished();
  await target.waitForFunction(() => document.querySelector('[data-testid=traffic-cards]')?.getAttribute('aria-busy') !== 'true');
  await target.waitForTimeout(100);
  return response.request().postDataJSON();
}
async function openPage(target = page) {
  await target.goto(`${BASE_URL}/traffic-monitoring`, { waitUntil: 'commit' });
  await target.getByTestId('traffic-summary').waitFor();
  await target.locator('[data-testid=live-status][data-status=live]').waitFor();
  await trafficsAreRead(target);
}
/** The cards are these traffics, in this order. */
async function showsExactly(name, events) {
  const shown = (await readCards(page)).map(({ id }) => id);
  check(name, json(shown) === json(trafficIds(events)), `${shown.length} cards, ${events.length} traffics`);
}

await section('the cards', async () => {
  await page.locator('#dashboard-side-menu input').first().fill(m.title);
  await page.locator('#dashboard-side-menu').getByRole('button', { name: new RegExp(`^${t.menu.trafficMonitoring}`) }).first().click();
  await page.waitForURL('**/traffic-monitoring');
  await page.locator('[data-testid=live-status][data-status=live]').waitFor();
  await trafficsAreRead(page);
  const events = await latest();
  await showsExactly(`the last ${events.length} traffics, newest first`, events);
  check('the number of them is in the header', (await page.getByTestId('traffic-summary').innerText()).trim() === fill(m.summary, { count: events.length.toLocaleString('fa-IR', { useGrouping: false }) }));
  const shown = await readCards(page);
  const wrong = events.flatMap((event, index) => {
    const texts = Object.fromEntries(Object.entries(cardTexts(event, t)).filter(([name]) => DEFAULT_FIELDS.includes(name)));
    return json(shown[index].texts) === json(texts) && shown[index].result === event.eventType ? [] : [`${json(shown[index].texts)} / ${json(texts)}`];
  });
  check('each has the default fields with the right texts, and none that is empty', wrong.length === 0, wrong[0]);
  const undirected = events.filter((event) => attendanceOf(event).ioType === 0).map((event) => shown.find(({ id }) => id === attendanceOf(event).id));
  check('a traffic of a door without a direction, allowed or refused, has no badge for it', new Set(undirected.map(({ result }) => result)).size === 2 && undirected.every(({ order }) => !order.includes('ioType')), json(undirected));
  check('the clock runs', await page.getByTestId('wall-clock').isVisible());
  await shot('traffic-monitoring-1-cards');
});

const fieldMenu = page.locator('.grid-view-palette details');
const fieldRow = (header) => fieldMenu.locator('li').filter({ has: page.getByText(header, { exact: true }) });
const headers = {
  photo: m.fields.photo, fullName: m.fields.fullName, position: f.position, result: m.fields.result, ioType: f.ioType, door: f.door, building: f.building,
  dateTime: f.dateTime, plate: f.plate, personNumber: f.personNumberOnDevice, usage: t.buildingDoors.fields.usage, source: f.source,
  verificationStyle: f.verificationStyle, cardNumber: f.cardNumber, device: f.device, camera: f.camera, car: f.car, carTag: m.fields.carTag,
};

await section('the fields', async () => {
  await fieldMenu.locator('summary').click();
  check('every field is offered, the default ones ticked', json(await fieldMenu.locator('li').evaluateAll((rows) => rows.map((row) => [row.textContent.trim(), row.querySelector('input').checked])))
    === json(ALL_FIELDS.map((name) => [headers[name], DEFAULT_FIELDS.includes(name)])));
  const calls = latestCalls();
  for (const name of ALL_FIELDS.filter((field) => !DEFAULT_FIELDS.includes(field))) await fieldRow(headers[name]).locator('input').check();
  const events = await latest();
  const shown = await readCards(page);
  const wrong = events.flatMap((event, index) => (json(shown[index].texts) === json(cardTexts(event, t)) ? [] : [`${json(shown[index].texts)} / ${json(cardTexts(event, t))}`]));
  check('with all of them each traffic shows everything it has', wrong.length === 0, wrong[0]);
  const seen = new Set(events.flatMap((event) => Object.keys(expectedTexts(event, t))));
  untested.push(...ALL_FIELDS.filter((name) => name !== 'photo' && !seen.has(name)).map((name) => `no traffic has the field «${headers[name]}»`));
  await shot('traffic-monitoring-2-all-fields');
  await fieldRow(headers.building).locator('input').uncheck();
  await fieldRow(headers.photo).locator('input').uncheck();
  for (let step = 0; step < 7; step += 1) await fieldRow(headers.dateTime).getByRole('button', { name: fill(t.gridView.moveUp, { column: headers.dateTime }) }).click();
  const changed = await readCards(page);
  check('a field that is switched off leaves the cards', changed.every(({ order }) => !order.includes('building')) && await page.getByTestId('traffic-photo').count() + await page.getByTestId('traffic-photo-icon').count() === 0);
  check('a field that is moved to the top is the first one', changed.every(({ order }) => order[0] === 'dateTime' && order[1] === 'fullName'), json(changed[0]?.order));
  check('the fields need no new request', latestCalls() === calls);
  await fieldMenu.locator('summary').click();
});

// ---------------------------------------------------------------- filters

const buildingsOf = (list) => [...new Map(list.map((door) => [door.buildingId, door.buildingTitle])).entries()];
const doorText = (door) => `${door.title} — ${door.buildingTitle}`;
const FILTERS = [
  ['trafficFilterBuildings', 'buildingIds', firstDoor.buildingTitle, firstDoor.buildingId],
  ['trafficFilterDoors', 'doorIds', doorText(farDoor), farDoor.id],
  ['trafficFilterDevices', 'deviceIds', firstDoor.deviceTitle, firstDoor.deviceId],
  ['trafficFilterDevices', 'deviceIds', `${farDoor.readerDeviceTitle} — ${farDoor.title}`, farDoor.readerDeviceId],
  ['trafficFilterUsages', 'doorUsages', t.buildingDoors.usages[1], 1],
  ['trafficFilterUsages', 'doorUsages', t.buildingDoors.usages[3], 3],
  ['trafficFilterSources', 'attendanceSources', t.attendanceReports.sources[1], 1],
  ['trafficFilterSources', 'attendanceSources', t.attendanceReports.sources[2], 2],
  ['trafficFilterIoTypes', 'ioTypes', t.attendanceReports.ioTypes[1], 1],
  ['trafficFilterIoTypes', 'ioTypes', t.attendanceReports.ioTypes[0], 0],
  ['trafficFilterResults', 'eventTypes', m.results[2], 2],
];
const has = (key, value) => (body) => json(body[key]) === json([value]);

await section('the filters', async () => {
  await page.getByTestId('toggle-filters').click();
  const everything = await latest();
  for (const [id, key, label, value] of FILTERS.filter(([, , , filterValue]) => filterValue !== undefined && filterValue !== null)) {
    await readsAgain(() => setTrafficFilter(page, id, [label]), has(key, value));
    const events = await latest(50, { [key]: [value] });
    await showsExactly(`«${label}»: ${events.length} traffics`, events);
    if (events.length === 0 || events.length === everything.length) untested.push(`the filter «${label}» finds ${events.length ? 'everything' : 'nothing'}`);
    check(`«${label}»: the button counts one filter`, plain(await page.getByTestId('filter-count').innerText()) === '۱');
    await readsAgain(() => setTrafficFilter(page, id, []), (body) => body[key].length === 0);
  }
  check('without a filter there is no count and no «clear»', await page.getByTestId('filter-count').count() + await page.getByTestId('clear-filters').count() === 0);
  await showsExactly('without a filter everything is back', everything);
});

await section('the doors and devices follow the buildings', async () => {
  const own = doors.filter((door) => door.buildingId === firstDoor.buildingId);
  await readsAgain(() => setTrafficFilter(page, 'trafficFilterDoors', [doorText(farDoor)]), has('doorIds', farDoor.id));
  const body = await readsAgain(() => setTrafficFilter(page, 'trafficFilterBuildings', [firstDoor.buildingTitle]), has('buildingIds', firstDoor.buildingId));
  check('a chosen door of another building is taken back', body.doorIds.length === 0, json(body));
  const offered = await trafficFilterOptions(page, 'trafficFilterDoors');
  check('only the doors of the building are offered', sameIds(offered, (await allDoors()).filter((door) => door.buildingId === firstDoor.buildingId).map(doorText)), json(offered));
  const devices = await trafficFilterOptions(page, 'trafficFilterDevices');
  check('and only its boards and readers', own.every((door) => devices.includes(door.deviceTitle) && (!door.readerDeviceId || devices.includes(`${door.readerDeviceTitle} — ${door.title}`)))
    && !devices.includes(`${farDoor.readerDeviceTitle} — ${farDoor.title}`), json(devices));
  await readsAgain(() => page.getByTestId('clear-filters').click(), ({ buildingIds }) => buildingIds.length === 0);
  check('all buildings with a door are offered', (await trafficFilterOptions(page, 'trafficFilterBuildings')).length >= buildingsOf(doors).length);
});
async function allDoors() {
  return api('/api/core/BuildingDoor/SearchFullInfo', { filter: {} });
}

// ---------------------------------------------------------------- the saved view

await section('the view comes back', async () => {
  await readsAgain(() => page.getByTestId('traffic-count').selectOption('10'), ({ recordCount }) => recordCount === 10);
  check('ten traffics', await cards(page).count() === Math.min(10, (await latest(10)).length));
  await page.getByTestId('traffic-option-small').click();
  const filters = { eventTypes: [2], buildingIds: [firstDoor.buildingId, farDoor.buildingId] };
  await readsAgain(() => setTrafficFilter(page, 'trafficFilterResults', [m.results[2]]), has('eventTypes', 2));
  await readsAgain(() => setTrafficFilter(page, 'trafficFilterBuildings', [firstDoor.buildingTitle, farDoor.buildingTitle]), ({ buildingIds }) => buildingIds.length === 2);
  const before = await readCards(page);
  await page.waitForTimeout(900); // saved half a second after the last change
  const saved = await readMonitoringProfile(api);
  check('the profile has the view, and the camera page keeps its own', saved['2']?.attendanceCountToShow === 10 && saved['2'].cardSize === 'small' && json(saved['2'].filters.results) === '[2]'
    && saved['2'].rowsData[0].propertyName === 'dateTime' && cameraView && json(saved['7']) === json(cameraView), json(saved));
  const calls = latestCalls();
  await openPage();
  const body = await readsAgain(() => page.getByTestId('refresh').click());
  check('the first request after a reload has the saved filters', latestCalls() > calls && json(body.eventTypes) === '[2]' && sameIds(body.buildingIds, filters.buildingIds) && body.recordCount === 10, json(body));
  await showsExactly('the same traffics', await latest(10, filters));
  const after = await readCards(page);
  check('with the same fields in the same order', json(after.map(({ order }) => order)) === json(before.map(({ order }) => order)) && after.length > 0);
  check('the filter bar, the size and the number of traffics too', await page.getByTestId('traffic-filters').isVisible() && await page.getByTestId('traffic-option-small').getAttribute('aria-pressed') === 'true'
    && await page.getByTestId('traffic-count').inputValue() === '10' && plain(await page.getByTestId('filter-count').innerText()) === '۲');
  await shot('traffic-monitoring-3-saved-view');
  // A change just before the page is left.
  await page.getByTestId('traffic-option-large').click();
  await page.locator('#dashboard-side-menu').getByText(t.menu.dashboard, { exact: true }).click();
  await page.waitForURL('**/dashboard');
  await page.waitForTimeout(700);
  check('a change just before leaving the page is saved too', (await readMonitoringProfile(api))['2'].cardSize === 'large');
  await openPage();
  check('and is there again', await page.getByTestId('traffic-option-large').getAttribute('aria-pressed') === 'true');
  await readsAgain(() => page.getByTestId('clear-filters').click(), ({ eventTypes, buildingIds }) => eventTypes.length + buildingIds.length === 0);
  await page.getByTestId('toggle-filters').click();
});

// ---------------------------------------------------------------- the table

const grid = page.locator('.grid-view');
const rowTexts = () => grid.locator('tr.grid-view-row').evaluateAll((rows) => rows.map((row) => [...row.querySelectorAll('td')].map((cell) => cell.textContent.replace(/[\u200e\u200f\u2066-\u2069]/gu, '').replace(/\s+/gu, ' ').trim())));
const columnNames = () => grid.locator('thead tr').first().locator('th').evaluateAll((cells) => cells.map((cell) => cell.textContent.trim()).filter(Boolean));
/** The visible fields after the changes above: no building, no photo, the time first. */
const VISIBLE = ['dateTime', ...ALL_FIELDS.filter((name) => !['dateTime', 'building', 'photo'].includes(name))];

await section('the table', async () => {
  await readsAgain(() => page.getByTestId('traffic-count').selectOption('50'), ({ recordCount }) => recordCount === 50);
  await page.getByTestId('traffic-option-table').click();
  await grid.locator('tr.grid-view-row').first().waitFor();
  const events = await latest();
  check('its columns are the fields of the cards, in the same order', json(await columnNames()) === json(VISIBLE.map((name) => headers[name])), json(await columnNames()));
  const rows = await rowTexts();
  const wrong = events.flatMap((event, index) => {
    const texts = expectedTexts(event, t);
    return json(rows[index]?.slice(0, VISIBLE.length)) === json(VISIBLE.map((name) => texts[name] ?? '')) ? [] : [`${json(rows[index])} / ${json(texts)}`];
  });
  check('a row for each traffic with the same texts', rows.length === events.length && wrong.length === 0, wrong[0]);
  const tones = await grid.locator('tr.grid-view-row').evaluateAll((items) => items.map((row) => ['refused', 'exit', 'allowed'].find((tone) => row.classList.contains(`traffic-tone-${tone}`))));
  check('the tone of a row says refused, exit or passed', json(tones) === json(events.map((event) => (event.eventType === 2 ? 'refused' : attendanceOf(event).ioType === 2 ? 'exit' : 'allowed'))));
  await shot('traffic-monitoring-4-table');

  const calls = latestCalls();
  const label = fill(t.gridView.filterColumn, { column: headers.result });
  await setFilterValues(grid, label, [2]);
  const refused = events.filter(({ eventType }) => eventType === 2);
  // A column filter is applied after a short pause.
  const hasRows = (count) => page.waitForFunction((wanted) => document.querySelectorAll('tr.grid-view-row').length === wanted, count, { timeout: 3000 }).then(() => true, () => false);
  check('the filter of a column narrows the table alone, without a request', await hasRows(refused.length) && await filterCount(grid, label) === 1 && latestCalls() === calls);
  await setFilterValues(grid, label, []);
  check('and gives everything back', await hasRows(events.length));
  await grid.locator('.grid-view-sort', { hasText: headers.fullName }).click();
  const names = (await rowTexts()).map((row) => row[VISIBLE.indexOf('fullName')]);
  check('a column sorts it', json(names) === json([...names].sort((first, second) => first.localeCompare(second, 'fa'))) || json(names) !== json(rows.map((row) => row[VISIBLE.indexOf('fullName')])));

  await grid.locator('details > summary').click();
  await grid.locator('details li').filter({ has: page.getByText(headers.photo, { exact: true }) }).locator('input').check();
  await grid.locator('details > summary').click();
  check('the photo can be a column', (await columnNames()).includes(headers.photo));
  for (const [format, read] of [['CSV', (path) => readFileSync(path, 'utf8').replace(/^\ufeff/u, '').split(/\r?\n/u)[0]], ['Excel', null]]) {
    const download = page.waitForEvent('download');
    await grid.getByRole('button', { name: t.gridView.export?.[format.toLowerCase()] ?? format }).click();
    const file = await (await download).path();
    if (read) check(`${format}: the visible fields without the photo`, plain(read(file)).includes(headers.fullName) && !read(file).includes(headers.photo) && read(file).includes(headers.carTag), read(file));
    else check(`${format}: a file is made`, readFileSync(file).length > 1000);
  }
  await page.getByTestId('traffic-option-cards').click();
  // A photo that is still being read has no place holder.
  const everyCardHasPhoto = () => document.querySelectorAll('[data-testid=traffic-photo], [data-testid=traffic-photo-icon]').length === document.querySelectorAll('[data-testid=traffic-card]').length;
  check('the cards have the same change', await page.waitForFunction(everyCardHasPhoto, null, { timeout: 4000 }).then(() => true, () => false));
  await fieldMenu.locator('summary').click();
  await fieldMenu.getByRole('button', { name: m.toolbar.resetFields, exact: true }).click();
  await fieldMenu.locator('summary').click();
  check('«reset» gives the default fields', (await readCards(page)).every(({ order }) => order.every((name) => DEFAULT_FIELDS.includes(name)) && order[0] === 'fullName'));
});

// ---------------------------------------------------------------- the details window

const dialogOf = (target = page) => target.getByRole('dialog', { name: t.attendanceReports.details.attendanceTitle, exact: true });
await section('the details', async () => {
  const events = await latest();
  const infos = await Promise.all(events.map(async (event) => ({ event, files: await api(`/api/core/Attendance/GetMonitoringFilesInfo/${event.eventType}/${attendanceOf(event).id}`) })));
  const isMovie = ({ fileName }) => fileName.endsWith('.mp4');
  const picks = [
    ['a photo and a movie', infos.find(({ files }) => files.some(isMovie) && files.some((file) => !isMovie(file)))],
    ['nothing', infos.find(({ files, event }) => files.length === 0 && !dataOf(event).personInfo.personId)],
    ['refused with a photo', infos.find(({ files, event }) => files.length > 0 && event.eventType === 2)],
  ];
  for (const [name, pick] of picks) {
    if (!pick) {
      untested.push(`the details of a traffic with: ${name}`);
      continue;
    }
    const { event, files } = pick;
    await card(page, event).scrollIntoViewIfNeeded();
    // On the photo, as the guard does.
    await card(page, event).locator('[data-testid=traffic-photo], [data-testid=traffic-photo-icon]').click({ force: true });
    const dialog = dialogOf();
    await dialog.waitFor();
    await dialog.locator('.animate-spin').first().waitFor({ state: 'detached' });
    const texts = expectedTexts(event, t);
    const shown = Object.fromEntries(await dialog.locator('dl > div').evaluateAll((parts) => parts.map((part) => [part.querySelector('dt').textContent.trim(), part.querySelector('dd').textContent.trim()])));
    check(`${name}: a click on the photo opens its details`, shown[f.door] === texts.door && shown[f.building] === texts.building && plain(shown[f.dateTime]) === texts.dateTime.slice(0, -3)
      && (event.eventType === 1 || shown[f.refusalReason] === texts.result), json(shown));
    const photos = dialog.locator(`img[alt="${t.attendanceReports.details.photo}"]`);
    if (files.some((file) => !isMovie(file))) await photos.first().waitFor();
    check(`${name}: ${files.length} file(s)`, await photos.count() === files.filter((file) => !isMovie(file)).length
      && await dialog.getByRole('button', { name: t.attendanceReports.details.playMovie, exact: true }).count() === files.filter(isMovie).length
      && await dialog.getByText(t.attendanceReports.details.noFiles).count() === (files.length ? 0 : 1));
    if (files.some(isMovie)) {
      await dialog.getByRole('button', { name: t.attendanceReports.details.playMovie, exact: true }).first().click();
      const video = dialog.locator('video');
      await video.waitFor();
      check(`${name}: the movie is read when it is played`, (await mediaBytes(video)).length > 1000);
    }
    await shot(`traffic-monitoring-5-details-${picks.findIndex(([other]) => other === name)}`);
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'detached' });
  }
});

// ---------------------------------------------------------------- errors, languages, widths

await section('errors of the API', async () => {
  await page.route(`**${LATEST}`, (route) => route.fulfill({ status: 500, body: '{}' }));
  const before = await readCards(page);
  await page.getByTestId('refresh').click();
  const problem = page.getByRole('alert').filter({ hasText: m.loadError });
  await problem.waitFor();
  check('a failed request says so and keeps the traffics that are there', json(await readCards(page)) === json(before));
  await page.unroute(`**${LATEST}`);
  await readsAgain(() => problem.getByRole('button', { name: m.retry }).click());
  check('«try again» brings them', await problem.count() === 0);
  await page.route('**/api/core/BuildingDoor/SearchFullInfo', (route) => route.fulfill({ status: 500, body: '{}' }));
  await openPage();
  await page.getByTestId('toggle-filters').click();
  const missing = page.getByTestId('traffic-filters').getByText(m.placesLoadError);
  check('without the lists of the filters the traffics are there', await missing.isVisible() && await cards(page).count() > 0);
  await page.unroute('**/api/core/BuildingDoor/SearchFullInfo');
  await page.getByTestId('traffic-filters').getByRole('button', { name: m.retry }).click();
  await missing.waitFor({ state: 'detached' });
  check('«try again» brings the lists', (await trafficFilterOptions(page, 'trafficFilterDoors')).length > 1);
  await page.getByTestId('toggle-filters').click();
});

await section('languages, dark, a phone', async () => {
  const state = await page.context().storageState();
  for (const [language, colorScheme, width] of [['en', 'dark', 1440], ['ar', 'light', 390], ['fa', 'dark', 390]]) {
    const context = await browser.newContext({ storageState: state, colorScheme, viewport: { width, height: 844 }, ignoreHTTPSErrors: true });
    const other = await context.newPage();
    await other.addInitScript(([code, theme]) => {
      localStorage.setItem('guardian.language', code);
      localStorage.setItem('guardian.theme', theme);
    }, [language, colorScheme]);
    await openPage(other);
    if (width < 500) await other.locator('header button').first().click(); // the side menu takes half of a phone
    await other.waitForTimeout(400);
    await other.getByTestId('toggle-filters').click();
    const texts = locales[language].trafficMonitoring;
    const words = await other.getByTestId('traffic-monitoring').innerText();
    check(`${language}, ${colorScheme}, ${width}px: its own texts and no missing one`, words.includes(texts.title) && words.includes(texts.toolbar.refresh) && !/trafficMonitoring\.|attendanceReports\.|gridView\./u.test(words)
      && await other.evaluate(() => document.documentElement.dir) === (language === 'en' ? 'ltr' : 'rtl'));
    await other.locator('.grid-view-palette summary').click();
    const wide = await other.evaluate(() => {
      const box = document.querySelector('[data-testid=traffic-monitoring]').getBoundingClientRect();
      return [...document.querySelectorAll('[data-testid=traffic-monitoring] *')].filter((node) => {
        const own = node.getBoundingClientRect();
        return own.width > 0 && !node.closest('.sr-only, details:not([open]) > div') && (own.left < box.left - 1 || own.right > box.right + 1);
      }).map((node) => `${node.tagName} ${node.className}`.slice(0, 100));
    });
    check(`${language}, ${colorScheme}, ${width}px: nothing sticks out`, wide.length === 0, json(wide.slice(0, 3)));
    await other.screenshot({ path: `tools/ui-check/out/traffic-monitoring-6-${language}-${width}.png` });
    await context.close();
  }
});

check('no error on the page', pageErrors.length === 0, json(pageErrors));
if (untested.length) console.log(`not covered by the traffics of this database:\n  ${untested.join('\n  ')}`);
await close();
await giveViewBack();
finish();
