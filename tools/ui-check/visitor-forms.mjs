// Live check of «برگه‌های مراجعین» (/visitor-forms, stage 2 of the visitor module): adding a guest to a unit and to a space, with and without a name,
// the end that the system sets, the fields and refusals of the form, a recurring guest (also over midnight), editing, the view with its history,
// cancelling, the card and the QR code of a guest (stage 4: choosing one, a number that is taken, giving the card back), the face of a guest (stage 5: a photo
// taken with a fake camera, taking it again, the errors of the camera and that it is always turned off again), the grid with its filters, Excel and CSV, the settings that change the form, the query «خطاها و هشدارها» (its section in the settings
// page, a broken query, errors and warnings of a save), an installation without the visitor module, en dark / ar / 390 px and the permissions.
// Test data: access-world.mjs (made and deleted through the API). A guest form is never deleted in the application, only cancelled, so the forms of the
// test building are deleted with `sqlcmd`, before the building. The settings and the query are put back as they were.
// Needs GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD (a system admin), GUARDIAN_API_URL and GUARDIAN_UI_URL; GUARDIAN_UI_DB names the database (default
// Guardian) and GUARDIAN_UI_SQL_SERVER its server when it is not «.» (Windows sign-in). With GUARDIAN_UI_TEST_PASSWORD and the users of
// `setup-permission-users.mjs 3004 3100` the permission part runs too. The parts run at the same time, each in a browser of its own; the ones
// that change the settings run after them.
// node tools/ui-check/visitor-forms.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { BASE_URL, browserPart } from './session.mjs';
import { createResults, createWorld, fill, filterGrid, fitsSideways, gridRow, locales } from './access-world.mjs';
import { clearFilter, filterOptions, setFilterValues } from './multiselect-filter-helpers.mjs';
import { chooseOption, optionValues, selectedValue } from './searchable-select.mjs';

const dates = await import(new URL('../../src/utils/dateTime.ts', import.meta.url));
const TAG = 'GuestForm';
const SERVER = process.env.GUARDIAN_UI_SQL_SERVER;
const sql = (query) => execFileSync('sqlcmd', ['-S', SERVER ?? '.', ...(SERVER ? ['-E'] : ['-U', 'sa', '-P', 'master']), '-d', process.env.GUARDIAN_UI_DB ?? 'Guardian', '-C', '-b', '-I', '-h', '-1', '-W',
  '-f', '65001', '-Q', `SET NOCOUNT ON; ${query}`], { encoding: 'utf8' }).trim();
const deleteForms = () => sql(`DECLARE @f TABLE (Id uniqueidentifier);
INSERT @f SELECT vf.Id FROM core.VisitorForm vf LEFT JOIN core.BuildingUnit bu ON bu.Id = vf.BuildingUnitId LEFT JOIN core.BuildingFloor bf ON bf.Id = bu.BuildingFloorId
LEFT JOIN core.BuildingSpace bs ON bs.Id = vf.BuildingSpaceId JOIN core.Building b ON b.Id = COALESCE(bf.BuildingId, bs.BuildingId) WHERE b.Title LIKE N'PW ${TAG} %';
DELETE core.DetailedLogChangeData WHERE EntityId IN (SELECT Id FROM @f); DELETE core.VisitorForm WHERE Id IN (SELECT Id FROM @f);`);

deleteForms(); // of a run that was stopped
const results = createResults();
const { check, finish } = results;
const world = await createWorld(TAG);
const { api, prefix } = world;
const FORM = '/api/core/VisitorForm';
const SETTINGS = '/api/core/VisitorSetting';
const before = await api(`${SETTINGS}/Get`);
const queryBefore = await api(`${SETTINGS}/GetValidationQuery`).then((answer) => (typeof answer === 'string' ? answer : answer?.query ?? ''), () => '');
const DEFAULTS = { identificationTypes: [1], isEndDateTimeRequired: false, defaultDurationInHours: 24, maxDurationInDays: 7, recurringMaxDurationInDays: 90 };
const saveSettings = (changes = {}) => api(`${SETTINGS}/Save`, { ...DEFAULTS, ...changes });
const saveQuery = (query) => api(`${SETTINGS}/SaveValidationQuery`, { query });
await saveSettings();
await saveQuery('');

// Two places with a guest level in the first building and a unit in the second one; unit 102 and the gym accept no guests.
const level = await world.addLevel('میهمان', [world.lobby]);
const unit101 = await world.unitOf(101);
const hall = await world.spaceOf('C1');
const giveLevel = async (kind, id, extra = {}) => {
  const saved = await api(`/api/core/${kind}/GetById/${id}`);
  await api(`/api/core/${kind}/Update`, { ...saved, ...(kind === 'BuildingUnit' ? { title: Number(saved.title) } : {}), visitorAccessLevelId: level.id, ...extra });
};
await giveLevel('BuildingUnit', unit101.id);
await giveLevel('BuildingSpace', hall.id);
const second = await world.addBuilding('برج دو');
const secondFloor = await world.addFloor(1, 'طبقه دو', second.id);
await api('/api/core/BuildingUnit/Add', { buildingFloorId: secondFloor.id, title: 201, unitType: 1, buildingArea: 50, residancePersons: 1, isEmpty: false, visitorAccessLevelId: level.id });
const places = (await api(`${FORM}/GetPlaces`)).filter((place) => place.buildingTitle.startsWith(prefix));
const unit201 = places.find((place) => place.title === '201').buildingUnitId;

const rowsOf = async (filter) => (await api(`${FORM}/GridViewData?C=${encodeURIComponent(filter)}&S=&P=1&I=200`)).rows;
const ownRows = async () => [...await rowsOf(`αBuildingId=${world.buildingId}¤1`), ...await rowsOf(`αBuildingId=${second.id}¤1`)];
const open = (page, path = '/visitor-forms') => page.goto(`${BASE_URL}${path}`, { waitUntil: 'commit' });
const form = (page) => page.locator('[role=dialog]:has(#visitorFormPlace)');
const unitOption = `unit:${unit101.id}`;
const fa = locales.fa;
const vf = fa.visitorForms;
/** A local date-time `hours` from now in the shape of the fields, and its text in a language. */
const at = (hours) => dates.dateToLocalDateTime(new Date(Math.floor(Date.now() / 60_000) * 60_000 + hours * 3_600_000));
const shown = (value, language = 'fa') => dates.formatLocalDateTime(value, language);
const isoDay = (days) => at(days * 24).slice(0, 10);
/** What the page writes between isolate marks is read without them. */
const plain = (text) => text.replace(/[\u2066-\u2069\u200e\u200f]/gu, '').replace(/\s+/gu, ' ').trim();
const minute = (value) => Math.round(new Date(value).getTime() / 60_000);

async function openPage(page, t = fa) {
  await open(page);
  await page.getByRole('heading', { name: t.visitorForms.title, exact: true }).waitFor();
  await filterGrid(page, t, t.visitorForms.fields.building, prefix, 'VisitorForm/GridViewData');
}
async function openAdd(page, t = fa) {
  await page.getByRole('button', { name: t.visitorForms.addButton, exact: true }).click();
  const dialog = form(page);
  await dialog.locator('fieldset:disabled, [aria-busy=true]').first().waitFor({ state: 'detached' });
  await dialog.locator('#visitorFormPlace:not([disabled])').waitFor();
  return dialog;
}
async function openEdit(page, name) {
  await gridRow(page, name).getByRole('button', { name: vf.editTitle, exact: true }).click();
  const dialog = form(page);
  await dialog.locator('#visitorFormPlace[data-value]:not([data-value=""]):not([disabled])').waitFor();
  return dialog;
}
const saveButton = (dialog) => dialog.locator('button[type=submit]');
/** Presses save and returns the request and the answer. */
async function save(page, dialog) {
  const answered = page.waitForResponse((response) => response.url().includes(`${FORM}/Save/`) && response.request().method() === 'POST');
  await saveButton(dialog).click();
  const response = await answered;
  return { status: response.status(), url: response.url(), body: response.request().postDataJSON(), answer: await response.json().catch(() => null) };
}
const closed = (dialog) => dialog.waitFor({ state: 'detached' });
const dismiss = async (page, dialog) => { await page.keyboard.press('Escape'); await closed(dialog); };
/** The save button cannot be used: a click sends nothing. */
const cannotSave = async (dialog) => (await saveButton(dialog).getAttribute('class')).includes('cursor-not-allowed');
const typeTime = async (dialog, id, value, language = 'fa') => { await dialog.locator(`#${id}`).fill(shown(value, language)); await dialog.locator(`#${id}`).press('Tab'); };
const typeDay = async (dialog, id, iso, language = 'fa') => { await dialog.locator(`#${id}`).fill(dates.formatIsoDate(iso, language)); await dialog.locator(`#${id}`).press('Tab'); };
const fieldOf = (view, label) => view.locator('div:has(> dt)').filter({ has: view.page().locator('dt', { hasText: new RegExp(`^${label}$`) }) }).locator('dd');

const parts = [];
const lateParts = [];
const only = process.argv[2]; // the name of one part, while the check is being written
const part = (name, run, options) => (!only || only === name) && parts.push(() => browserPart(results, name, run, options));
const latePart = (name, run, options) => (!only || only === name) && lateParts.push(() => browserPart(results, name, run, options));

part('one visit', async ({ page, shot }) => {
  await open(page, '/dashboard');
  await page.locator('.menu-collapse, li', { hasText: fa.menu.visitorGroup }).first().click();
  await page.locator('.menu-item:visible', { hasText: fa.menu.visitorForms }).first().click();
  await page.waitForURL('**/visitor-forms');
  await page.getByRole('heading', { name: vf.title, exact: true }).waitFor();
  check('the page opens from the side menu', true);
  await openPage(page);

  // A guest with everything filled in.
  let dialog = await openAdd(page);
  const offered = await optionValues(dialog, '#visitorFormPlace');
  const noGuests = [`unit:${(await world.unitOf(102)).id}`, `space:${(await world.spaceOf('G1')).id}`];
  check('form: only the places with a guest level are offered', [unitOption, `unit:${unit201}`, `space:${hall.id}`].every((place) => offered.includes(place)) && !noGuests.some((place) => offered.includes(place)), offered.join(' | '));
  await saveButton(dialog).click();
  check('form: nothing is saved without a place', await dialog.isVisible() && await dialog.locator('#visitorFormPlace').evaluate((button) => {
    const required = button.parentElement.querySelector(':invalid') ?? button.closest('form').querySelector(':invalid');
    return Boolean(required);
  }));
  await chooseOption(dialog, '#visitorFormPlace', { value: unitOption });
  check('form: the building and the floor of the chosen place are shown', await dialog.getByText(`${world.buildingTitle} · ${world.floorTitle}`, { exact: true }).isVisible());
  await dialog.locator('#visitorFormFirstName').fill('علی');
  await dialog.locator('#visitorFormLastName').fill('کاظمی');
  await dialog.locator('#visitorFormMobileNumber').fill('۰۹۱۲۱۲۳۴۵۶۷');
  await dialog.locator('#visitorFormDescription').fill('برای تعمیر');
  const start = at(2);
  const end = at(5);
  const hintBefore = plain(await dialog.innerText());
  check('form: an empty start means now, and the automatic end is explained', await dialog.locator('#visitorFormStart').getAttribute('placeholder') === vf.startNow
    && hintBefore.includes(fill(vf.automaticEnd, { hours: 24 })), hintBefore);
  await typeTime(dialog, 'visitorFormStart', start);
  const automatic = plain(fill(vf.automaticEndAt, { hours: 24, end: shown(at(26)) }));
  check('form: with a start the automatic end is named', plain(await dialog.innerText()).includes(automatic), `${automatic} — ${plain(await dialog.innerText())}`);
  await shot('visitor-form-add');
  await typeTime(dialog, 'visitorFormEnd', end);
  check('form: with an end it says the longest length instead', plain(await dialog.innerText()).includes(fill(vf.maximumLength, { days: 7 })) && !plain(await dialog.innerText()).includes(automatic));
  let sent = await save(page, dialog);
  check('save: a unit, no space, and the typed times', sent.status === 200 && sent.url.includes('/Save/0') && sent.body.buildingUnitId === unit101.id && sent.body.buildingSpaceId === null
    && minute(sent.body.startDateTime) === minute(start) && minute(sent.body.endDateTime) === minute(end) && sent.body.recurringWeekDays === null, JSON.stringify(sent));
  await closed(dialog);
  const ali = gridRow(page, 'علی کاظمی');
  await ali.waitFor();
  const cells = plain(await ali.innerText());
  check('grid: the new row with its place, times and status', cells.includes('واحد 101') && cells.includes(shown(start)) && cells.includes(shown(end)) && cells.includes(vf.statuses[2]) && cells.includes('09121234567'), cells);

  // Without a name and without times.
  dialog = await openAdd(page);
  await chooseOption(dialog, '#visitorFormPlace', { value: `space:${hall.id}` });
  sent = await save(page, dialog);
  await closed(dialog);
  const nameless = `میهمان ${prefix} سالن`;
  await gridRow(page, nameless).waitFor();
  const [stored] = (await ownRows()).filter((row) => row.FullName === nameless);
  check('a nameless guest of a space gets its name, starts now and ends after 24 hours', sent.body.startDateTime === null && sent.body.endDateTime === null && stored
    && Math.abs(minute(stored.StartDateTime) - minute(new Date())) <= 2 && minute(stored.EndDateTime) - minute(stored.StartDateTime) === 1440, JSON.stringify(stored));

  // What the server refuses is said in the form, which stays open.
  dialog = await openAdd(page);
  await chooseOption(dialog, '#visitorFormPlace', { value: unitOption });
  await dialog.locator('#visitorFormLastName').fill('رد شدنی');
  for (const [name, from, to, code] of [['the end before the start', at(3), at(2), 'end-before-start'], ['a time that has passed', at(-5), at(-2), 'end-passed'], ['longer than the settings', at(1), at(24 * 7 + 2), 'too-long']]) {
    await typeTime(dialog, 'visitorFormStart', from);
    await typeTime(dialog, 'visitorFormEnd', to);
    sent = await save(page, dialog);
    check(`refused: ${name}`, sent.status === 500 && await dialog.getByText(vf.errors[code], { exact: true }).isVisible(), JSON.stringify(sent.answer));
  }
  await dialog.locator('#visitorFormStart').fill('۱۴۰۵/۱۳/۴۰');
  await dialog.locator('#visitorFormStart').press('Tab');
  let requests = 0;
  const count = (request) => { if (request.url().includes(`${FORM}/Save/`)) requests += 1; };
  page.on('request', count);
  await saveButton(dialog).click();
  await page.waitForTimeout(300);
  check('a start that is no date stops at its field', requests === 0 && await dialog.locator('#visitorFormStart').evaluate((input) => !input.checkValidity()));
  page.off('request', count);
  await page.route(`**${FORM}/Save/*`, (route) => route.abort());
  await typeTime(dialog, 'visitorFormStart', at(1));
  await typeTime(dialog, 'visitorFormEnd', at(2));
  await saveButton(dialog).click();
  await dialog.getByText(vf.errors['network-error'], { exact: true }).waitFor();
  check('without a connection the form keeps what was typed', await dialog.locator('#visitorFormLastName').inputValue() === 'رد شدنی');
  await page.unroute(`**${FORM}/Save/*`);
  await dismiss(page, dialog);
  check('a closed form saves nothing', (await ownRows()).every((row) => row.FullName !== 'رد شدنی'));

  // Editing, then the history of what was changed.
  dialog = await openEdit(page, 'علی کاظمی');
  check('edit: the form opens with the saved values', await selectedValue(dialog, '#visitorFormPlace') === unitOption && await dialog.locator('#visitorFormFirstName').inputValue() === 'علی'
    && await dialog.locator('#visitorFormLastName').inputValue() === 'کاظمی' && await dialog.locator('#visitorFormMobileNumber').inputValue() === '09121234567'
    && await dialog.locator('#visitorFormDescription').inputValue() === 'برای تعمیر' && await dialog.locator('#visitorFormStart').inputValue() === shown(start) && await dialog.locator('#visitorFormEnd').inputValue() === shown(end));
  await chooseOption(dialog, '#visitorFormPlace', { value: `space:${hall.id}` });
  await dialog.locator('#visitorFormLastName').fill('کاظمی نسب');
  await dialog.locator('#visitorFormDescription').fill('');
  await typeTime(dialog, 'visitorFormEnd', at(8));
  sent = await save(page, dialog);
  check('edit: the save sends the id and the new place', sent.status === 200 && sent.url.includes('/Save/1') && sent.body.id && sent.body.buildingUnitId === null && sent.body.buildingSpaceId === hall.id && sent.body.description === null, JSON.stringify(sent));
  await closed(dialog);
  const changed = gridRow(page, 'علی کاظمی نسب');
  await changed.waitFor();
  await changed.getByRole('button', { name: vf.viewTitle, exact: true }).click();
  const view = page.getByRole('dialog', { name: vf.viewTitle });
  await fieldOf(view, vf.fields.fullName).waitFor();
  check('view: everything of the form', plain(await fieldOf(view, vf.fields.place).innerText()) === `${world.buildingTitle} · ${world.floorTitle} · ${prefix} سالن` && plain(await fieldOf(view, vf.fields.endDateTime).innerText()) === plain(shown(at(8)))
    && (await view.innerText()).includes(vf.statuses[2]), plain(await view.innerText()));
  const history = (await view.locator('section li p:not(:last-child)').allInnerTexts()).map(plain);
  const line = (field, from, to) => plain(fill(vf.history.changed, { field: vf.history.fields[field], from, to }));
  check('view: the history has one line per changed field and the registration last', history.length === 5 && history.at(-1) === vf.history.registered
    && [line(60, 'واحد 101', `${prefix} سالن`), line(61, 'علی کاظمی', 'علی کاظمی نسب'), line(64, shown(end), shown(at(8))), line(66, 'برای تعمیر', '—')].every((text) => history.includes(text)), history.join(' | '));
  await shot('visitor-form-view');
  await page.keyboard.press('Escape');
  await view.waitFor({ state: 'detached' });

  // Cancelling.
  await changed.getByRole('button', { name: vf.cancelTitle, exact: true }).click();
  const ask = page.getByRole('dialog', { name: vf.cancelTitle });
  check('cancel: it asks with the name of the guest', plain(await ask.innerText()).includes(fill(vf.cancelConfirm, { name: 'علی کاظمی نسب' })));
  await ask.getByRole('button', { name: fa.common.cancel, exact: true }).click();
  await ask.waitFor({ state: 'detached' });
  check('cancel: «انصراف» changes nothing', plain(await changed.innerText()).includes(vf.statuses[2]));
  await changed.getByRole('button', { name: vf.cancelTitle, exact: true }).click();
  await ask.locator('#visitorFormReason').fill('نیامد');
  await shot('visitor-form-cancel');
  await ask.getByRole('button', { name: vf.cancelAction, exact: true }).click();
  await ask.waitFor({ state: 'detached' });
  await changed.getByText(vf.statuses[4], { exact: true }).waitFor();
  check('a cancelled form has no edit and no cancel button', await changed.getByRole('button', { name: vf.editTitle, exact: true }).count() === 0 && await changed.getByRole('button', { name: vf.cancelTitle, exact: true }).count() === 0
    && await changed.getByRole('button', { name: vf.viewTitle, exact: true }).count() === 1);
  await changed.getByRole('button', { name: vf.viewTitle, exact: true }).click();
  await view.getByText(fill(vf.history.cancelledWithReason, { reason: 'نیامد' })).waitFor();
  check('view: the reason of the cancellation', plain(await fieldOf(view, vf.fields.cancelReason).innerText()) === 'نیامد');
});

part('recurring', async ({ page, shot }) => {
  await openPage(page);
  let dialog = await openAdd(page);
  await chooseOption(dialog, '#visitorFormPlace', { value: unitOption });
  await dialog.locator('#visitorFormLastName').fill('نظافتچی');
  await dialog.getByRole('checkbox', { name: vf.fields.isRecurring }).check();
  check('recurring: days and hours instead of the two times', await dialog.locator('#visitorFormStart').count() === 0 && await dialog.locator('#visitorFormFromTime').isVisible()
    && await dialog.locator('#visitorFormFirstDay').inputValue() === dates.formatIsoDate(isoDay(0), 'fa'));
  const day = (name) => dialog.locator('fieldset label', { hasText: new RegExp(`^${name}$`) }).locator('input');
  const names = (await dialog.locator('fieldset fieldset label, fieldset label').filter({ has: page.locator('input[type=checkbox]') }).allInnerTexts()).map((text) => text.trim()).filter((text) => text !== vf.fields.isRecurring);
  check('recurring: the week starts on Saturday', names[0] === 'شنبه' && names.at(-1) === 'جمعه' && names.length === 7, names.join(' | '));
  await dialog.locator('#visitorFormFromTime').fill('08:00');
  await dialog.locator('#visitorFormToTime').fill('12:30');
  await typeDay(dialog, 'visitorFormLastDay', isoDay(30));
  let requests = 0;
  page.on('request', (request) => { if (request.url().includes(`${FORM}/Save/`)) requests += 1; });
  await saveButton(dialog).click();
  await page.waitForTimeout(300);
  check('recurring: without a day of the week nothing is sent', requests === 0 && await day('شنبه').evaluate((input) => input.validationMessage) === vf.weekDaysRequired);
  await day('شنبه').check();
  await day('دوشنبه').check();
  await shot('visitor-form-recurring');
  let sent = await save(page, dialog);
  check('recurring: the save sends days as one number and no date-time', sent.status === 200 && sent.body.isRecurring && sent.body.recurringWeekDays === 5 && sent.body.recurringStartTime === 800 && sent.body.recurringEndTime === 1230
    && sent.body.recurringStartDate === isoDay(0) && sent.body.recurringEndDate === isoDay(30) && sent.body.startDateTime === null && sent.body.endDateTime === null, JSON.stringify(sent));
  await closed(dialog);
  const row = gridRow(page, 'نظافتچی');
  const recurrence = (days, from, to) => plain(fill(vf.recurrence, { days: days.join(vf.listSeparator), from, to }));
  await row.waitFor();
  check('grid: when the guest comes', plain(await row.innerText()).includes(recurrence(['شنبه', 'دوشنبه'], '08:00', '12:30')), plain(await row.innerText()));
  dialog = await openEdit(page, 'نظافتچی');
  check('recurring: the form opens with the saved days and hours', await day('شنبه').isChecked() && await day('دوشنبه').isChecked() && !(await day('جمعه').isChecked()) && await dialog.locator('#visitorFormFromTime').inputValue() === '08:00'
    && await dialog.locator('#visitorFormToTime').inputValue() === '12:30' && await dialog.locator('#visitorFormFirstDay').inputValue() === dates.formatIsoDate(isoDay(0), 'fa') && await dialog.locator('#visitorFormLastDay').inputValue() === dates.formatIsoDate(isoDay(30), 'fa'));
  await day('شنبه').uncheck();
  await day('جمعه').check();
  await dialog.locator('#visitorFormFromTime').fill('20:00');
  await dialog.locator('#visitorFormToTime').fill('08:00');
  check('recurring: hours over midnight are explained', await dialog.getByText(vf.overnightHint, { exact: true }).isVisible());
  sent = await save(page, dialog);
  check('recurring: Friday is 64 in the number of the days', sent.status === 200 && sent.body.recurringWeekDays === 68 && sent.body.recurringStartTime === 2000 && sent.body.recurringEndTime === 800, JSON.stringify(sent));
  await closed(dialog);
  await row.getByText(recurrence(['دوشنبه', 'جمعه'], '20:00', '08:00')).waitFor();
  await row.getByRole('button', { name: vf.viewTitle, exact: true }).click();
  const view = page.getByRole('dialog', { name: vf.viewTitle });
  await fieldOf(view, vf.fields.recurrence).waitFor();
  const history = (await view.locator('section li p:not(:last-child)').allInnerTexts()).map(plain);
  check('recurring: the view shows the last day that was typed and the history the change', plain(await fieldOf(view, vf.fields.recurringEndDate).innerText()) === plain(dates.formatIsoDate(isoDay(30), 'fa'))
    && history.includes(plain(fill(vf.history.changed, { field: vf.history.fields[65], from: recurrence(['شنبه', 'دوشنبه'], '08:00', '12:30'), to: recurrence(['دوشنبه', 'جمعه'], '20:00', '08:00') }))), history.join(' | '));
  await page.keyboard.press('Escape');
  await view.waitFor({ state: 'detached' });

  // Refusals of a recurring form, and back to one visit.
  dialog = await openEdit(page, 'نظافتچی');
  await typeDay(dialog, 'visitorFormLastDay', isoDay(95));
  sent = await save(page, dialog);
  check('recurring: longer than the settings is refused', sent.status === 500 && await dialog.getByText(vf.errors['too-long'], { exact: true }).isVisible());
  await typeDay(dialog, 'visitorFormFirstDay', isoDay(1));
  await typeDay(dialog, 'visitorFormLastDay', isoDay(1));
  const other = (new Date(`${isoDay(1)}T12:00:00`).getDay() + 3) % 7; // two days after tomorrow, Saturday = 0
  for (const name of names) await day(name).setChecked(name === names[other]);
  sent = await save(page, dialog);
  check('recurring: no such day in the range is refused', sent.status === 500 && await dialog.getByText(vf.errors['recurrence-no-visit'], { exact: true }).isVisible(), JSON.stringify(sent.answer));
  await dialog.getByRole('checkbox', { name: vf.fields.isRecurring }).uncheck();
  sent = await save(page, dialog);
  check('a recurring form becomes one visit', sent.status === 200 && sent.body.isRecurring === false && sent.body.recurringWeekDays === null, JSON.stringify(sent));
  await closed(dialog);
});

part('grid', async ({ page, shot }) => {
  const save0 = (body) => api(`${FORM}/Save/0`, body);
  await save0({ buildingUnitId: unit201, lastName: 'فیلتر یک', startDateTime: at(0), endDateTime: at(2) });
  const two = await save0({ buildingUnitId: unit201, lastName: 'فیلتر دو', mobileNumber: '0935' });
  await save0({ buildingSpaceId: hall.id, lastName: 'فیلتر سه', isRecurring: true, recurringStartDate: isoDay(0), recurringEndDate: isoDay(20), recurringWeekDays: 127, recurringStartTime: 900, recurringEndTime: 1000 });
  await api(`${FORM}/Cancel`, { id: two.id });
  await openPage(page);
  const label = (field) => fill(fa.gridView.filterColumn, { column: vf.fields[field] });
  const rows = async () => (await page.locator('tr.grid-view-row').allInnerTexts()).map(plain);
  const names = async () => (await rows()).map((text) => ['فیلتر یک', 'فیلتر دو', 'فیلتر سه'].find((name) => text.includes(name)) ?? text.slice(0, 40)).sort();
  const filtered = async (action) => {
    await Promise.all([page.waitForResponse((response) => response.url().includes('VisitorForm/GridViewData')), action()]);
    await page.waitForTimeout(200);
  };
  await filterGrid(page, fa, vf.fields.fullName, 'فیلتر', 'VisitorForm/GridViewData');
  check('grid: a name is searched in the text', JSON.stringify(await names()) === JSON.stringify(['فیلتر دو', 'فیلتر سه', 'فیلتر یک']), JSON.stringify(await names()));
  const placeOptions = await filterOptions(page, label('place'));
  check('grid: the place is chosen from a list of units and spaces', [unit101.id, unit201, hall.id].every((id) => placeOptions.some(({ value }) => value.toLowerCase() === id.toLowerCase())), placeOptions.slice(0, 5).map(({ text }) => text).join(' | '));
  await filtered(() => setFilterValues(page, label('place'), [placeOptions.find(({ value }) => value.toLowerCase() === unit201.toLowerCase()).value]));
  check('grid: one unit', JSON.stringify(await names()) === JSON.stringify(['فیلتر دو', 'فیلتر یک']), JSON.stringify(await names()));
  await filtered(() => setFilterValues(page, label('place'), placeOptions.filter(({ value }) => [unit201, hall.id].some((id) => id.toLowerCase() === value.toLowerCase())).map(({ value }) => value)));
  check('grid: a unit and a space together', (await names()).length === 3, JSON.stringify(await names()));
  await filtered(() => clearFilter(page, label('place')));
  await filtered(() => setFilterValues(page, label('status'), [4]));
  check('grid: the cancelled forms', JSON.stringify(await names()) === JSON.stringify(['فیلتر دو']), JSON.stringify(await names()));
  await filtered(() => clearFilter(page, label('status')));
  const recurrence = page.locator(`[aria-label="${label('recurrence')}"]`).first();
  if (await recurrence.evaluate((element) => element.tagName) === 'SELECT') await filtered(() => recurrence.selectOption('true'));
  else await filtered(() => chooseOption(page, recurrence, { value: 'true' }));
  check('grid: the recurring forms', JSON.stringify(await names()) === JSON.stringify(['فیلتر سه']), JSON.stringify(await names()));
  check('grid: all seven days are «every day»', (await rows())[0].includes(plain(fill(vf.recurrence, { days: vf.everyDay, from: '09:00', to: '10:00' }))), (await rows())[0]);
  check('grid: the registrar is there', (await rows())[0].includes((await ownRows()).find((row) => row.FullName === 'فیلتر سه').InsertedByPersonFullName), (await rows())[0]);
  await shot('visitor-forms-grid');
  for (const kind of ['csv', 'excel']) {
    const waiting = page.waitForEvent('download', { timeout: 30000 });
    await page.locator('main').getByRole('button', { name: fa.gridView.export[kind], exact: true }).click();
    const file = await waiting;
    const content = readFileSync(await file.path());
    if (kind === 'csv') {
      const lines = content.toString('utf8').trim().split('\r\n');
      check('CSV: only the filtered rows, with the titles of the grid', lines.length === 2 && lines[0].includes(vf.fields.fullName) && lines[0].includes(vf.fields.insertedBy) && lines[1].includes('فیلتر سه') && lines[1].includes(`${prefix} سالن`)
        && lines[1].includes(vf.everyDay) && lines[1].includes(dates.formatIsoDate(isoDay(0), 'fa')), lines.join(' / '));
    } else check('Excel: the same row', content.toString('utf8').includes('فیلتر سه') && !content.toString('utf8').includes('فیلتر دو'), file.suggestedFilename());
  }
});

part('not read', async ({ page }) => {
  await openPage(page);
  await page.route(`**${FORM}/GetPlaces`, (route) => route.abort());
  await page.getByRole('button', { name: vf.addButton, exact: true }).click();
  const dialog = form(page);
  await dialog.locator('[role=alert], .alert').first().waitFor();
  check('places that cannot be read: a message and nothing to save', await cannotSave(dialog), plain(await dialog.innerText()));
  await page.unroute(`**${FORM}/GetPlaces`);
  await page.route(`**${FORM}/GetPlaces`, (route) => route.fulfill({ json: [] }));
  await dismiss(page, dialog);
  await page.getByRole('button', { name: vf.addButton, exact: true }).click();
  await dialog.getByText(vf.noPlace, { exact: true }).waitFor();
  check('no place accepts guests: the form says where to set it', await cannotSave(dialog));
});

part('without the visitor module', async ({ page }) => {
  await page.route('**/GeneralInfo/GetApplicationInfo', async (route) => {
    const response = await route.fetch();
    const info = await response.json();
    await route.fulfill({ response, json: { ...info, modules: info.modules & ~8 } });
  });
  await open(page, '/dashboard');
  await page.locator('.menu-item, .menu-collapse').first().waitFor();
  await page.waitForTimeout(500);
  check('without the module there is no menu', await page.getByText(fa.menu.visitorGroup, { exact: true }).count() === 0);
});

for (const [name, language, options] of [['en dark', 'en', { colorScheme: 'dark' }], ['ar', 'ar', {}], ['390 px', 'fa', { width: 390 }]]) {
  part(name, async ({ page, shot }) => {
    const t = locales[language];
    await open(page);
    await page.getByRole('button', { name: t.visitorForms.addButton, exact: true }).waitFor();
    await page.locator('tr.grid-view-row').first().waitFor();
    check(`${name}: the page is translated and fits`, !(await page.locator('main').innerText()).includes('visitorForms.') && await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
    await shot(`visitor-forms-${name.replace(' ', '-')}`);
    const dialog = await openAdd(page, t);
    await typeTime(dialog, 'visitorFormStart', at(1), language);
    await dialog.getByText(t.visitorForms.fields.startDateTime, { exact: true }).waitFor();
    check(`${name}: the automatic end in the calendar of the language`, plain(await dialog.innerText()).includes(plain(shown(at(25), language))), plain(await dialog.innerText()));
    await dialog.getByRole('checkbox', { name: t.visitorForms.fields.isRecurring }).check();
    await dialog.locator('#visitorFormFromTime').fill('21:00');
    await dialog.locator('#visitorFormToTime').fill('06:00');
    check(`${name}: the recurring form is translated and fits`, !(await dialog.innerText()).includes('visitorForms.') && await dialog.getByText(t.visitorForms.overnightHint, { exact: true }).isVisible()
      && await dialog.locator('form, .dialog-content').first().evaluate((element) => element.scrollWidth <= element.clientWidth + 1));
    await shot(`visitor-form-${name.replace(' ', '-')}`);
  }, { language, ...options });
}

if (process.env.GUARDIAN_UI_TEST_PASSWORD) {
  const password = process.env.GUARDIAN_UI_TEST_PASSWORD;
  part('view only', async ({ page }) => {
    await openPage(page);
    await page.locator('tr.grid-view-row').first().waitFor();
    const buttons = [vf.addButton, vf.editTitle, vf.cancelTitle, vf.returnCardTitle].map((name) => page.getByRole('button', { name, exact: true }));
    check('view only: there is no button that writes', (await Promise.all(buttons.map((button) => button.count()))).every((number) => number === 0));
    await page.getByRole('button', { name: vf.viewTitle, exact: true }).first().click();
    await page.getByRole('dialog', { name: vf.viewTitle }).getByText(vf.history.registered).waitFor();
    check('view only: the details and the history are open', true);
  }, { user: 'pw_view_3004', password });
  part('edit only this menu', async ({ page }) => {
    await openPage(page);
    const dialog = await openAdd(page);
    await chooseOption(dialog, '#visitorFormPlace', { value: unitOption });
    await dialog.locator('#visitorFormLastName').fill('از لابی');
    const sent = await save(page, dialog);
    await closed(dialog);
    await gridRow(page, 'از لابی').waitFor();
    check('edit: a user with only this menu registers a guest', sent.status === 200 && sent.answer?.isSaved === true, JSON.stringify(sent));
  }, { user: 'pw_edit_3004', password });
  part('another menu', async ({ page }) => {
    await open(page);
    await page.waitForTimeout(1500);
    check('without the menu: the page does not open', await page.getByRole('button', { name: vf.addButton, exact: true }).count() === 0);
  }, { user: 'pw_none', password });
  part('settings without being the system admin', async ({ page }) => {
    await open(page, '/visitor-settings');
    await page.locator('#maxDurationInDays').waitFor();
    await page.waitForTimeout(500);
    check('the query is not shown to a user who is not the system admin', await page.locator('#visitorValidationQuery').count() === 0 && await page.getByText(fa.visitorSettings.query.title, { exact: true }).count() === 0);
  }, { user: 'pw_edit_3100', password });
} else {
  console.log('SKIP  permission checks (GUARDIAN_UI_TEST_PASSWORD not set)');
}

// These change what every form does, so they run alone, one after the other.
latePart('settings and query', async ({ page, shot }) => {
  const q = fa.visitorSettings.query;
  await saveSettings({ isEndDateTimeRequired: true, defaultDurationInHours: 12 });
  await openPage(page);
  let dialog = await openAdd(page);
  await chooseOption(dialog, '#visitorFormPlace', { value: unitOption });
  await saveButton(dialog).click();
  check('settings: an end that the user must enter', await dialog.locator('#visitorFormEnd').evaluate((input) => input.validity.valueMissing) && !plain(await dialog.innerText()).includes(fill(vf.automaticEnd, { hours: 12 })));
  await dismiss(page, dialog);
  await saveSettings();

  // The query in the settings page.
  await open(page, '/visitor-settings');
  const box = page.locator('#visitorValidationQuery');
  await box.waitFor();
  check('query: the section is there for the system admin, empty', await box.inputValue() === '' && await page.getByText(q.title, { exact: true }).isVisible());
  await page.getByText(q.help, { exact: true }).click();
  const sample = await page.locator('details pre').innerText();
  check('query: the help names every parameter and has a sample', await page.locator('details dt').count() === Object.keys(q.parameters).length && sample.includes('AlarmType') && await fitsSideways(page.locator('main')));
  await shot('visitor-settings-query');
  const saveIt = async (text) => {
    await box.fill(text);
    const answered = page.waitForResponse((response) => response.url().includes('SaveValidationQuery') && response.request().method() === 'POST');
    await page.getByRole('button', { name: q.save, exact: true }).click();
    await answered;
  };
  await saveIt('SELECT 1 AS AlarmType, Nmae AS Message FROM core.VisitorForm');
  await page.getByText(q.notSaved).waitFor();
  check('query: a broken one is not saved and the answer of the database is shown', (await page.locator('main').innerText()).includes('Nmae') && !(await api(`${SETTINGS}/GetValidationQuery`).then((answer) => JSON.stringify(answer ?? ''))).includes('Nmae'));
  await shot('visitor-settings-query-broken');
  await saveIt(sample);
  await page.getByText(q.saved, { exact: true }).waitFor();
  check('query: the sample of the help works', await page.getByText(q.notSaved).count() === 0);
  await box.press('End');
  await box.type(' ');
  check('query: «saved» goes away with the next change', await page.getByText(q.saved, { exact: true }).count() === 0);
  await saveIt(`SELECT 1 AS AlarmType, N'این میهمان اجازه ورود ندارد' AS Message WHERE @LastName = N'ممنوع'
UNION ALL SELECT 2, N'شماره تلفن نوشته نشده است' WHERE @MobileNumber IS NULL
UNION ALL SELECT 2, N'این میهمان دو بار آمده است' WHERE @LastName = N'تکراری'`);
  await page.getByText(q.saved, { exact: true }).waitFor();

  // Errors and warnings of a save.
  await openPage(page);
  dialog = await openAdd(page);
  await chooseOption(dialog, '#visitorFormPlace', { value: unitOption });
  await dialog.locator('#visitorFormLastName').fill('ممنوع');
  let sent = await save(page, dialog);
  await dialog.getByText('این میهمان اجازه ورود ندارد').waitFor();
  check('query: an error stops the save, and the warnings are shown with it', sent.status === 200 && sent.answer.isSaved === false && await dialog.getByText('شماره تلفن نوشته نشده است').isVisible()
    && plain(await saveButton(dialog).innerText()) === vf.save, JSON.stringify(sent.answer));
  await shot('visitor-form-query-error');
  sent = await save(page, dialog);
  check('query: an error is not accepted with a second save', sent.answer.isSaved === false && await dialog.isVisible());
  await dialog.locator('#visitorFormLastName').fill('تکراری');
  sent = await save(page, dialog);
  await dialog.getByText('این میهمان دو بار آمده است').waitFor();
  check('query: with warnings only the button says what it does', sent.answer.isSaved === false && sent.answer.messages.length === 2 && plain(await saveButton(dialog).innerText()) === vf.saveWithWarnings, JSON.stringify(sent));
  await shot('visitor-form-query-warning');
  await dialog.locator('#visitorFormFirstName').fill('سارا');
  check('query: a change of the form takes the acceptance back', plain(await saveButton(dialog).innerText()) === vf.save);
  sent = await save(page, dialog);
  check('query: the changed form is asked about again', sent.answer.isSaved === false && await dialog.isVisible());
  sent = await save(page, dialog);
  await closed(dialog);
  check('query: a second save of the same form accepts the warnings', sent.status === 200 && sent.answer.isSaved === true, JSON.stringify(sent));
  await gridRow(page, 'سارا تکراری').waitFor();
  dialog = await openEdit(page, 'سارا تکراری');
  await dialog.locator('#visitorFormLastName').fill('ممنوع');
  sent = await save(page, dialog);
  check('query: it runs for an edit too', sent.answer.isSaved === false && await dialog.getByText('این میهمان اجازه ورود ندارد').isVisible());
  await dismiss(page, dialog);

  // A query that breaks later (here: for some values only) says so without its details.
  await saveQuery("SELECT 2 AS AlarmType, N'x' AS Message WHERE @LastName = N'تقسیم' AND 1 / (CASE WHEN @LastName = N'تقسیم' THEN 0 ELSE 1 END) = 1");
  dialog = await openAdd(page);
  await chooseOption(dialog, '#visitorFormPlace', { value: unitOption });
  await dialog.locator('#visitorFormLastName').fill('تقسیم');
  sent = await save(page, dialog);
  check('query: one that fails at a save says it in plain words', sent.status === 500 && await dialog.getByText(vf.errors['query-failed'], { exact: true }).isVisible(), JSON.stringify(sent.answer));
  await dismiss(page, dialog);
  await open(page, '/visitor-settings');
  await box.waitFor();
  await saveIt('');
  await page.getByText(q.turnedOff, { exact: true }).waitFor();
  check('query: an empty one turns the check off', true);
});

latePart('card and QR code', async ({ page, shot }) => {
  const types = fa.visitorSettings.identificationTypes;
  const NONE = 1;
  const CARD = 2;
  const QR = 3;
  await saveSettings({ identificationTypes: [NONE, CARD, QR, 4] });
  await openPage(page);
  const radio = (dialog, type) => dialog.getByRole('radio', { name: types[type], exact: true });
  const cardField = (dialog) => dialog.locator('#visitorFormCardValue');
  const message = (number) => page.locator('main').getByText(plain(fill(vf.cardReturned, { number })), { exact: true }).or(page.locator('main').getByText(fill(vf.cardReturned, { number: `\u2066${number}\u2069` }), { exact: true }));
  const start = async (name) => {
    const dialog = await openAdd(page);
    await chooseOption(dialog, '#visitorFormPlace', { value: unitOption });
    await dialog.locator('#visitorFormLastName').fill(name);
    return dialog;
  };
  let requests = 0;
  page.on('request', (request) => { if (request.url().includes(`${FORM}/Save/`)) requests += 1; });

  // Choosing a card.
  let dialog = await start('کارتی یک');
  check('form: the methods of the settings are asked and none is chosen', await dialog.getByRole('radio').count() === 4
    && (await Promise.all([NONE, CARD, QR].map((type) => radio(dialog, type).isChecked()))).every((isChecked) => !isChecked) && await cardField(dialog).count() === 0);
  await saveButton(dialog).click();
  check('form: nothing is saved without a method', requests === 0 && await radio(dialog, NONE).evaluate((input) => input.validity.valueMissing));
  await radio(dialog, CARD).check();
  await saveButton(dialog).click();
  check('form: a card needs its number', requests === 0 && await cardField(dialog).evaluate((input) => input.validity.valueMissing) && await dialog.getByText(vf.cardNumberHint, { exact: true }).isVisible());
  await cardField(dialog).fill('771001');
  await cardField(dialog).press('Enter');
  await page.waitForTimeout(200);
  check('form: the Enter of a card reader saves nothing', requests === 0 && await dialog.isVisible());
  await radio(dialog, QR).check();
  check('form: another method starts with an empty number, which a QR code may leave empty', await cardField(dialog).inputValue() === '' && !await cardField(dialog).evaluate((input) => input.required)
    && await dialog.getByText(vf.fields.qrCodeText, { exact: true }).isVisible() && await dialog.getByText(vf.qrCodeTextHint, { exact: true }).isVisible());
  await radio(dialog, CARD).check();
  await cardField(dialog).fill('۷۷۱۰۰۱');
  await shot('visitor-form-card');
  let sent = await save(page, dialog);
  check('save: the card and its number', sent.status === 200 && sent.answer.isSaved && sent.body.identificationType === CARD && sent.body.identificationCardValue === '۷۷۱۰۰۱', JSON.stringify(sent));
  await closed(dialog);
  const first = gridRow(page, 'کارتی یک');
  await first.waitFor();
  const cells = plain(await first.innerText());
  check('grid: the method, the number and that the card is out', cells.includes(types[CARD]) && cells.includes('771001') && cells.includes(vf.cardStates.notReturned), cells);
  check('a card has no QR code', await first.getByRole('button', { name: vf.qrTitle, exact: true }).count() === 0 && await page.getByRole('dialog', { name: vf.qrTitle }).count() === 0);

  // The same card for somebody else.
  dialog = await start('کارتی دو');
  await radio(dialog, CARD).check();
  await cardField(dialog).fill('771001');
  sent = await save(page, dialog);
  check('refused: a card that another guest still has', sent.status === 500 && await dialog.getByText(vf.errors['card-number-used'], { exact: true }).isVisible(), JSON.stringify(sent.answer));
  await dismiss(page, dialog);

  // The method of a saved form stays.
  dialog = await openEdit(page, 'کارتی یک');
  const fixed = plain(fill(vf.identificationWithNumber, { method: types[CARD], number: '771001' }));
  check('edit: the card is shown and not asked again', await dialog.getByRole('radio').count() === 0 && await cardField(dialog).count() === 0 && plain(await dialog.innerText()).includes(fixed)
    && await dialog.getByText(vf.identificationFixed, { exact: true }).isVisible(), plain(await dialog.innerText()));
  await dialog.locator('#visitorFormDescription').fill('کنار آسانسور');
  sent = await save(page, dialog);
  check('edit: the rest is saved and the card stays', sent.answer.isSaved && sent.body.identificationType === null && (await api(`${FORM}/GetById/${sent.body.id}`)).identificationCardValue === '771001', JSON.stringify(sent));
  await closed(dialog);

  // Cancelling takes the access; the card is still out.
  await first.getByRole('button', { name: vf.cancelTitle, exact: true }).click();
  let ask = page.getByRole('dialog', { name: vf.cancelTitle });
  check('cancel: it says that the card is still out', await ask.getByText(vf.cancelCardOut, { exact: true }).isVisible());
  await shot('visitor-form-cancel-card');
  await ask.getByRole('button', { name: vf.cancelAction, exact: true }).click();
  await closed(ask);
  await first.getByText(vf.statuses[4], { exact: true }).waitFor();
  check('a cancelled form keeps the button of the card', await first.getByRole('button', { name: vf.returnCardTitle, exact: true }).count() === 1 && plain(await first.innerText()).includes(vf.cardStates.notReturned));
  ask = page.locator('[role=dialog]', { has: page.locator('h4', { hasText: vf.returnCardTitle }) });
  await first.getByRole('button', { name: vf.returnCardTitle, exact: true }).click();
  check('return: of a closed form it only frees the card', plain(await ask.innerText()).includes(plain(fill(vf.returnCardConfirmClosed, { number: '771001', name: 'کارتی یک' }))), plain(await ask.innerText()));
  await ask.getByRole('button', { name: vf.returnCardTitle, exact: true }).click();
  await closed(ask);
  await message('771001').waitFor();
  await first.getByText(vf.cardStates.returned, { exact: true }).waitFor();
  check('return: the button is gone', await first.getByRole('button', { name: vf.returnCardTitle, exact: true }).count() === 0);
  await first.getByRole('button', { name: vf.viewTitle, exact: true }).click();
  const view = page.getByRole('dialog', { name: vf.viewTitle });
  await fieldOf(view, vf.fields.cardState).waitFor();
  const state = plain(await fieldOf(view, vf.fields.cardState).innerText());
  check('view: the card with its number, when it came back and to whom', plain(await fieldOf(view, vf.fields.identificationType).innerText()) === fixed && state.startsWith(plain(vf.cardReturnedAt.split('{{at}}')[0])) && state.includes(' · '), state);
  await view.locator('section li').first().waitFor();
  check('view: the history says that the card came back', (await view.locator('section li').allInnerTexts()).map(plain).some((text) => text.includes(plain(fill(vf.history.cardReturned, { number: '771001' })))));
  await shot('visitor-form-view-card');
  await dismiss(page, view);

  // The free card goes to the next guest, and its return ends an open form.
  dialog = await start('کارتی دو');
  await radio(dialog, CARD).check();
  await cardField(dialog).fill('771001');
  await save(page, dialog);
  await closed(dialog);
  const secondRow = gridRow(page, 'کارتی دو');
  await secondRow.getByRole('button', { name: vf.returnCardTitle, exact: true }).click();
  check('return: of an open form it says that the access ends', plain(await ask.innerText()).includes(plain(fill(vf.returnCardConfirm, { number: '771001', name: 'کارتی دو' }))), plain(await ask.innerText()));
  await shot('visitor-form-return-card');
  await page.route(`**${FORM}/ReturnCard/*`, (route) => route.abort());
  await ask.getByRole('button', { name: vf.returnCardTitle, exact: true }).click();
  await ask.getByText(vf.errors['network-error'], { exact: true }).waitFor();
  check('return: an error stays in the question', await secondRow.getByText(vf.cardStates.notReturned, { exact: true }).isVisible());
  await page.unroute(`**${FORM}/ReturnCard/*`);
  await ask.getByRole('button', { name: vf.returnCardTitle, exact: true }).click();
  await closed(ask);
  await secondRow.getByText(vf.statuses[6], { exact: true }).waitFor();
  check('return: the form is finished, without edit and cancel', await secondRow.getByRole('button', { name: vf.editTitle, exact: true }).count() === 0 && await secondRow.getByRole('button', { name: vf.cancelTitle, exact: true }).count() === 0);

  // A QR code is shown at once, with and without a text of its own.
  const qr = page.getByRole('dialog', { name: vf.qrTitle });
  const qrSize = async () => { await qr.locator('img').waitFor(); return qr.locator('img').evaluate((image) => image.decode().then(() => image.naturalWidth)); };
  dialog = await start('کددار');
  await radio(dialog, QR).check();
  sent = await save(page, dialog);
  check('save: a QR code without a text', sent.answer.isSaved && sent.body.identificationType === QR && sent.body.identificationCardValue === null, JSON.stringify(sent));
  check('the QR code opens after the save', await qrSize() > 200 && plain(await qr.innerText()).includes('کددار'));
  await shot('visitor-form-staff-qr');
  await dismiss(page, qr);
  const coded = gridRow(page, 'کددار');
  await coded.getByRole('button', { name: vf.qrTitle, exact: true }).click();
  check('the QR code opens from the row too, and there is no card to take back', await qrSize() > 200 && await coded.getByRole('button', { name: vf.returnCardTitle, exact: true }).count() === 0);
  await dismiss(page, qr);
  dialog = await openEdit(page, 'کددار');
  await dialog.locator('#visitorFormMobileNumber').fill('0912');
  await save(page, dialog);
  await closed(dialog);
  await page.waitForTimeout(500);
  check('a later edit does not open the QR code again', await qr.count() === 0);

  // A guest without a method gets one later.
  dialog = await start('بعدا');
  await radio(dialog, NONE).check();
  check('form: without identification there is no number', await cardField(dialog).count() === 0);
  sent = await save(page, dialog);
  await closed(dialog);
  const later = gridRow(page, 'بعدا');
  await later.waitFor();
  check('grid: a guest without a card has no card state', sent.body.identificationType === NONE && plain(await later.innerText()).includes(types[NONE]) && !plain(await later.innerText()).includes(vf.cardStates.notReturned));
  await page.route(`**${FORM}/GetById/*`, async (route) => { const response = await route.fetch(); await route.fulfill({ response, json: { ...await response.json(), status: 1 } }); });
  dialog = await openEdit(page, 'بعدا');
  await dialog.getByText(vf.identificationAfterApproval, { exact: true }).waitFor({ timeout: 5000 }).catch(() => {});
  check('edit: a request that waits gets its method after the approval', await dialog.getByText(vf.identificationAfterApproval, { exact: true }).isVisible() && await dialog.getByRole('radio').count() === 0);
  await dismiss(page, dialog);
  await page.unroute(`**${FORM}/GetById/*`);
  dialog = await openEdit(page, 'بعدا');
  check('edit: a form without a method asks again, with its present one chosen', await radio(dialog, NONE).isChecked() && await dialog.getByRole('radio').count() === 4);
  await radio(dialog, QR).check();
  await cardField(dialog).fill('VIP-77');
  // The guest was sent to a reader that reads no QR code: the results are inside the answer of the save.
  await page.route(`**${FORM}/Save/*`, async (route) => {
    const response = await route.fetch();
    const answer = await response.json();
    await route.fulfill({ response, json: { ...answer, deviceResults: [{ operationResult: 18500, personNumberOnDevice: 0, deviceTitle: 'ریدر لابی', firstName: '', lastName: 'بعدا' }] } });
  });
  sent = await save(page, dialog);
  check('edit: the method is saved', sent.answer.isSaved && sent.body.identificationType === QR && sent.body.identificationCardValue === 'VIP-77', JSON.stringify(sent));
  const failed = page.locator('[role=dialog]', { has: page.locator('h4', { hasText: fa.deviceResults.title }) });
  await failed.waitFor();
  check('a device that did not take the guest is named, with the guest and without a number', (await failed.innerText()).includes('ریدر لابی') && (await failed.innerText()).includes('بعدا') && (await failed.innerText()).includes('کد QR'), plain(await failed.innerText()));
  await shot('visitor-form-device-results');
  await page.unroute(`**${FORM}/Save/*`);
  await page.waitForTimeout(500);
  check('the QR code does not cover the results', await qr.count() === 0);
  await dismiss(page, failed);
  await later.getByRole('button', { name: vf.qrTitle, exact: true }).click();
  check('and is in the row', await qrSize() > 200);
  await dismiss(page, qr);

  // Filters of the two new columns.
  const label = (field) => fill(fa.gridView.filterColumn, { column: vf.fields[field] });
  const names = async () => (await page.locator('tr.grid-view-row').allInnerTexts()).map((text) => ['کارتی یک', 'کارتی دو', 'کددار', 'بعدا'].find((name) => text.includes(name))).filter(Boolean).sort();
  const filtered = async (action) => { const answered = page.waitForResponse((response) => response.url().includes('VisitorForm/GridViewData')); await action(); await answered; await page.waitForTimeout(150); };
  await filtered(() => setFilterValues(page, label('identificationType'), [CARD]));
  check('grid: the guests with a card', JSON.stringify(await names()) === JSON.stringify(['کارتی دو', 'کارتی یک']), JSON.stringify(await names()));
  await filtered(() => clearFilter(page, label('identificationType')));
  const cardState = page.locator(`[aria-label="${label('cardState')}"]`).first();
  const chooseState = async (value) => ((await cardState.evaluate((element) => element.tagName)) === 'SELECT' ? cardState.selectOption(value) : chooseOption(page, cardState, { value }));
  await filtered(() => chooseState('true'));
  check('grid: the cards that came back', JSON.stringify(await names()) === JSON.stringify(['کارتی دو', 'کارتی یک']), JSON.stringify(await names()));
  await filtered(() => chooseState('false'));
  check('grid: no card is out', (await names()).length === 0, JSON.stringify(await names()));
  await filtered(() => chooseState(''));
  await shot('visitor-forms-cards');

  // One method in use: nothing to choose.
  await saveSettings({ identificationTypes: [CARD] });
  dialog = await openAdd(page);
  check('only cards in use: the number is asked, not the method', await dialog.getByRole('radio').count() === 0 && await cardField(dialog).isVisible() && await cardField(dialog).evaluate((input) => input.required));
  await dismiss(page, dialog);
  await saveSettings();
  dialog = await openAdd(page);
  check('only «no identification» in use: the form says nothing about it', await dialog.getByRole('radio').count() === 0 && await cardField(dialog).count() === 0 && !(await dialog.innerText()).includes(vf.fields.identificationType));
  await dismiss(page, dialog);
});

latePart('face', async ({ page, shot }) => {
  const types = fa.visitorSettings.identificationTypes;
  const FACE = 4;
  const cam = fa.webcam;
  await saveSettings({ identificationTypes: [1, 2, FACE] });
  // Every camera that the page opens is kept, to see that it is turned off again.
  await page.addInitScript(() => {
    window.openedCameras = [];
    const original = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async (constraints) => {
      if (window.cameraError) throw new DOMException('', window.cameraError);
      const stream = await original(constraints);
      window.openedCameras.push(stream);
      return stream;
    };
  });
  await openPage(page);
  const cameras = () => page.evaluate(() => window.openedCameras.map((stream) => stream.getTracks().some((track) => track.readyState === 'live')));
  const allOff = async () => { await page.waitForTimeout(150); return (await cameras()).every((isOn) => !isOn); };
  const radio = (dialog, type) => dialog.getByRole('radio', { name: types[type], exact: true });
  const button = (dialog, name) => dialog.getByRole('button', { name, exact: true });
  const photo = (root, name) => root.getByRole('img', { name: fill(vf.faceImage, { name }), exact: true });
  const start = async (name) => {
    const dialog = await openAdd(page);
    await chooseOption(dialog, '#visitorFormPlace', { value: unitOption });
    await dialog.locator('#visitorFormLastName').fill(name);
    return dialog;
  };
  const turnOn = async (dialog, name = cam.turnOn) => { await button(dialog, name).click(); await dialog.locator('video').waitFor(); };
  // The reader of the test world knows no face from a photo, so each save that sends the guest says so.
  const deviceResults = page.locator('[role=dialog]', { has: page.locator('h4', { hasText: fa.deviceResults.title }) });
  const closedWithResults = async (dialog) => {
    await closed(dialog);
    await deviceResults.waitFor();
    const text = await deviceResults.innerText();
    await dismiss(page, deviceResults);
    return text;
  };
  const take = async (dialog) => { await dialog.locator('button:not([disabled])', { hasText: cam.capture }).click(); await dialog.locator('video').waitFor({ state: 'detached' }); };
  const pictureOf = async (id) => (await page.context().request.get(`${process.env.GUARDIAN_API_URL}${FORM}/FaceImage/${id}`, { headers: { Authorization: `Bearer ${await page.evaluate(() => localStorage.getItem('guardian.token'))}` } })).body();
  let requests = 0;
  let uploads = 0;
  page.on('request', (request) => {
    if (request.url().includes(`${FORM}/Save/`)) requests += 1;
    if (request.url().includes('/Upload/Image') && request.method() === 'POST') uploads += 1;
  });

  let dialog = await start('چهره یک');
  await radio(dialog, FACE).check();
  check('form: the face has no number field, the camera is off and there is no photo', await dialog.locator('#visitorFormCardValue').count() === 0 && (await cameras()).length === 0 && await dialog.getByRole('img', { name: cam.noPhoto }).isVisible());
  await saveButton(dialog).click();
  await dialog.getByText(vf.errors['face-required'], { exact: true }).waitFor();
  check('form: nothing is saved without a photo', requests === 0 && uploads === 0);

  // What the browser answers when there is no camera to give.
  for (const [name, code] of [['NotAllowedError', 'not-allowed'], ['NotFoundError', 'not-found'], ['NotReadableError', 'busy'], ['TypeError', 'failed']]) {
    await page.evaluate((value) => { window.cameraError = value; }, name);
    await button(dialog, cam.turnOn).click();
    await dialog.getByText(cam.errors[code], { exact: true }).waitFor();
    check(`camera: ${name} is explained`, await button(dialog, cam.turnOn).isEnabled());
  }
  await shot('visitor-form-face-error');
  await page.evaluate(() => { window.cameraError = null; window.keptDevices = navigator.mediaDevices; Object.defineProperty(navigator, 'mediaDevices', { value: undefined, configurable: true }); });
  await button(dialog, cam.turnOn).click();
  await dialog.getByText(cam.errors['not-supported'], { exact: true }).waitFor();
  check('camera: a page without https says so', true);
  await page.evaluate(() => Object.defineProperty(navigator, 'mediaDevices', { value: window.keptDevices, configurable: true }));

  // Two cameras; the chosen one is used.
  await turnOn(dialog);
  check('camera: the whole picture is in sight', await dialog.locator('video').evaluate((video) => { const box = video.getBoundingClientRect(); return [box.top + 2, box.bottom - 2].every((y) => video.parentElement.contains(document.elementFromPoint(box.left + box.width / 2, y))); }));
  check('camera: on, with the hint and without the earlier error', (await cameras()).filter(Boolean).length === 1 && await dialog.getByText(cam.hint, { exact: true }).isVisible() && await dialog.getByText(cam.errors['not-supported'], { exact: true }).count() === 0);
  const choice = dialog.locator('#webcamCamera');
  const other = await choice.evaluate((select) => [...select.options].find((option) => !option.selected)?.value);
  await choice.selectOption(other);
  await page.waitForFunction(() => window.openedCameras.length === 2);
  await dialog.locator('button:not([disabled])', { hasText: cam.capture }).waitFor();
  check('camera: another one is chosen, and the first one is off', JSON.stringify(await cameras()) === JSON.stringify([false, true]) && await choice.inputValue() === other, JSON.stringify(await cameras()));
  await shot('visitor-form-face-camera');
  await take(dialog);
  await dialog.locator('img').waitFor();
  check('photo: shown, and the camera is off', await dialog.locator('img').isVisible() && await allOff() && await button(dialog, cam.retake).isVisible() && await dialog.getByText(vf.errors['face-required'], { exact: true }).count() === 0);
  const size = await dialog.locator('img').evaluate((image) => image.decode().then(() => [image.naturalWidth, image.naturalHeight]));
  check('photo: upright, 480 by 640', JSON.stringify(size) === '[480,640]', JSON.stringify(size));
  await shot('visitor-form-face-photo');

  // Another method drops the photo and turns the camera off.
  await turnOn(dialog, cam.retake);
  await radio(dialog, 2).check();
  check('another method turns the camera off', await allOff() && await dialog.locator('#visitorFormCardValue').isVisible());
  await radio(dialog, FACE).check();
  check('and forgets the photo', await dialog.getByRole('img', { name: cam.noPhoto }).isVisible());

  // The photo does not reach the server; then the query warns; then it is saved. Each save sends the photo again.
  await turnOn(dialog);
  await take(dialog);
  await page.route('**/Upload/Image', (route) => route.fulfill({ status: 500, json: [1] }));
  await saveButton(dialog).click();
  await dialog.getByText(vf.errors['face-not-uploaded'], { exact: true }).waitFor();
  check('save: a photo that does not arrive saves nothing', requests === 0);
  await page.unroute('**/Upload/Image');
  await saveQuery("SELECT 2 AS AlarmType, N'چهره' AS Message WHERE @IdentificationType = 4");
  uploads = 0;
  let sent = await save(page, dialog);
  await dialog.getByText(vf.saveWithWarnings, { exact: true }).waitFor();
  check('save: a warning keeps the photo in the form', sent.answer.isSaved === false && await dialog.locator('img').isVisible());
  sent = await save(page, dialog);
  check('save: accepted, with the photo sent again', sent.answer.isSaved && uploads === 2 && sent.body.isWarningAccepted === true && Boolean(sent.body.faceImagePath) && sent.body.identificationType === FACE && sent.body.identificationCardValue === null, JSON.stringify(sent));
  await saveQuery('');
  check('save: a reader that knows no face from a photo says so', (await closedWithResults(dialog)).includes('چهره را از روی عکس نمی شناسد'));
  const id = sent.answer.id;
  const row = gridRow(page, 'چهره یک');
  await row.waitFor();
  check('grid: the method, and neither a QR code nor a card to return', plain(await row.innerText()).includes(types[FACE]) && await row.getByRole('button', { name: vf.qrTitle, exact: true }).count() === 0 && await row.getByRole('button', { name: vf.returnCardTitle, exact: true }).count() === 0
    && await page.getByRole('dialog', { name: vf.qrTitle }).count() === 0);

  // The saved photo, and a new one.
  const before = await pictureOf(id);
  check('the server has a JPEG', before[0] === 0xff && before[1] === 0xd8, String(before.length));
  dialog = await openEdit(page, 'چهره یک');
  await photo(dialog, 'چهره یک').waitFor();
  check('edit: the saved photo is shown and the method is fixed', await dialog.getByRole('radio').count() === 0 && await dialog.getByText(vf.faceFixed, { exact: true }).isVisible());
  uploads = 0;
  sent = await save(page, dialog);
  await closedWithResults(dialog);
  check('edit: without a new photo nothing is uploaded and it stays', sent.answer.isSaved && uploads === 0 && sent.body.faceImagePath === undefined && before.equals(await pictureOf(id)));
  dialog = await openEdit(page, 'چهره یک');
  await photo(dialog, 'چهره یک').waitFor();
  await turnOn(dialog, cam.retake);
  await page.waitForTimeout(300); // the fake camera moves
  await take(dialog);
  await shot('visitor-form-face-edit');
  sent = await save(page, dialog);
  await closedWithResults(dialog);
  check('edit: the new photo replaces it', sent.answer.isSaved && uploads === 1 && !before.equals(await pictureOf(id)));
  await row.getByRole('button', { name: vf.viewTitle, exact: true }).click();
  const view = page.getByRole('dialog', { name: vf.viewTitle });
  await photo(view, 'چهره یک').waitFor();
  await view.locator('section li').first().waitFor();
  const history = (await view.locator('section li').allInnerTexts()).map(plain);
  check('view: the photo, the method and the new photo in the history', plain(await fieldOf(view, vf.fields.identificationType).innerText()) === types[FACE] && history.length === 2 && history[0].includes(vf.history.faceImageChanged), history.join(' | '));
  await shot('visitor-form-face-view');
  await dismiss(page, view);

  // The camera never stays on behind a closed form, also when it answers late.
  dialog = await start('بسته');
  await radio(dialog, FACE).check();
  await turnOn(dialog);
  await page.evaluate(() => window.openedCameras.at(-1).getTracks()[0].dispatchEvent(new Event('ended')));
  await dialog.getByText(cam.errors.stopped, { exact: true }).waitFor();
  check('camera: one that is unplugged is said', await dialog.locator('video').count() === 0);
  await turnOn(dialog);
  await dismiss(page, dialog);
  check('closing the form turns the camera off', await allOff());
  dialog = await start('دیر');
  await radio(dialog, FACE).check();
  const count = (await cameras()).length;
  await page.evaluate(() => { const list = navigator.mediaDevices.enumerateDevices.bind(navigator.mediaDevices); navigator.mediaDevices.enumerateDevices = async () => { await new Promise((resolve) => setTimeout(resolve, 600)); return list(); }; });
  await button(dialog, cam.turnOn).click();
  await dismiss(page, dialog);
  await page.waitForTimeout(900);
  check('also when the camera answers after the form was closed', (await cameras()).length === count + 1 && await allOff(), JSON.stringify(await cameras()));

  // The filter, and the only method in use.
  const label = fill(fa.gridView.filterColumn, { column: vf.fields.identificationType });
  const answered = page.waitForResponse((response) => response.url().includes('VisitorForm/GridViewData'));
  await setFilterValues(page, label, [FACE]);
  await answered;
  await page.waitForTimeout(150);
  check('grid: the guests with a face', await page.locator('tr.grid-view-row').count() === 1 && await row.isVisible());
  await saveSettings({ identificationTypes: [FACE] });
  dialog = await openAdd(page);
  check('only the face in use: the photo is asked, not the method', await dialog.getByRole('radio').count() === 0 && await button(dialog, cam.turnOn).isVisible());
  await dismiss(page, dialog);
  await saveSettings();
}, { cameras: 2 });

// The card section and the QR code in the other languages, dark and on a phone, after the parts that change the settings.
const LANGUAGE_PARTS = [['card en dark', 'en', { colorScheme: 'dark' }], ['card ar', 'ar', {}], ['card 390 px', 'fa', { width: 390 }]].filter(([name]) => !only || only === name);
if (LANGUAGE_PARTS.length > 0) lateParts.push(async () => {
  await saveSettings({ identificationTypes: [1, 2, 3, 4] });
  await Promise.all(LANGUAGE_PARTS.map(([name, language, options]) => browserPart(results, name, async ({ page, shot }) => {
    const t = locales[language];
    await open(page);
    const dialog = await openAdd(page, t);
    await dialog.getByRole('radio', { name: t.visitorSettings.identificationTypes[2], exact: true }).check();
    await dialog.locator('#visitorFormCardValue').fill('12345678');
    await dialog.locator('#visitorFormCardValue').scrollIntoViewIfNeeded();
    check(`${name}: the section is translated and fits`, !/visitor(Forms|Settings)\./.test(await dialog.innerText()) && await dialog.getByText(t.visitorForms.cardNumberHint, { exact: true }).isVisible()
      && await dialog.locator('form, .dialog-content').first().evaluate((element) => element.scrollWidth <= element.clientWidth + 1));
    await shot(`visitor-form-${name.replaceAll(' ', '-')}`);
    await dialog.getByRole('radio', { name: t.visitorSettings.identificationTypes[4], exact: true }).check();
    await dialog.getByRole('button', { name: t.webcam.turnOn, exact: true }).click();
    await dialog.locator('button:not([disabled])', { hasText: t.webcam.capture }).waitFor();
    await dialog.locator('video').scrollIntoViewIfNeeded();
    check(`${name}: the camera is translated and fits`, !/(visitorForms|webcam)\./.test(await dialog.innerText()) && await dialog.getByText(t.webcam.hint, { exact: true }).isVisible()
      && await dialog.locator('form, .dialog-content').first().evaluate((element) => element.scrollWidth <= element.clientWidth + 1));
    await shot(`visitor-form-face-${name.replaceAll(' ', '-')}`);
    await dismiss(page, dialog);
    const row = page.locator('tr.grid-view-row', { has: page.getByRole('button', { name: t.visitorForms.qrTitle, exact: true }) }).first();
    await row.getByRole('button', { name: t.visitorForms.qrTitle, exact: true }).click();
    const qr = page.getByRole('dialog', { name: t.visitorForms.qrTitle });
    await qr.locator('img').waitFor();
    check(`${name}: the QR code is translated and fits`, !(await qr.innerText()).includes('visitorForms.') && await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
    await shot(`visitor-form-qr-${name.replaceAll(' ', '-')}`);
  }, { language, cameras: 2, ...options })));
  await saveSettings();
});

// Rows for the parts that only read.
await api(`${FORM}/Save/0`, { buildingUnitId: unit101.id });
/** Four browsers at a time. */
const runAll = (list) => Promise.all(Array.from({ length: 4 }, async () => {
  while (list.length) await list.shift()();
}));
try {
  await runAll(parts);
  for (const run of lateParts) await run();
} finally {
  await api(`${SETTINGS}/Save`, before);
  await saveQuery(queryBefore);
  deleteForms();
  await world.cleanup();
}
finish();
