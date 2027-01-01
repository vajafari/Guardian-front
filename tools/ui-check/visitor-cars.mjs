// Live check of the cars of the guests (stage 6 of the visitor module): the settings in the building form (who may bring a car, its approval, the park
// place group of the guests), the tick of a unit and of a space, the cars and the group in the form of the staff (adding, a typing mistake, taking off, a
// place that accepts no car), the details with the history, the grid with its filters, Excel and CSV, the approval of a request with a car, the invitation
// of a resident with a group of their own car, an installation without the parking module, and en dark / ar / 390 px.
// Test data: access-world.mjs, a parking with three groups, a contract, a car of the resident and a user of theirs (`pw_guest_car`, only menu 3006). A guest
// form is never deleted in the application, so the forms of the test building are deleted with `sqlcmd`, with their cars. The settings are put back.
// Needs what visitor-forms.mjs needs, and GUARDIAN_UI_TEST_PASSWORD with the users of `setup-permission-users.mjs 3005`.
// node tools/ui-check/visitor-cars.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { BASE_URL, browserPart } from './session.mjs';
import { PRINCIPAL_ROLE, RENT_CONTRACT, createResults, createWorld, fill, filterGrid, fitsSideways, formReady, gridRow, locales, openTab, signIn } from './access-world.mjs';
import { clearFilter, setFilterValues } from './multiselect-filter-helpers.mjs';
import { chooseOption, optionValues, selectedLabel, selectedValue, waitForOptions } from './searchable-select.mjs';

const dates = await import(new URL('../../src/utils/dateTime.ts', import.meta.url));
const TAG = 'GuestCar';
/** The flag of the parking module in the licence (`types/applicationInfo`). */
const MODULE_PARKING = 256;
const PASSWORD = process.env.GUARDIAN_UI_TEST_PASSWORD;
if (!PASSWORD) throw new Error('Set GUARDIAN_UI_TEST_PASSWORD');
const SERVER = process.env.GUARDIAN_UI_SQL_SERVER;
const sql = (query) => execFileSync('sqlcmd', ['-S', SERVER ?? '.', ...(SERVER ? ['-E'] : ['-U', 'sa', '-P', 'master']), '-d', process.env.GUARDIAN_UI_DB ?? 'Guardian', '-C', '-b', '-I', '-h', '-1', '-W',
  '-f', '65001', '-Q', `SET NOCOUNT ON; ${query}`], { encoding: 'utf8' }).trim();
const deleteForms = () => sql(`DECLARE @f TABLE (Id uniqueidentifier); DECLARE @c TABLE (Id uniqueidentifier);
INSERT @f SELECT vf.Id FROM core.VisitorForm vf LEFT JOIN core.BuildingUnit bu ON bu.Id = vf.BuildingUnitId LEFT JOIN core.BuildingFloor bf ON bf.Id = bu.BuildingFloorId
LEFT JOIN core.BuildingSpace bs ON bs.Id = vf.BuildingSpaceId JOIN core.Building b ON b.Id = COALESCE(bf.BuildingId, bs.BuildingId) WHERE b.Title LIKE N'PW ${TAG} %';
INSERT @c SELECT CarId FROM core.CarVisitorForm WHERE VisitorFormId IN (SELECT Id FROM @f);
DELETE core.CarVisitorForm WHERE VisitorFormId IN (SELECT Id FROM @f); DELETE core.CarParkPlaceGroup WHERE CarId IN (SELECT Id FROM @c); DELETE core.Car WHERE Id IN (SELECT Id FROM @c);
DELETE core.DetailedLogChangeData WHERE EntityId IN (SELECT Id FROM @f); DELETE core.VisitorForm WHERE Id IN (SELECT Id FROM @f);
UPDATE core.Building SET VisitorParkPlaceGroupId = NULL WHERE Title LIKE N'PW ${TAG} %';`);

deleteForms(); // of a run that was stopped
const results = createResults();
const { check, finish } = results;
const world = await createWorld(TAG);
const { api, prefix, isoDay } = world;
const FORM = '/api/core/VisitorForm';
const SETTINGS = '/api/core/VisitorSetting';
const before = await api(`${SETTINGS}/Get`);
await api(`${SETTINGS}/Save`, { identificationTypes: [1], isEndDateTimeRequired: false, defaultDurationInHours: 24, maxDurationInDays: 7, recurringMaxDurationInDays: 90 });
const same = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();

// Two parkings of the building. Guests get the group «میهمانان» of the first one; the car of the resident is in «ساکنان».
const parking = await world.addParking('پارکینگ یک');
const addGroup = async (title) => {
  await api('/api/core/ParkPlaceGroup/Add', { parkingId: parking.id, title: `${prefix} ${title}`, simultaneousCarCount: 2, priority: 1 });
  return (await api('/api/core/ParkPlaceGroup/GetAll')).find((group) => group.title === `${prefix} ${title}`);
};
const [guests, vip, residents] = [await addGroup('میهمانان'), await addGroup('ویژه'), await addGroup('ساکنان')];
const building = await api(`/api/core/Building/GetById/${world.buildingId}`);
const saveBuilding = (changes) => api('/api/core/Building/Update', {
  id: building.id, buildingNumber: building.buildingNumber, title: building.title, isVisitorApprovalRequired: false, visitorCarMode: 2, isVisitorCarApprovalRequired: true,
  visitorParkPlaceGroupId: guests.id, ...changes,
});
const level = await world.addLevel('میهمان', [world.lobby]);
const unit101 = await world.unitOf(101);
const unit102 = await world.unitOf(102);
const hall = await world.spaceOf('C1');
for (const [kind, id] of [['BuildingUnit', unit101.id], ['BuildingUnit', unit102.id], ['BuildingSpace', hall.id]]) {
  const saved = await api(`/api/core/${kind}/GetById/${id}`);
  await api(`/api/core/${kind}/Update`, { ...saved, ...(kind === 'BuildingUnit' ? { title: Number(saved.title) } : {}), visitorAccessLevelId: level.id });
}
// A second building whose guests bring no car.
const second = await world.addBuilding('برج دو');
const secondFloor = await world.addFloor(1, 'طبقه دو', second.id);
await api('/api/core/BuildingUnit/Add', { buildingFloorId: secondFloor.id, title: 201, unitType: 1, buildingArea: 50, residancePersons: 1, isEmpty: false, visitorAccessLevelId: level.id });
const unit201 = (await api(`${FORM}/GetPlaces`)).find((place) => place.buildingTitle === second.title).buildingUnitId;

const resident = world.people.at(-1);
await api('/api/core/Contract/AggregateSave', {
  title: `${prefix} قرارداد`, contractNumber: TAG, contractType: RENT_CONTRACT, buildingUnitId: unit101.id, startDate: isoDay(-5), endDate: isoDay(60),
  contractPersons: [{ personId: resident.id, personRole: PRINCIPAL_ROLE }],
});
const RESIDENT_PLATE = '71 ب 345 11';
await api(`/api/core/Car/AddPersonCar/${resident.id}`, {
  id: crypto.randomUUID(), title: `${prefix} خودروی ساکن`, carType: 1, plateString: RESIDENT_PLATE, plateType: 0, modelName: null, color: null, tagNumber: null, autoOpenDoor: true,
  carDescription: null, startDateTime: null, endDateTime: null, verificationStyle: 2, isActive: true, carParkPlaceGroups: [{ parkPlaceGroupId: residents.id }],
});
const USER = 'pw_guest_car';
const OWN_DATA_ONLY = 2;
const userGroup = (await api('/api/core/UserGroup/GetAll')).find((group) => group.title === 'PW Guest Car');
if (!userGroup) {
  const id = crypto.randomUUID();
  const saved = await api('/api/core/UserGroup/Add', {
    id, title: 'PW Guest Car', accessType: OWN_DATA_ONLY, maxConcurrentSessions: 20, cidrPrefix: null, cidrPrefixLength: null, userGroupBuildings: [], userGroupPersons: [], userGroupContractors: [],
    userGroupAccesses: [], userGroupMenus: [{ userGroupId: id, menuCode: 3006, accessType: 2 }],
  });
  await api('/api/core/Account/Save/0', { id: '00000000-0000-0000-0000-000000000000', userGroupId: saved, username: USER, password: PASSWORD, isSystemAdmin: false, isActive: true, expireDate: null, personId: resident.id });
}
sql(`UPDATE core.Users SET PasswordChangeDate = GETUTCDATE(), PersonId = '${resident.id}' WHERE Username = '${USER}';`);
await api('/api/core/Config/ResetCache', {}).catch(() => {});
await saveBuilding({});
const residentApi = await signIn(USER, PASSWORD);

const fa = locales.fa;
const vf = fa.visitorForms;
const approvals = fa.visitorFormApprovals;
const at = (hours) => dates.dateToLocalDateTime(new Date(Math.floor(Date.now() / 60_000) * 60_000 + hours * 3_600_000));
const plain = (text) => text.replace(/[\u2066-\u2069\u200e\u200f]/gu, '').replace(/\s+/gu, ' ').trim();
const invite = async (lastName, cars, extra = {}) => (await residentApi(`${FORM}/MyAdd`, { buildingUnitId: unit101.id, lastName, startDateTime: at(1), endDateTime: at(5), cars, ...extra })).id;
const national = (plateString) => ({ plateString, plateType: 0 });
const asked = {
  changed: await invite('عوض‌شدنی', [national('12 ب 345 21'), national('13 ج 456 22')]),
  kept: await invite('همان گروه', [national('14 د 567 23')], { parkPlaceGroupId: residents.id }),
  shown: await invite('نمایشی', [national('15 س 678 24')]),
};
const withCar = (lastName, plates, extra = {}) => api(`${FORM}/Save/0`, { buildingUnitId: unit102.id, lastName, identificationType: 1, startDateTime: at(0), endDateTime: at(3), cars: plates.map(national), ...extra }).then(({ id }) => id);
const staff = { edit: await withCar('ویرایشی', ['21 ب 345 31', '22 ج 456 32']), filter: await withCar('صافی', ['88 ط 999 77'], { parkPlaceGroupId: vip.id }) };

const open = (page, path) => page.goto(`${BASE_URL}${path}`, { waitUntil: 'commit' });
const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const gone = (dialog) => dialog.waitFor({ state: 'detached' });
const dismiss = async (page, dialog) => { await page.keyboard.press('Escape'); await gone(dialog); };
const form = (page) => page.locator('[role=dialog]:has(#visitorFormPlace)');
const fieldOf = (view, label) => view.locator('div:has(> dt)').filter({ has: view.page().locator('dt', { hasText: new RegExp(`^${label}$`) }) }).locator('dd');
/** Presses the save button and returns the request and the answer. */
async function saved(page, submit, path) {
  const answered = page.waitForResponse((response) => response.url().includes(path) && response.request().method() === 'POST');
  await submit.click();
  const response = await answered;
  return { status: response.status(), url: response.url(), body: response.request().postDataJSON(), answer: await response.json().catch(() => null) };
}
const submitOf = (dialog) => dialog.locator('button[type=submit]');
async function openPage(page, path, title, t = fa, buildingTitle = prefix) {
  await open(page, path);
  await page.getByRole('heading', { name: title, exact: true }).waitFor();
  await filterGrid(page, t, t.visitorForms.fields.building, buildingTitle, 'VisitorForm/GridViewData');
}
const openStaff = (page, t = fa) => openPage(page, '/visitor-forms', t.visitorForms.title, t);
async function openAdd(page, name = vf.addButton) {
  await button(page, name).click();
  const dialog = form(page);
  await dialog.locator('#visitorFormPlace:not([disabled])').waitFor();
  return dialog;
}
async function openEdit(page, name) {
  await button(gridRow(page, name), vf.editTitle).click();
  const dialog = form(page);
  await dialog.locator('#visitorFormPlace[data-value]:not([data-value=""]):not([disabled])').waitFor();
  return dialog;
}
const GROUP = '#visitorFormParkPlaceGroup';
const carRows = (dialog) => dialog.locator('li:has(button[aria-label])').filter({ has: dialog.page().locator('button[type=button]') });
const carSection = (dialog, t = fa) => dialog.getByText(t.visitorForms.addCar, { exact: true });
/** Types a national plate in the parts of a new car. */
async function typePlate(dialog, key, [series, letter, serial, province]) {
  const id = `#visitorFormCar${key}Plate`;
  await dialog.locator(id).fill(series);
  await chooseOption(dialog, `${id}-1`, { value: letter });
  await dialog.locator(`${id}-2`).fill(serial);
  await dialog.locator(`${id}-3`).fill(province);
}

const parts = [];
const lateParts = [];
const only = process.argv[2]; // the name of one part, while the check is being written
const part = (name, run, options) => (!only || only === name) && parts.push(() => browserPart(results, name, run, options));
const latePart = (name, run, options) => (!only || only === name) && lateParts.push(() => browserPart(results, name, run, options));
const asResident = { user: USER, password: PASSWORD };
const asManager = { user: 'pw_edit_3005', password: PASSWORD };

part('staff form', async ({ page, shot }) => {
  await openStaff(page);
  let dialog = await openAdd(page);
  check('form: no car before a place is chosen', await carSection(dialog).count() === 0);
  await chooseOption(dialog, '#visitorFormPlace', { value: `unit:${unit201}` });
  check('form: no car for a place whose guests bring none', await carSection(dialog).count() === 0);
  await chooseOption(dialog, '#visitorFormPlace', { value: `unit:${unit101.id}` });
  await carSection(dialog).waitFor();
  check('form: a car is optional, and its group is asked only with a car', await dialog.getByText(vf.carsHint, { exact: true }).isVisible() && await dialog.locator(GROUP).count() === 0);
  await dialog.locator('#visitorFormLastName').fill('دو خودرو');
  await carSection(dialog).click();
  await dialog.locator(GROUP).waitFor();
  check('form: the group of the guests of the building is there', same(await selectedValue(dialog, GROUP), guests.id) && await selectedLabel(dialog, GROUP) === guests.title && await dialog.getByText(vf.parkPlaceGroupHint, { exact: true }).isVisible(), await selectedLabel(dialog, GROUP));
  const offered = await optionValues(dialog, GROUP);
  check('form: every group of the user can be chosen', [guests, vip, residents].every(({ id }) => offered.some((value) => same(value, id))), offered.join(' | '));
  await submitOf(dialog).click();
  check('form: a car needs its plate', await dialog.locator('#visitorFormCar1Plate').evaluate((input) => !input.validity.valid) && await dialog.isVisible());
  await typePlate(dialog, 1, ['۳۱', 'ب', '۳۴۵', '۴۱']);
  await carSection(dialog).click();
  await typePlate(dialog, 2, ['31', 'ب', '345', '41']);
  await shot('visitor-car-form');
  let sent = await saved(page, submitOf(dialog), 'VisitorForm/Save/0');
  check('form: one plate twice is refused with its text', sent.status === 500 && await dialog.getByText(vf.errors['plate-repeated'], { exact: true }).isVisible(), JSON.stringify(sent));
  await chooseOption(dialog, '#visitorFormCar2PlateType', { value: '2' });
  await dialog.locator('#visitorFormCar2Plate').fill('123');
  await dialog.locator('#visitorFormCar2Plate-1').fill('45678');
  sent = await saved(page, submitOf(dialog), 'VisitorForm/Save/0');
  await gone(dialog);
  check('form: both cars are saved and the group of the building is not sent as a choice', sent.status === 200 && sent.answer.isSaved && sent.body.parkPlaceGroupId === null
    && JSON.stringify(sent.body.cars) === JSON.stringify([{ plateString: '31 ب 345 41', plateType: 0 }, { plateString: '123 45678', plateType: 2 }]), JSON.stringify(sent));
  let stored = await api(`${FORM}/GetById/${sent.answer.id}`);
  check('form: the server gave it the group of the building', same(stored.parkPlaceGroupId, guests.id) && stored.cars.length === 2 && stored.status === 2, JSON.stringify(stored));
  const row = gridRow(page, 'دو خودرو');
  await row.waitFor();
  const text = plain(await row.innerText());
  check('grid: the plates and the group', text.includes('123 45678') && text.includes(guests.title), text);

  // The edit: saved cars are shown, one is taken off, one is added, and another group is chosen.
  dialog = await openEdit(page, 'ویرایشی');
  await dialog.locator(GROUP).waitFor();
  check('edit: the saved cars are shown and not typed again', await carRows(dialog).count() === 2 && await dialog.locator('#visitorFormCar1Plate').count() === 0 && plain(await carRows(dialog).first().innerText()).includes('21'), plain(await carRows(dialog).first().innerText()));
  await button(dialog, fill(vf.removeCar, { car: fill(vf.carNumber, { number: 1 }) })).click();
  await carSection(dialog).click();
  await typePlate(dialog, 3, ['41', 'ص', '111', '51']);
  await chooseOption(dialog, GROUP, { value: vip.id });
  await shot('visitor-car-edit');
  sent = await saved(page, submitOf(dialog), 'VisitorForm/Save/1');
  await gone(dialog);
  stored = await api(`${FORM}/GetById/${staff.edit}`);
  check('edit: one car off, one new, another group', sent.status === 200 && sent.answer.isSaved && same(stored.parkPlaceGroupId, vip.id) && stored.cars.map(({ plateString }) => plateString).sort().join('|') === ['22 ج 456 32', '41 ص 111 51'].sort().join('|'), JSON.stringify({ sent, stored }));

  await button(gridRow(page, 'ویرایشی'), vf.viewTitle).click();
  const view = page.getByRole('dialog', { name: vf.viewTitle });
  await fieldOf(view, vf.fields.cars).waitFor();
  const whole = plain(await view.innerText());
  check('details: the cars and the group with its parking', plain(await fieldOf(view, vf.fields.cars).innerText()).includes('41') && plain(await fieldOf(view, vf.fields.parkPlaceGroup).innerText()) === `${vip.title} · ${prefix} پارکینگ یک`, whole);
  const history = whole.slice(whole.indexOf(vf.history.title));
  check('history: the cars and the group, before and after', history.includes(vf.history.fields[73]) && history.includes(vf.history.fields[74]) && history.includes(guests.title) && history.includes(vip.title), history);
  await shot('visitor-car-view');
  await dismiss(page, view);

  // All cars off: the group goes with them.
  dialog = await openEdit(page, 'ویرایشی');
  for (const number of [1, 1]) await button(dialog, fill(vf.removeCar, { car: fill(vf.carNumber, { number }) })).click();
  check('edit: without a car there is no group to choose', await dialog.locator(GROUP).count() === 0);
  sent = await saved(page, submitOf(dialog), 'VisitorForm/Save/1');
  await gone(dialog);
  stored = await api(`${FORM}/GetById/${staff.edit}`);
  check('edit: all cars are taken off', sent.status === 200 && stored.cars.length === 0 && stored.carPlates === null && stored.parkPlaceGroupId === null, JSON.stringify(stored));
});

part('grid', async ({ page }) => {
  await openStaff(page);
  await filterGrid(page, fa, vf.fields.cars, '999', 'VisitorForm/GridViewData');
  await gridRow(page, 'صافی').waitFor();
  check('grid: a part of a plate finds the guest', await page.locator('tr.grid-view-row').count() === 1, await page.locator('tr.grid-view-row').count());
  const files = [];
  for (const kind of ['excel', 'csv']) {
    const waiting = page.waitForEvent('download');
    await button(page.locator('main'), fa.gridView.export[kind]).click();
    files.push(await (await waiting).path());
  }
  const csv = readFileSync(files[1], 'utf8');
  check('export: the plates and the group are in the file', csv.includes(vf.fields.cars) && csv.includes(vf.fields.parkPlaceGroup) && csv.includes('999') && csv.includes(vip.title), csv.slice(0, 400));
  await filterGrid(page, fa, vf.fields.cars, '', 'VisitorForm/GridViewData');
  const label = fill(fa.gridView.filterColumn, { column: vf.fields.parkPlaceGroup });
  await setFilterValues(page, label, [vip.id]);
  await gridRow(page, 'صافی').waitFor();
  await page.waitForTimeout(400);
  check('grid: the filter of the group', await gridRow(page, 'نمایشی').count() === 0);
  await clearFilter(page, label);
  await gridRow(page, 'نمایشی').waitFor();
  check('grid: without the filter the others come back', true);
});

part('approval', async ({ page, shot, apiLog }) => {
  await openPage(page, '/visitor-form-approvals', approvals.title);
  const row = gridRow(page, 'عوض‌شدنی');
  await row.waitFor();
  check('waiting: a request with a car waits although the building wants no approval otherwise', plain(await row.innerText()).includes(guests.title), plain(await row.innerText()));
  await button(row, approvals.approve).click();
  const ask = page.getByRole('dialog', { name: approvals.approve });
  const ID = '#visitorFormApproveParkPlaceGroup';
  await ask.locator(`${ID}:not([disabled])`).waitFor();
  const text = plain(await ask.innerText());
  check('approve: the manager sees the cars and the group of the building first', text.includes(plain(fill(approvals.approveConfirm, { name: 'عوض‌شدنی' }))) && text.includes('345') && text.includes('456') && same(await selectedValue(ask, ID), guests.id), text);
  await shot('visitor-car-approve');
  await chooseOption(ask, ID, { value: vip.id });
  let sent = await saved(page, submitOf(ask), 'VisitorForm/Approve');
  await gone(ask);
  await page.getByText(fill(approvals.approved, { name: 'عوض‌شدنی' }), { exact: true }).waitFor();
  await row.waitFor({ state: 'detached' });
  let stored = await api(`${FORM}/GetById/${asked.changed}`);
  check('approve: with the group that the manager chose', sent.status === 200 && stored.status === 2 && same(stored.parkPlaceGroupId, vip.id), JSON.stringify({ sent, stored }));
  await button(gridRow(page, 'همان گروه'), approvals.approve).click();
  await ask.locator(`${ID}:not([disabled])`).waitFor();
  check('approve: the group that the resident chose comes first', same(await selectedValue(ask, ID), residents.id));
  sent = await saved(page, submitOf(ask), 'VisitorForm/Approve');
  await gone(ask);
  stored = await api(`${FORM}/GetById/${asked.kept}`);
  check('approve: nothing changed, so the group of the resident stays', sent.status === 200 && !sent.url.includes('parkPlaceGroupId') && stored.status === 2 && same(stored.parkPlaceGroupId, residents.id), JSON.stringify({ sent, stored }));
  await button(gridRow(page, 'نمایشی'), approvals.approve).click();
  await ask.locator(ID).waitFor();
  await dismiss(page, ask);
  check('approve: closing the dialog approves nothing', (await api(`${FORM}/GetById/${asked.shown}`)).status === 1);
  const refused = apiLog.filter(({ status, url }) => status === 403 && !url.includes('/hub/'));
  check('the page asks for nothing that its menu does not allow', refused.length === 0, refused.map(({ url }) => url).join(' | '));
}, asManager);

part('resident', async ({ page, shot, apiLog }) => {
  await open(page, '/my-visitor-forms');
  await page.getByRole('heading', { name: fa.myVisitorForms.title, exact: true }).waitFor();
  await gridRow(page, 'نمایشی').waitFor();
  const dialog = await openAdd(page, fa.myVisitorForms.addButton);
  await chooseOption(dialog, '#visitorFormPlace', { value: `unit:${unit101.id}` });
  await dialog.locator('#visitorFormLastName').fill('به جای خودم');
  await carSection(dialog).click();
  await waitForOptions(dialog, GROUP, 2);
  const offered = await optionValues(dialog, GROUP);
  check('resident: only the group of the building and the groups of their own cars', offered.length === 2 && [guests, residents].every(({ id }) => offered.some((value) => same(value, id))), offered.join(' | '));
  check('resident: the hint says that their own car has to be out', await dialog.getByText(vf.parkPlaceGroupResidentHint, { exact: true }).isVisible());
  await typePlate(dialog, 1, ['51', 'و', '222', '61']);
  await chooseOption(dialog, GROUP, { value: residents.id });
  await shot('visitor-car-resident');
  const sent = await saved(page, submitOf(dialog), 'VisitorForm/MyAdd');
  await gone(dialog);
  const row = gridRow(page, 'به جای خودم');
  await row.waitFor();
  check('resident: the request waits with the car and their own group', sent.status === 200 && sent.answer.status === 1 && same(sent.body.parkPlaceGroupId, residents.id) && plain(await row.innerText()).includes('222'), JSON.stringify(sent));
  await button(row, vf.viewTitle).click();
  const view = page.getByRole('dialog', { name: vf.viewTitle });
  await fieldOf(view, vf.fields.cars).waitFor();
  check('resident: the details show the car and the group', plain(await fieldOf(view, vf.fields.parkPlaceGroup).innerText()).includes(residents.title), plain(await view.innerText()));
  await dismiss(page, view);
  const refused = apiLog.filter(({ status, url }) => status >= 400 && !url.includes('/hub/'));
  check('the page asks for nothing that a resident may not read', refused.length === 0, refused.map(({ status, url }) => `${status} ${url}`).join(' | '));
}, asResident);

part('without the parking module', async ({ page }) => {
  await page.route('**/GeneralInfo/GetApplicationInfo*', async (route) => {
    const response = await route.fetch();
    const info = await response.json();
    await route.fulfill({ response, json: { ...info, modules: info.modules & ~MODULE_PARKING } });
  });
  await openStaff(page);
  check('without the module: no columns about cars', await page.getByRole('columnheader', { name: vf.fields.cars }).count() === 0 && await page.getByRole('columnheader', { name: vf.fields.parkPlaceGroup }).count() === 0);
  const dialog = await openAdd(page);
  await chooseOption(dialog, '#visitorFormPlace', { value: `unit:${unit101.id}` });
  check('without the module: no car in the form', await carSection(dialog).count() === 0);
  await dialog.locator('#visitorFormLastName').fill('بی پارکینگ');
  const sent = await saved(page, submitOf(dialog), 'VisitorForm/Save/0');
  check('without the module: the cars are not sent', sent.status === 200 && !('cars' in sent.body) && !('parkPlaceGroupId' in sent.body), JSON.stringify(sent.body));
});

for (const [name, language, options] of [['en dark', 'en', { colorScheme: 'dark' }], ['ar', 'ar', {}], ['390 px', 'fa', { width: 390 }]]) {
  part(name, async ({ page, shot }) => {
    const t = locales[language];
    const isFine = async () => !/(visitorForms|visitorFormApprovals|parkPlaceGroups|cars|buildings)\.[a-z]/u.test(await page.locator('body').innerText()) && fitsSideways(page.locator('html'));
    await openStaff(page, t);
    check(`${name}: the grid is translated and fits`, await isFine());
    const dialog = await openAdd(page, t.visitorForms.addButton);
    await chooseOption(dialog, '#visitorFormPlace', { value: `unit:${unit101.id}` });
    await carSection(dialog, t).click();
    await dialog.locator(`${GROUP}:not([disabled])`).waitFor();
    await dialog.locator(GROUP).scrollIntoViewIfNeeded();
    check(`${name}: the cars in the form are translated and fit`, await isFine() && await fitsSideways(dialog));
    await shot(`visitor-car-form-${name.replace(' ', '-')}`);
    await page.keyboard.press('Escape');
  }, { language, ...options });
  part(`approval ${name}`, async ({ page, shot }) => {
    const t = locales[language];
    await openPage(page, '/visitor-form-approvals', t.visitorFormApprovals.title, t);
    await button(gridRow(page, 'نمایشی'), t.visitorFormApprovals.approve).click();
    const ask = page.getByRole('dialog', { name: t.visitorFormApprovals.approve });
    await ask.locator('#visitorFormApproveParkPlaceGroup:not([disabled])').waitFor();
    check(`approval ${name}: translated and fits`, !/(visitorForms|visitorFormApprovals|parkPlaceGroups)\.[a-z]/u.test(await page.locator('body').innerText()) && await fitsSideways(page.locator('html')) && await fitsSideways(ask));
    await shot(`visitor-car-approve-${name.replace(' ', '-')}`);
  }, { language, ...options, ...asManager });
}

// The settings decide what the other parts see, so they run alone, one after the other.
latePart('building form', async ({ page, shot }) => {
  const t = fa.buildings;
  await saveBuilding({ visitorCarMode: 1, isVisitorCarApprovalRequired: false, visitorParkPlaceGroupId: null });
  const MODE = '#buildingVisitorCarMode';
  const ID = '#buildingVisitorParkPlaceGroup';
  const openForm = async () => {
    await open(page, '/buildings');
    await button(page, t.addButton).waitFor();
    await page.locator('li', { hasText: building.title }).first().getByRole('button', { name: t.editTitle }).first().click();
    const dialog = page.getByRole('dialog').last();
    await dialog.locator('#buildingTitle').waitFor();
    return dialog;
  };
  const approval = (dialog, name) => dialog.getByRole('checkbox', { name: t.fields[name], exact: true });
  let dialog = await openForm();
  check('building: cars are not allowed at first, and nothing more is asked', await selectedValue(dialog, MODE) === '1' && await dialog.locator(ID).count() === 0 && await approval(dialog, 'isVisitorCarApprovalRequired').count() === 0);
  await chooseOption(dialog, MODE, { value: '3' });
  check('building: «only marked places» says where they are marked', await dialog.getByText(t.visitorCarMarkedHint, { exact: true }).isVisible());
  await dialog.locator(`${ID}:not([disabled])`).waitFor();
  check('building: without a group the hint says that nothing is counted', await dialog.getByText(t.visitorParkPlaceGroupNoneHint, { exact: true }).isVisible());
  await approval(dialog, 'isVisitorCarApprovalRequired').check();
  await chooseOption(dialog, ID, { value: guests.id });
  await shot('visitor-car-building');
  await approval(dialog, 'isVisitorApprovalRequired').check();
  check('building: when every request waits, the approval of the cars is not asked', await approval(dialog, 'isVisitorCarApprovalRequired').count() === 0);
  await approval(dialog, 'isVisitorApprovalRequired').uncheck();
  const sent = await saved(page, button(dialog, t.save), 'Building/Update');
  await gone(dialog);
  const stored = await api(`/api/core/Building/GetById/${world.buildingId}`);
  check('building: saved', sent.status === 200 && stored.visitorCarMode === 3 && stored.isVisitorCarApprovalRequired === true && stored.isVisitorApprovalRequired === false && same(stored.visitorParkPlaceGroupId, guests.id), JSON.stringify(stored));
  dialog = await openForm();
  await dialog.locator(`${ID}:not([disabled])`).waitFor();
  check('building: it opens with the saved values', await selectedValue(dialog, MODE) === '3' && same(await selectedValue(dialog, ID), guests.id) && await approval(dialog, 'isVisitorCarApprovalRequired').isChecked());
});

latePart('marked places', async ({ page, shot }) => {
  await saveBuilding({ visitorCarMode: 3 });
  const accepts = async (place) => (await api(`${FORM}/GetPlaces`)).find(({ buildingUnitId, buildingSpaceId }) => same(buildingUnitId ?? buildingSpaceId, place)).acceptsVisitorCars;
  check('marked places: none before the tick', !(await accepts(unit101.id)) && !(await accepts(hall.id)));
  for (const [module, path, name, kind, id] of [['buildingUnits', '/building-units', '101', 'BuildingUnit', unit101.id], ['buildingSpaces', '/building-spaces', `${prefix} سالن`, 'BuildingSpace', hall.id]]) {
    const t = fa[module];
    await open(page, path);
    await filterGrid(page, fa, t.fields.building, world.buildingTitle, `${kind}/GridView`);
    await button(gridRow(page, name), t.editTitle).click();
    const dialog = page.getByRole('dialog').last();
    await formReady(dialog);
    await openTab(dialog, t.formSections.visitors);
    const tick = dialog.getByRole('checkbox', { name: t.fields.isVisitorCarAllowed, exact: true });
    check(`${kind}: the tick is off and explained`, !(await tick.isChecked()) && await dialog.getByText(t.visitorCarHint, { exact: true }).isVisible());
    await tick.check();
    await shot(`visitor-car-${kind}`);
    const sent = await saved(page, button(dialog, t.save), `${kind}/Update`);
    await gone(dialog);
    check(`${kind}: its guests may bring a car`, sent.status === 200 && sent.body.isVisitorCarAllowed === true && await accepts(id), JSON.stringify(sent.status));
  }
  check('marked places: a unit without the tick still brings none', !(await accepts(unit102.id)));

  // A form whose place does not accept cars any more.
  await openStaff(page);
  const dialog = await openEdit(page, 'صافی');
  await dialog.getByText(vf.carsNotAccepted, { exact: true }).waitFor();
  check('a place that accepts no car any more: the cars are only taken off', await carRows(dialog).count() === 1 && await carSection(dialog).count() === 0);
  await dialog.locator('#visitorFormDescription').fill('با همان خودرو');
  let sent = await saved(page, submitOf(dialog), 'VisitorForm/Save/1');
  await gone(dialog);
  const stored = await api(`${FORM}/GetById/${staff.filter}`);
  check('a place that accepts no car any more: the form is saved with its car', sent.status === 200 && sent.answer.isSaved && stored.cars.length === 1 && same(stored.parkPlaceGroupId, vip.id), JSON.stringify(stored));

  // The guest group of a building is in use.
  await open(page, '/park-place-groups');
  await page.getByRole('heading', { name: fa.parkPlaceGroups.title, exact: true }).waitFor();
  await filterGrid(page, fa, fa.parkPlaceGroups.fields.title, guests.title, 'ParkPlaceGroup/GridView');
  await gridRow(page, guests.title).getByRole('button').last().click();
  await button(page.getByRole('dialog').last(), fa.common.delete).click();
  await page.getByText(fa.parkPlaceGroups.errors['in-use'], { exact: true }).waitFor();
  check('the group of the guests of a building is not deleted', true);
});

/** Three browsers at a time. */
const runAll = (list) => Promise.all(Array.from({ length: 3 }, async () => {
  while (list.length) await list.shift()();
}));
try {
  await runAll(parts);
  for (const run of lateParts) await run();
} finally {
  await api(`${SETTINGS}/Save`, before);
  deleteForms();
  await world.cleanup();
}
finish();
