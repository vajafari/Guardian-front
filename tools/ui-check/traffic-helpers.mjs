// Helpers of the checks of «مانیتورینگ تردد» (traffic-monitoring.mjs, traffic-monitoring-live.mjs). The traffics are made the way the
// communication service and a plate camera send them, and what the page must show for one is worked out here from the answer of the API,
// not with the code of the page. Needs GUARDIAN_UI_HARDWARE_USER / GUARDIAN_UI_HARDWARE_PASSWORD: an external application with the
// hardware role. A traffic stays in the database (the API deletes only manual ones), so these checks are for a test database only.
import { API_URL } from './access-world.mjs';

export const LATEST = '/api/core/Attendance/GetLatestRecordsForMonitoring';
export const DEFAULT_FIELDS = ['photo', 'fullName', 'position', 'result', 'ioType', 'door', 'building', 'dateTime', 'plate'];
export const ALL_FIELDS = [...DEFAULT_FIELDS, 'personNumber', 'usage', 'source', 'verificationStyle', 'cardNumber', 'device', 'camera', 'car', 'carTag'];

async function submit(action, body) {
  const { GUARDIAN_UI_HARDWARE_USER: user, GUARDIAN_UI_HARDWARE_PASSWORD: password } = process.env;
  if (!user || !password) throw new Error('Set GUARDIAN_UI_HARDWARE_USER and GUARDIAN_UI_HARDWARE_PASSWORD');
  const response = await fetch(`${API_URL}/api/general/${action}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Basic ${btoa(`${user}:${password}`)}` }, body: JSON.stringify(body),
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`${action} ${response.status} ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : null;
}
const utc = (moment) => `${new Date(moment).toISOString().slice(0, 19)}Z`;

/** Now, but never the same second twice: traffics of one second have no order. */
let lastMoment = 0;
const nextMoment = () => {
  lastMoment = Math.max(Date.now(), lastMoment + 1000);
  return lastMoment;
};

/** A person passes the door: its board reports it. */
export const pass = (door, userIdOnDevice, moment = nextMoment()) => submit('HardwareEvent/SubmitIoEvent', {
  deviceId: door.deviceId, doorId: door.id, userIdOnDevice, attendanceDateTime: utc(moment), verificationStyle: 3, ioType: 1, statusCode: 0, rfCardNumber: '1',
});
/** Does something while the door is neither an entry nor an exit, for example `pass`, and gives the door its direction back. */
export async function withoutDirection(api, door, run) {
  const { calendarCodesFullInfo: calendarCodes, masterAccessPrimerGroupsFullInfo: masterAccessPrimerGroups, ...saved } = await api(`/api/core/BuildingDoor/GetById/${door.id}`);
  const save = (ioType) => api('/api/core/BuildingDoor/Save/1', { ...saved, calendarCodes, masterAccessPrimerGroups, ioType });
  await save(0);
  try {
    await run();
  } finally {
    await save(saved.ioType);
  }
}
/** The board refuses a card, of a person whom it knows or of nobody. */
export const refuse = (door, rfCardNumber, { userIdOnDevice = null, moment = nextMoment(), image = null } = {}) => submit('HardwareEvent/SubmitInvalidIoEvent', {
  id: 1, userIdOnDevice, rfCardNumber, deviceId: door.deviceId, doorId: door.id, attendanceDateTime: utc(moment), verificationStyle: 3, statusCode: 0,
  reason: 1, attendanceSource: 1, image,
});
/** A plate camera reads a plate; the readings of one waiting car have the same `attendanceUniqueId`. */
export const readPlate = (cameraId, plateString, attendanceUniqueId, carImage, moment = nextMoment()) => submit('HardwareEvent/SubmitParkingCameraEvent', {
  cameraId, plateString, plateType: 0, attendanceDateTime: utc(moment), attendanceUniqueId, carImage, plateImage: carImage,
});
/** The camera service gives a photo of an event of the traffic. */
export const sendPhoto = (traffic, cameraId, image) => submit('CameraCallback/CaptureImageCallback', {
  token: `${traffic.eventType === 1 ? 'ValidAttendance' : 'InvalidAttendance'}:${attendanceOf(traffic).id}`, camera_id: cameraId, image_base64: image,
});

export const dataOf = (event) => event.validAttendanceEventData ?? event.invalidAttendanceEventData;
export const attendanceOf = (event) => dataOf(event).attendance;
export const trafficIds = (events) => events.map((event) => attendanceOf(event).id);

const PLATE_CAMERA_SOURCE = 2;
/** The last traffics that the user may see, newest first, without the refused readings of a car that its camera read again later. */
export async function readLatest(api, recordCount = 50, filters = {}) {
  const events = await api(LATEST, { recordCount, ...filters });
  return events.filter((event, index) => event.eventType === 1 || !events.slice(0, index).some((later) => attendanceOf(later).attendanceSource === PLATE_CAMERA_SOURCE
    && attendanceOf(later).attendanceUniqueId && attendanceOf(later).attendanceUniqueId === attendanceOf(event).attendanceUniqueId));
}

const MONITORING_SETTINGS = 2;
/** The settings of the monitoring pages in the profile of the user: { 2: this page, 7: the camera page }. */
export async function readMonitoringProfile(api) {
  const entry = (await api('/api/core/UserProfile/GetAll')).find(({ settingCode }) => settingCode === MONITORING_SETTINGS);
  return JSON.parse(entry?.settingValue || '{}').monitoringSettings ?? {};
}
const saveMonitoringProfile = (api, monitoringSettings) => api('/api/core/UserProfile/Save', {
  settingCode: MONITORING_SETTINGS, settingValue: JSON.stringify({ monitoringSettings }),
});
/** The page opens with its default view; the returned function gives the user the saved one back. */
export async function startWithDefaultView(api) {
  const saved = await readMonitoringProfile(api);
  // The camera page always has an entry, so that a check sees whether it stays as it is.
  await saveMonitoringProfile(api, { 7: {}, ...saved, 2: undefined });
  return () => saveMonitoringProfile(api, saved);
}

/** Text without the marks that keep a number or a plate in its own direction. */
export const plain = (text) => (text ?? '').replace(/[\u200e\u200f\u2066-\u2069]/gu, '').replace(/\s+/gu, ' ').trim();

/** «۱۴۰۵/۱۰/۰۸ ۱۴:۰۵:۰۷» of a local time without a zone, as the API gives it. */
function persianMoment(value) {
  const moment = new Date(value);
  const day = new Intl.DateTimeFormat('fa-IR-u-ca-persian-nu-arabext', { year: 'numeric', month: '2-digit', day: '2-digit' }).format(moment);
  const time = new Intl.DateTimeFormat('fa-IR-u-nu-arabext', { hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).format(moment);
  return plain(`${day} ${time}`);
}

/** The text of every field that a traffic has, by the field's name (Persian page); one without a value is not there, the photo never is. */
export function expectedTexts(event, t) {
  const { attendance, personInfo, doorInfo, buildingInfo, deviceInfo, cameraInfo, carInfo } = dataOf(event);
  const plate = attendance.plateString || carInfo?.plateString;
  const texts = {
    fullName: [personInfo.firstName, personInfo.lastName].filter(Boolean).join(' ') || t.trafficMonitoring.unknownPerson,
    position: personInfo.positionTitle,
    result: event.eventType === 1 ? t.trafficMonitoring.results[1] : t.refusalReasons[attendance.validateResult],
    ioType: attendance.ioType === null || attendance.ioType === undefined ? '' : t.attendanceReports.ioTypes[attendance.ioType],
    door: doorInfo?.doorTitle,
    building: buildingInfo?.buildingTitle,
    dateTime: persianMoment(attendance.attendanceDateTime),
    plate, // its Latin digits look Persian only in the font of the page
    personNumber: personInfo.personNumberOnDevice && String(personInfo.personNumberOnDevice),
    usage: t.buildingDoors.usages[attendance.doorUsage],
    source: t.attendanceReports.sources[attendance.attendanceSource],
    verificationStyle: attendance.verificationStyle ? t.attendanceReports.verificationStyles[attendance.verificationStyle] : '',
    cardNumber: attendance.rfCardNumber,
    device: deviceInfo?.deviceTitle,
    camera: cameraInfo?.cameraTitle,
    car: carInfo?.title,
    carTag: carInfo?.tagNumber,
  };
  return Object.fromEntries(Object.entries(texts).map(([name, text]) => [name, plain(text)]).filter(([, text]) => text !== ''));
}

/** The same on a card. Its badges stand without a name, so a traffic without a direction (0) has no badge for it. */
export const cardTexts = (event, t) => Object.fromEntries(Object.entries(expectedTexts(event, t)).filter(([name]) => name !== 'ioType' || attendanceOf(event).ioType));

// ---------------------------------------------------------------- the page

export const cards = (page) => page.getByTestId('traffic-card');
export const card = (page, event) => page.locator(`[data-testid=traffic-card][data-traffic-id="${attendanceOf(event).id}"]`);

/** What every card shows: { id, result, isFresh, order: the names of its fields, texts: { name: text } }. */
export const readCards = (page) => cards(page).evaluateAll((elements) => elements.map((element) => {
  const fields = [...element.querySelectorAll('[data-field]')];
  return {
    id: element.dataset.trafficId, result: Number(element.dataset.result), isFresh: element.dataset.fresh === 'true', order: fields.map(({ dataset }) => dataset.field),
    texts: Object.fromEntries(fields.map((field) => [field.dataset.field, field.querySelector('dd').textContent.replace(/[\u200e\u200f\u2066-\u2069]/gu, '').replace(/\s+/gu, ' ').trim()])),
  };
}));

/** Waits until the page has drawn the traffics that it last asked for. */
export const trafficsAreRead = (page) => page.waitForFunction(() => {
  const refresh = document.querySelector('[data-testid=refresh]');
  return refresh && !refresh.classList.contains('cursor-not-allowed');
}, null, { timeout: 15000 });

/** Ticks exactly these options (by their text) of one of the filters above the page. */
export async function setTrafficFilter(page, id, labels) {
  const field = page.locator(`#${id}`);
  await field.click();
  const list = field.locator('xpath=..').getByRole('listbox');
  await list.waitFor();
  for (const option of await list.locator('label').all()) {
    const box = option.locator('input');
    const isWanted = labels.includes((await option.innerText()).trim());
    if (isWanted !== await box.isChecked()) await box.setChecked(isWanted);
  }
  await page.keyboard.press('Escape');
  await list.waitFor({ state: 'detached' });
}

/** The texts of a filter's options. */
export async function trafficFilterOptions(page, id) {
  const field = page.locator(`#${id}`);
  await field.click();
  const list = field.locator('xpath=..').getByRole('listbox');
  await list.waitFor();
  const texts = (await list.locator('label').allInnerTexts()).map((text) => text.trim());
  await page.keyboard.press('Escape');
  await list.waitFor({ state: 'detached' });
  return texts;
}

/** The bytes of an image or movie element of the page, as base64. */
export const mediaBytes = (locator) => locator.evaluate(async (element) => {
  const bytes = new Uint8Array(await (await fetch(element.src)).arrayBuffer());
  let text = '';
  for (const byte of bytes) text += String.fromCharCode(byte);
  return btoa(text);
});
