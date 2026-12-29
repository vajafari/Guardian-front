// Live check of the window «جزئیات تردد» / «جزئیات رویداد» (components/EventDetailsDialog) that five reports open: the traffic, the
// refused traffic, the parking traffic (its entrance and its exit), the cars in a parking and the device events. It shows the fields that
// the row has, the person's photo, and the photos and movies of the row with the picture of the reader or the plate camera first; a photo
// opens in a new tab, a movie is read only when it is played. The description of a refused traffic and of a device event is written there.
// It uses the rows that the first page of each report has and changes nothing but one description, which it puts back. A database with rows
// that have a photo, a movie, a picture of the reader and no file at all covers everything; what has no row is named at the end.
// Needs GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD (admin), GUARDIAN_API_URL and GUARDIAN_UI_URL; optional: GUARDIAN_UI_VIEW_USER /
// GUARDIAN_UI_VIEW_PASSWORD (view-only, with the report menus). node tools/ui-check/event-details.mjs
import { createHash } from 'node:crypto';
import { BASE_URL, openSession } from './session.mjs';
import { createResults, filterGrid, fitsSideways, locales, signIn } from './access-world.mjs';

const { check, section, finish } = createResults();
const api = await signIn();
const t = locales.fa;
const fields = t.attendanceReports.fields;
const d = t.attendanceReports.details;
const untested = [];
const ATTENDANCE = '/api/core/Attendance';

const personText = (number, row) => [number, [row.FirstName, row.LastName].filter(Boolean).join(' ')].filter(Boolean).join(' - ');
const passFields = (row, personNumber) => ({
  person: personText(personNumber, row), nationalId: row.NationalId, cardNumber: row.RfCardNumber, building: row.BuildingTitle, car: row.CarTitle,
  plate: row.PlateString && true, parkPlaceGroup: row.ParkPlaceGroupTitle,
});
const readerFields = (row) => ({
  ...passFields(row, row.PersonCurrentNumberOnDevice), device: row.DeviceTitle, deviceType: row.DeviceTypeTitle, door: row.DoorTitle, camera: row.CameraTitle,
  ioType: t.attendanceReports.ioTypes[row.IoType], verificationStyle: row.VerificationStyle && t.attendanceReports.verificationStyles[row.VerificationStyle],
  source: t.attendanceReports.sources[row.AttendanceSource], dateTime: true,
});
const pairSide = (row, side) => ({
  ...passFields(row, row.PersonCurrentNumberOnDevice), parking: row.ParkingTitle, device: row[`${side}DeviceTitle`], door: row[`${side}DoorTitle`],
  camera: row[`${side}CameraTitle`], ioType: t.attendanceReports.ioTypes[side === 'Entrance' ? 1 : 2],
  source: t.attendanceReports.sources[row[`${side}AttendanceSource`]], dateTime: true,
});

/** `items(row)`: what the row can open, as { button, id, values, isRead }; an item that no device or camera read has no button. */
const REPORTS = [
  {
    route: '/attendance', grid: `${ATTENDANCE}/GridViewData`, filesInfo: `${ATTENDANCE}/GetFilesInfo`, title: d.attendanceTitle,
    items: (row) => [{ button: d.button, id: row.Id, values: readerFields(row), isRead: Boolean(row.DeviceId || row.CameraId) }],
  },
  {
    route: '/attendance/invalid', grid: `${ATTENDANCE}/GridViewInvalidAttendance`, filesInfo: `${ATTENDANCE}/GetInvalidAttendanceFilesInfo`, title: d.attendanceTitle,
    items: (row) => [{
      button: d.button, id: row.Id, isRead: true,
      values: { ...readerFields(row), refusalReason: t.refusalReasons[row.ValidateResult] ?? String(row.ValidateResult) },
    }],
  },
  {
    route: '/attendance/parking', grid: `${ATTENDANCE}/GridViewParkingAttendance`, filesInfo: `${ATTENDANCE}/GetParkingAttendanceFilesInfo`, title: d.attendanceTitle,
    items: (row) => [['Entrance', d.entranceButton], ['Exit', d.exitButton]].map(([side, button]) => ({
      button, id: row[`${side}AttendanceId`], values: pairSide(row, side),
      isRead: Boolean(row[`${side}AttendanceId`] && (row[`${side}DeviceId`] || row[`${side}CameraId`])),
    })),
  },
  {
    route: '/attendance/cars-in-parking', grid: `${ATTENDANCE}/GridViewCarsInParking`, filesInfo: `${ATTENDANCE}/GetParkingAttendanceFilesInfo`, title: d.attendanceTitle,
    items: (row) => [{
      button: d.button, id: row.AttendanceId, isRead: Boolean(row.DeviceId || row.CameraId),
      values: {
        ...passFields(row, ''), parking: row.ParkingTitle, device: row.DeviceTitle, door: row.DoorTitle, camera: row.CameraTitle,
        ioType: t.attendanceReports.ioTypes[1], source: t.attendanceReports.sources[row.AttendanceSource], dateTime: true,
      },
    }],
  },
  {
    route: '/device-log-report', grid: '/api/core/DeviceLog/GridViewData', filesInfo: '/api/core/DeviceLog/GetFilesInfo', title: d.eventTitle,
    items: (row) => [{
      button: d.button, id: row.Id, isRead: true,
      values: {
        event: t.deviceEvents[row.LogType], person: personText('', row), personNumberOnDevice: String(row.PersonNumberOnDevice), building: row.BuildingTitle, door: row.DoorTitle,
        device: `${row.DeviceNumber} - ${row.DeviceTitle}`, producer: true, dateTime: true,
      },
    }],
  },
];

const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
/** The photo or movie elements of the window: loaded, and the digest of what they show. */
const mediaOf = (locator) => locator.evaluateAll((elements) => Promise.all(elements.map(async (element) => {
  if (element.tagName === 'IMG') await element.decode().catch(() => {});
  const digest = await crypto.subtle.digest('SHA-256', await (await fetch(element.src)).arrayBuffer());
  return { isLoaded: (element.naturalWidth ?? element.videoWidth) > 0, sha: [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('') };
})));

/** Opens a report and returns its first page: every item of its rows with its place on the page and its files. */
async function openReport(page, { route, grid, filesInfo, items }) {
  const loaded = page.waitForResponse((response) => new URL(response.url()).pathname === grid);
  await page.goto(`${BASE_URL}${route}`, { waitUntil: 'commit' });
  const { rows } = await (await loaded).json();
  if (rows.length) await page.locator('tr.grid-view-row').nth(rows.length - 1).waitFor();
  return Promise.all(rows.flatMap((row, index) => items(row).map(async (item) => ({
    ...item, row, index,
    files: item.isRead ? await api(`${filesInfo}/${item.id}`) : [],
    hasPersonPhoto: Boolean(row.PersonId) && await hasPersonPhoto(row.PersonId),
  }))));
}
const personPhotos = new Map();
/** Person/GetImage answers nothing without a photo, and a photo is no JSON. */
function hasPersonPhoto(personId) {
  if (!personPhotos.has(personId)) personPhotos.set(personId, api(`/api/core/Person/GetImage/${personId}`).then(() => false, (error) => error instanceof SyntaxError));
  return personPhotos.get(personId);
}
const buttonOf = (page, { index, button }) => page.locator('tr.grid-view-row').nth(index).getByRole('button', { name: button, exact: true });
async function openDetails(page, item, title = d.attendanceTitle) {
  await buttonOf(page, item).click();
  const dialog = page.getByRole('dialog', { name: title, exact: true });
  await dialog.waitFor();
  return dialog;
}
async function closeDetails(page, dialog) {
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'detached' });
}
const photosOf = (dialog, texts = d) => dialog.locator(`img[alt="${texts.photo}"]`);
const movieButtons = (dialog, texts = d) => dialog.getByRole('button', { name: texts.playMovie, exact: true });
const isMovie = ({ fileName }) => fileName.endsWith('.mp4');
/** Waits until the files are in their places and nothing is being read any more. */
async function settled(dialog, { files }, texts = d) {
  if (files.length) await dialog.locator(`img[alt="${texts.photo}"], button[aria-label="${texts.playMovie}"]`).nth(files.length - 1).waitFor();
  await dialog.locator('.animate-spin').first().waitFor({ state: 'detached' });
}

const { page, context, apiLog, shot, close } = await openSession();
page.setDefaultTimeout(10000);
const pageErrors = [];
page.on('pageerror', (problem) => pageErrors.push(problem.message));
/** What the server answered for each file, by its name. */
const served = new Map();
page.on('response', (response) => {
  const name = /Get(?:\w*Attendance)?File\/[^/]+\/([^/?]+)$/.exec(response.url())?.[1];
  if (name && response.status() === 200) served.set(atob(decodeURIComponent(name)), response.body().then(sha));
});
/** The first row with a photo and a movie: the later parts use it. */
let showcase = null;

for (const report of REPORTS) {
  await section(report.route, async () => {
    served.clear(); // the same traffic can be in two reports
    const items = await openReport(page, report);
    const readItems = items.filter(({ isRead }) => isRead);
    const picks = {
      'a photo and a movie': readItems.find(({ files }) => files.some(isMovie) && files.some((file) => !isMovie(file))),
      'a picture of the reader or the plate camera': readItems.find(({ files }) => files[0]?.isMain && files.length > 1),
      'no file': readItems.find(({ files, hasPersonPhoto: hasPhoto }) => !files.length && !hasPhoto),
      'no file but the photo of the person': readItems.find(({ files, hasPersonPhoto: hasPhoto }) => !files.length && hasPhoto),
    };
    for (const [kind, item] of Object.entries(picks)) {
      if (!item) {
        untested.push(`${report.route}: ${kind}`);
        continue;
      }
      const name = `${report.route}, ${kind}`;
      const dialog = await openDetails(page, item, report.title);
      await settled(dialog, item);
      const shown = Object.fromEntries(await dialog.locator('dl > div').evaluateAll((parts) => parts.map((part) => [part.querySelector('dt').textContent.trim(), part.querySelector('dd').textContent.trim()])));
      const expected = Object.entries(item.values).filter(([, value]) => value).map(([key, value]) => [fields[key], value]);
      check(`${name}: every field that the row has, and no empty one`, JSON.stringify(Object.keys(shown).filter((label) => label !== fields.description).sort()) === JSON.stringify(expected.map(([label]) => label).sort())
        && expected.every(([label, value]) => value === true || shown[label] === value) && Object.values(shown).every(Boolean), `${JSON.stringify(shown)} / ${JSON.stringify(expected)}`);
      const photos = item.files.filter((file) => !isMovie(file));
      const seen = await mediaOf(photosOf(dialog));
      check(`${name}: its ${photos.length} photo(s) in the order of the list, the main one first`, seen.length === photos.length && seen.every(({ isLoaded }) => isLoaded)
        && JSON.stringify(seen.map((photo) => photo.sha)) === JSON.stringify(await Promise.all(photos.map(({ fileName }) => served.get(fileName)))), JSON.stringify({ seen, photos }));
      const movies = item.files.filter(isMovie);
      check(`${name}: ${movies.length} movie(s) wait for a click and are not read before it`, await movieButtons(dialog).count() === movies.length && await dialog.locator('video').count() === 0
        && movies.every(({ fileName }) => !served.has(fileName)));
      check(`${name}: the personal photo ${item.hasPersonPhoto ? 'is there with its caption' : 'is left out'}`, await dialog.locator('figure', { hasText: d.personPhoto }).count() === (item.hasPersonPhoto ? 1 : 0));
      check(`${name}: ${item.files.length || item.hasPersonPhoto ? 'no word of a missing file' : '«فاقد عکس و فیلم»'}`, await dialog.getByText(d.noFiles).count() === (item.files.length || item.hasPersonPhoto ? 0 : 1));
      if (movies.length) {
        await movieButtons(dialog).first().click();
        const video = dialog.locator('video');
        await video.evaluate((element) => new Promise((resolve, reject) => {
          if (element.readyState >= 2) resolve();
          element.addEventListener('loadeddata', resolve);
          setTimeout(() => reject(new Error(`the movie did not load: ${element.error?.message}`)), 8000);
        }));
        const [playing] = await mediaOf(video);
        check(`${name}: the movie plays`, playing.isLoaded && playing.sha === await served.get(movies[0].fileName) && await video.evaluate((element) => element.controls));
        if (photos.length) showcase ??= { report, item };
      }
      await shot(`event-details${report.route.replaceAll('/', '-')}-${Object.keys(picks).indexOf(kind)}`);
      await closeDetails(page, dialog);
    }
    const typed = items.filter((item) => !item.isRead);
    if (['/attendance', '/attendance/parking', '/attendance/cars-in-parking'].includes(report.route)) {
      if (typed.some(({ id }) => id)) check(`${report.route}: a traffic that no device or camera read has no button`, (await Promise.all(typed.map((item) => buttonOf(page, item).count()))).every((count) => count === 0));
      else untested.push(`${report.route}: a traffic without a device and a camera`);
    }
  });
}

if (!showcase) untested.push('a photo in a new tab and the failures: no row has both a photo and a movie');
else {
  const { report, item } = showcase;
  await section('a photo opens in a new tab', async () => {
    await openReport(page, report);
    const dialog = await openDetails(page, item, report.title);
    await settled(dialog, item);
    const opened = context.waitForEvent('page');
    await photosOf(dialog).first().click();
    const tab = await opened;
    await tab.waitForLoadState();
    check('the tab shows the photo in its own size', tab.url().startsWith('blob:') && await tab.locator('img').evaluate((image) => image.naturalWidth > 1), tab.url());
    await tab.close();
    check('the window is still open', await dialog.isVisible());
    await dialog.getByRole('button', { name: d.close, exact: true }).click();
    await dialog.waitFor({ state: 'detached' });
  });

  await section('what does not arrive', async () => {
    const filesInfo = `**${report.filesInfo}/**`;
    await page.route(filesInfo, (route) => route.abort());
    let dialog = await openDetails(page, item, report.title);
    await dialog.getByText(d.filesFailed).waitFor();
    check('the list: the window says so and keeps the fields', await dialog.locator('dl > div').count() > 0 && await dialog.getByText(d.noFiles).count() === 0);
    await page.unroute(filesInfo);
    await dialog.getByRole('button', { name: t.devices.retry }).click();
    await settled(dialog, item);
    check('another try brings the files', await photosOf(dialog).count() + await movieButtons(dialog).count() === item.files.length && await dialog.getByText(d.filesFailed).count() === 0);
    await closeDetails(page, dialog);

    const files = /Get(\w*Attendance)?File\//;
    await page.route(files, (route) => route.fulfill({ status: 500, contentType: 'application/json', body: '{"errorCodes":[24]}' }));
    await page.route('**/Person/GetImage/**', (route) => route.fulfill({ status: 500, contentType: 'application/json', body: '{"errorCodes":[6001]}' }));
    dialog = await openDetails(page, item, report.title);
    const photoCount = item.files.filter((file) => !isMovie(file)).length;
    await dialog.getByText(d.fileFailed).nth(photoCount - 1).waitFor();
    check('a photo: its place says so', await dialog.getByText(d.fileFailed).count() === photoCount && await photosOf(dialog).count() === 0);
    check('a person whom the user may not see: no photo, and only the photos of the traffic are missing', await dialog.locator('figure').count() === 0 && await dialog.getByText(d.noFiles).count() === 0);
    await movieButtons(dialog).first().click();
    await dialog.getByText(d.fileFailed).nth(photoCount).waitFor();
    await shot('event-details-failed');
    await page.unroute(files);
    await page.unroute('**/Person/GetImage/**');
    await movieButtons(dialog).first().click();
    await dialog.locator('video').waitFor();
    check('a movie: another click asks again and plays it', await dialog.locator('video').count() === 1);
    await closeDetails(page, dialog);
  });
}

/** The two reports with a description of the users. */
const WRITTEN = [
  [REPORTS[1], 'AttendanceDescription', 'UpdateInvalidAttendanceDescription'],
  [REPORTS[4], 'Description', 'SaveDescription'],
];
for (const [report, property, call] of WRITTEN) {
  await section(`${report.route}: the description`, async () => {
    const [item] = await openReport(page, report);
    if (!item) {
      untested.push(`${report.route}: the description`);
      return;
    }
    const original = item.row[property];
    const text = `PW Details ${Date.now()}`;
    const saved = () => page.waitForResponse((response) => response.url().endsWith(call));
    const reloaded = () => page.waitForResponse((response) => new URL(response.url()).pathname === report.grid);
    let dialog = await openDetails(page, item, report.title);
    const box = () => dialog.locator('#eventDescription');
    check('it is a field to write in, not a line to read', await box().inputValue() === original && await dialog.locator('dt', { hasText: fields.description }).count() === 0);

    await page.route(`**/${call}`, (route) => route.abort());
    await box().fill(text);
    await box().press('Enter');
    await dialog.getByText(d.errors['network-error']).waitFor();
    check('no connection: the window says so and keeps the text', await box().inputValue() === text && await dialog.getByRole('status').count() === 0);
    await page.unroute(`**/${call}`);

    await box().press('End');
    await box().press('Shift+Enter');
    await box().pressSequentially('2');
    check('Shift+Enter starts a new line', await box().inputValue() === `${text}\n2`);
    const [answer] = await Promise.all([saved(), reloaded(), box().press('Enter')]);
    await dialog.getByText(d.descriptionSaved).waitFor();
    check('Enter saves it and the window stays open', answer.status() === 200 && await box().inputValue() === `${text}\n2` && await dialog.getByText(d.errors['network-error']).count() === 0);
    await shot(`event-details-description${report.route.replaceAll('/', '-')}`);
    await closeDetails(page, dialog);
    await filterGrid(page, t, fields.description, text, report.grid);
    check('the list has it and finds the row by it', await page.locator('tr.grid-view-row').count() === 1 && (await page.locator('tr.grid-view-row').innerText()).includes(text));
    dialog = await openDetails(page, { ...item, index: 0 }, report.title);
    check('the next opening shows it', await box().inputValue() === `${text}\n2`);
    await box().fill(original);
    await Promise.all([saved(), reloaded(), dialog.getByRole('button', { name: d.saveDescription }).click()]);
    await dialog.getByText(d.descriptionSaved).waitFor();
    await closeDetails(page, dialog);
    const [first] = await openReport(page, report);
    check('it is put back as it was', first.id === item.id && first.row[property] === original, first.row[property]);
  });
}
check('no page error', pageErrors.length === 0, pageErrors.join(' | '));
check('no file was asked for without the right to it', !apiLog.some(({ status }) => status === 401 || status === 403), JSON.stringify(apiLog.filter(({ status }) => status === 401 || status === 403)));
await close();

if (process.env.GUARDIAN_UI_VIEW_USER) {
  await section('a view-only user', async () => {
    const session = await openSession({ user: process.env.GUARDIAN_UI_VIEW_USER, password: process.env.GUARDIAN_UI_VIEW_PASSWORD });
    try {
      session.page.setDefaultTimeout(15000);
      for (const [report, property] of WRITTEN) {
        const items = await openReport(session.page, report).catch(() => []);
        const item = items.find(({ row }) => row[property]) ?? items[0];
        if (!item) {
          untested.push(`view-only: ${report.route}`);
          continue;
        }
        const dialog = await openDetails(session.page, item, report.title);
        await settled(dialog, item);
        check(`view-only ${report.route}: the files are there, the description is only read`, await dialog.locator('#eventDescription').count() === 0 && await dialog.getByRole('button', { name: d.saveDescription }).count() === 0
          && await photosOf(dialog).count() + await movieButtons(dialog).count() === item.files.length && await dialog.locator('dt', { hasText: fields.description }).count() === (item.row[property] ? 1 : 0));
        await closeDetails(session.page, dialog);
      }
    } finally {
      await session.close();
    }
  });
}

if (showcase) {
  await Promise.all([['en', 'en-US', 'dark', 1440], ['ar', 'ar-SA', 'light', 390]].map(([language, locale, colorScheme, width]) =>
    section(`${language} ${width}`, async () => {
      const texts = locales[language];
      const names = texts.attendanceReports.details;
      const session = await openSession({ locale, colorScheme });
      try {
        session.page.setDefaultTimeout(15000);
        await session.page.evaluate((code) => localStorage.setItem('guardian.language', code), language);
        await session.page.setViewportSize({ width, height: 900 });
        await openReport(session.page, showcase.report);
        const isEvent = showcase.report.title === d.eventTitle;
        const dialog = await openDetails(session.page, { ...showcase.item, button: names.button }, isEvent ? names.eventTitle : names.attendanceTitle);
        await settled(dialog, showcase.item, names);
        check(`${language} ${width}: the window fits and is translated`, await fitsSideways(dialog) && !/attendanceReports\.|deviceEvents\.|refusalReasons\./.test(await dialog.innerText())
          && (await dialog.locator('dt').allInnerTexts()).includes(texts.attendanceReports.fields.dateTime));
        await session.shot(`event-details-${language}-${colorScheme}-${width}`);
      } finally {
        await session.close();
      }
    })));
}
if (untested.length) console.log(`not covered (no rows): ${untested.join(' ; ')}`);
finish();
