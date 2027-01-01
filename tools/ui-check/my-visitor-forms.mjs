// Live check of the guests of a resident (stage 3 of the visitor module): «میهمان‌های من» (/my-visitor-forms: inviting to the resident's own unit with and
// without approval, the QR code with saving and sending it, the details, cancelling), «تأیید درخواست‌های میهمان» (/visitor-form-approvals: approve,
// reject with a reason, the reviewed list, a request that was closed meanwhile), what the staff sees of a request in /visitor-forms, the notification
// rules of the guests, en dark / ar / 390 px and the permissions.
// Test data: access-world.mjs, two contracts and two users of residents (`pw_guest_home`, `pw_guest_home_view`, their groups have only menu 3006). A
// guest form is never deleted in the application, so the forms of the test buildings are deleted with `sqlcmd`. The settings are put back.
// Needs what visitor-forms.mjs needs, and GUARDIAN_UI_TEST_PASSWORD with the users of `setup-permission-users.mjs 3005`.
// node tools/ui-check/my-visitor-forms.mjs
import { execFileSync } from 'node:child_process';
import { statSync } from 'node:fs';
import { BASE_URL, browserPart } from './session.mjs';
import { PRINCIPAL_ROLE, RENT_CONTRACT, createResults, createWorld, fill, filterGrid, gridRow, locales, signIn } from './access-world.mjs';
import { chooseOption, optionValues } from './searchable-select.mjs';

const dates = await import(new URL('../../src/utils/dateTime.ts', import.meta.url));
const TAG = 'GuestHome';
const PASSWORD = process.env.GUARDIAN_UI_TEST_PASSWORD;
if (!PASSWORD) throw new Error('Set GUARDIAN_UI_TEST_PASSWORD');
const SERVER = process.env.GUARDIAN_UI_SQL_SERVER;
const sql = (query) => execFileSync('sqlcmd', ['-S', SERVER ?? '.', ...(SERVER ? ['-E'] : ['-U', 'sa', '-P', 'master']), '-d', process.env.GUARDIAN_UI_DB ?? 'Guardian', '-C', '-b', '-I', '-h', '-1', '-W',
  '-f', '65001', '-Q', `SET NOCOUNT ON; ${query}`], { encoding: 'utf8' }).trim();
const deleteForms = () => sql(`DECLARE @f TABLE (Id uniqueidentifier);
INSERT @f SELECT vf.Id FROM core.VisitorForm vf JOIN core.BuildingUnit bu ON bu.Id = vf.BuildingUnitId JOIN core.BuildingFloor bf ON bf.Id = bu.BuildingFloorId
JOIN core.Building b ON b.Id = bf.BuildingId WHERE b.Title LIKE N'PW ${TAG} %';
DELETE core.DetailedLogChangeData WHERE EntityId IN (SELECT Id FROM @f); DELETE core.VisitorForm WHERE Id IN (SELECT Id FROM @f);`);

deleteForms(); // of a run that was stopped
const results = createResults();
const { check, finish } = results;
const world = await createWorld(TAG);
const { api, prefix, isoDay } = world;
const FORM = '/api/core/VisitorForm';
const SETTINGS = '/api/core/VisitorSetting';
const before = await api(`${SETTINGS}/Get`);
const NO_IDENTIFICATION = 1;
const CARD = 2;
const QR = 3;
const CARD_NUMBER = '880001';
const saveSettings = (identificationTypes) => api(`${SETTINGS}/Save`, {
  identificationTypes, isEndDateTimeRequired: false, defaultDurationInHours: 24, maxDurationInDays: 7, recurringMaxDurationInDays: 90,
});
await saveSettings([NO_IDENTIFICATION, CARD, QR]);

// The resident holds the contract of unit 101, whose building wants an approval, and of unit 201 in a building that does not. Unit 102 is somebody else's.
const level = await world.addLevel('میهمان', [world.lobby]);
const giveLevel = async (unit) => {
  const saved = await api(`/api/core/BuildingUnit/GetById/${unit.id}`);
  await api('/api/core/BuildingUnit/Update', { ...saved, title: Number(saved.title), visitorAccessLevelId: level.id });
};
const unit101 = await world.unitOf(101);
const unit102 = await world.unitOf(102);
await giveLevel(unit101);
await giveLevel(unit102);
const { id: buildingId, buildingNumber, title: buildingTitle } = await api(`/api/core/Building/GetById/${world.buildingId}`);
await api('/api/core/Building/Update', { id: buildingId, buildingNumber, title: buildingTitle, isVisitorApprovalRequired: true });
const second = await world.addBuilding('برج دو');
const secondFloor = await world.addFloor(1, 'طبقه دو', second.id);
await api('/api/core/BuildingUnit/Add', { buildingFloorId: secondFloor.id, title: 201, unitType: 1, buildingArea: 50, residancePersons: 1, isEmpty: false, visitorAccessLevelId: level.id });
const unit201 = { id: (await api(`${FORM}/GetPlaces`)).find((place) => place.buildingTitle === second.title).buildingUnitId };
const [resident, neighbour] = world.people.slice(-2);
const residentName = `${resident.firstName} ${resident.lastName}`;
for (const [title, unit, person] of [['یک', unit101, resident], ['دو', unit201, resident], ['همسایه', unit102, neighbour]]) {
  await api('/api/core/Contract/AggregateSave', {
    title: `${prefix} قرارداد ${title}`, contractNumber: `${TAG}-${title}`, contractType: RENT_CONTRACT, buildingUnitId: unit.id, startDate: isoDay(-5), endDate: isoDay(60),
    contractPersons: [{ personId: person.id, personRole: PRINCIPAL_ROLE }],
  });
}

// The two users of the resident. Like the users of setup-permission-users.mjs they stay for the next run.
const OWN_DATA_ONLY = 2;
const groups = await api('/api/core/UserGroup/GetAll');
const users = { edit: 'pw_guest_home', view: 'pw_guest_home_view' };
for (const [kind, accessType] of [['edit', 2], ['view', 1]]) {
  const title = `PW Guest Home ${kind}`;
  const existing = groups.find((group) => group.title === title);
  const id = existing?.id ?? crypto.randomUUID();
  const saved = await api(existing ? '/api/core/UserGroup/Save' : '/api/core/UserGroup/Add', {
    id, title, accessType: OWN_DATA_ONLY, maxConcurrentSessions: 20, cidrPrefix: null, cidrPrefixLength: null, userGroupBuildings: [], userGroupPersons: [], userGroupContractors: [],
    userGroupAccesses: [], userGroupMenus: [{ userGroupId: id, menuCode: 3006, accessType }],
  });
  if (!existing) {
    await api('/api/core/Account/Save/0', { id: '00000000-0000-0000-0000-000000000000', userGroupId: saved, username: users[kind], password: PASSWORD, isSystemAdmin: false, isActive: true, expireDate: null, personId: resident.id });
  }
}
sql(`UPDATE core.Users SET PasswordChangeDate = GETUTCDATE(), PersonId = '${resident.id}' WHERE Username LIKE 'pw[_]guest[_]home%';`);
await api('/api/core/Config/ResetCache', {}).catch(() => {});
const residentApi = await signIn(users.edit, PASSWORD);

/** A local date-time `hours` from now in the shape of the fields, and its text in a language. */
const at = (hours) => dates.dateToLocalDateTime(new Date(Math.floor(Date.now() / 60_000) * 60_000 + hours * 3_600_000));
const shown = (value, language = 'fa') => dates.formatLocalDateTime(value, language);
const plain = (text) => text.replace(/[\u2066-\u2069\u200e\u200f]/gu, '').replace(/\s+/gu, ' ').trim();
const invite = async (unit, lastName, extra = {}) => (await residentApi(`${FORM}/MyAdd`, { buildingUnitId: unit.id, lastName, startDateTime: at(1), endDateTime: at(5), ...extra })).id;

const asked = {
  approve: await invite(unit101, 'تأییدشدنی', { firstName: 'مهمان', mobileNumber: '0912', description: 'برای شام' }),
  reject: await invite(unit101, 'ردشدنی'),
  stale: await invite(unit101, 'پس‌گرفته'),
  view: await invite(unit101, 'فقط دیدنی'),
  edit: await invite(unit101, 'ویرایشی'),
  accepted: await invite(unit101, 'پذیرفته'),
  refused: await invite(unit101, 'نپذیرفته'),
  cancel: await invite(unit101, 'لغوشدنی'),
};
await api(`${FORM}/Approve/${asked.accepted}`, {});
await api(`${FORM}/Reject`, { id: asked.refused, rejectReason: 'ساختمان تعطیل است' });
await api(`${FORM}/Save/0`, { buildingUnitId: unit101.id, lastName: 'از لابی', identificationType: CARD, identificationCardValue: CARD_NUMBER, startDateTime: at(0), endDateTime: at(3) });
await api(`${FORM}/Save/0`, { buildingUnitId: unit102.id, lastName: 'مال همسایه', identificationType: NO_IDENTIFICATION, startDateTime: at(0), endDateTime: at(3) });

const fa = locales.fa;
const vf = fa.visitorForms;
const mine = fa.myVisitorForms;
const approvals = fa.visitorFormApprovals;
const open = (page, path) => page.goto(`${BASE_URL}${path}`, { waitUntil: 'commit' });
const openMine = async (page, t = fa) => {
  await open(page, '/my-visitor-forms');
  await page.getByRole('heading', { name: t.myVisitorForms.title, exact: true }).waitFor();
  await page.locator('tr.grid-view-row').first().waitFor();
};
const openApprovals = async (page, t = fa) => {
  await open(page, '/visitor-form-approvals');
  await page.getByRole('heading', { name: t.visitorFormApprovals.title, exact: true }).waitFor();
  await filterGrid(page, t, t.visitorForms.fields.building, prefix, 'VisitorForm/GridViewData');
};
const inviteForm = (page) => page.locator('[role=dialog]:has(#visitorFormPlace)');
async function openInvite(page, t = fa) {
  await page.getByRole('button', { name: t.myVisitorForms.addButton, exact: true }).click();
  const dialog = inviteForm(page);
  await dialog.locator('#visitorFormPlace:not([disabled])').waitFor();
  return dialog;
}
const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const buttonCount = async (scope, name) => button(scope, name).count();
const fieldOf = (view, label) => view.locator('div:has(> dt)').filter({ has: view.page().locator('dt', { hasText: new RegExp(`^${label}$`) }) }).locator('dd');
/** Presses save in the dialog and returns the request and the answer. */
async function saved(page, dialog, path) {
  const answered = page.waitForResponse((response) => response.url().includes(`${FORM}/${path}`) && response.request().method() === 'POST');
  await dialog.locator('button[type=submit]').click();
  const response = await answered;
  return { status: response.status(), body: response.request().postDataJSON(), answer: await response.json().catch(() => null) };
}
const gone = (dialog) => dialog.waitFor({ state: 'detached' });
const qrDialog = (page, t = fa) => page.getByRole('dialog', { name: t.visitorForms.qrTitle });
const qrImage = async (dialog) => {
  await dialog.locator('img').waitFor();
  return dialog.locator('img').evaluate((image) => image.decode().then(() => image.naturalWidth));
};

const parts = [];
const lateParts = [];
const only = process.argv[2]; // the name of one part, while the check is being written
const part = (name, run, options) => (!only || only === name) && parts.push(() => browserPart(results, name, run, options));
const latePart = (name, run, options) => (!only || only === name) && lateParts.push(() => browserPart(results, name, run, options));
const asResident = { user: users.edit, password: PASSWORD };
const asManager = { user: 'pw_edit_3005', password: PASSWORD };

part('resident', async ({ page, shot, apiLog }) => {
  await open(page, '/dashboard');
  await page.locator('.menu-collapse, li', { hasText: fa.menu.visitorGroup }).first().click();
  check('the menu of a resident has only their own page', await page.locator('.menu-item', { hasText: fa.menu.visitorForms }).count() === 0 && await page.locator('.menu-item', { hasText: fa.menu.visitorFormApprovals }).count() === 0);
  await page.locator('.menu-item:visible', { hasText: fa.menu.myVisitorForms }).first().click();
  await page.waitForURL('**/my-visitor-forms');
  await page.locator('tr.grid-view-row').first().waitFor();
  await gridRow(page, 'از لابی').waitFor();
  check('grid: a guest that the staff registered for the unit is there, one of the neighbour is not', await gridRow(page, 'مال همسایه').count() === 0);
  check('grid: no form is edited here', await buttonCount(page, vf.editTitle) === 0);

  // A building without approval: confirmed at once, with the QR code.
  let dialog = await openInvite(page);
  const offered = await optionValues(dialog, '#visitorFormPlace');
  check('form: only the resident\'s own places', [unit101, unit201].every(({ id }) => offered.includes(`unit:${id}`)) && !offered.includes(`unit:${unit102.id}`), offered.join(' | '));
  check('form: it is an invitation', await dialog.getByRole('heading', { name: mine.addTitle }).isVisible());
  await chooseOption(dialog, '#visitorFormPlace', { value: `unit:${unit201.id}` });
  await dialog.locator('#visitorFormLastName').fill('خاله');
  await shot('my-visitor-form-add');
  let sent = await saved(page, dialog, 'MyAdd');
  await gone(dialog);
  check('an invitation without approval is confirmed', sent.status === 200 && sent.answer.isSaved && sent.answer.status === 2 && sent.body.buildingUnitId === unit201.id, JSON.stringify(sent));
  const qr = qrDialog(page);
  check('its QR code opens by itself', await qrImage(qr) > 200 && await page.getByText(mine.confirmed, { exact: true }).isVisible());
  const qrText = plain(await qr.innerText());
  check('the QR code is shown with the guest and the place', qrText.includes('خاله') && qrText.includes(`${second.title} · ${fill(vf.unitTitle, { title: 201 })}`) && qrText.includes(vf.qrHint), qrText);
  await shot('my-visitor-form-qr');
  const waiting = page.waitForEvent('download');
  await button(qr, vf.qrSave).click();
  const file = await waiting;
  check('the image of the code is saved with the name of the guest', file.suggestedFilename() === 'خاله.png' && statSync(await file.path()).size > 200, `${file.suggestedFilename()} ${statSync(await file.path()).size}`);
  await page.keyboard.press('Escape');
  await gone(qr);
  const aunt = gridRow(page, 'خاله');
  await button(aunt, vf.qrTitle).click();
  check('the code opens again from the row', await qrImage(qr) > 200);
  await page.keyboard.press('Escape');
  await gone(qr);

  // A building that wants an approval.
  dialog = await openInvite(page);
  await chooseOption(dialog, '#visitorFormPlace', { value: `unit:${unit101.id}` });
  await dialog.locator('#visitorFormLastName').fill('دایی');
  sent = await saved(page, dialog, 'MyAdd');
  await gone(dialog);
  await page.getByText(mine.requestPending, { exact: true }).waitFor();
  const uncle = gridRow(page, 'دایی');
  await uncle.waitFor();
  check('a request that waits has no QR code', sent.answer.status === 1 && plain(await uncle.innerText()).includes(vf.statuses[1]) && await buttonCount(uncle, vf.qrTitle) === 0 && await qr.count() === 0, JSON.stringify(sent));
  await shot('my-visitor-forms');

  // Within three seconds after the message before it: the new message has its own time and does not go away with the old one.
  const cancelled = gridRow(page, 'لغوشدنی');
  await button(cancelled, vf.cancelTitle).click();
  const ask = page.getByRole('dialog', { name: vf.cancelTitle });
  await ask.locator('#visitorFormReason').fill('نمی‌آید');
  sent = await saved(page, ask, 'MyCancel');
  const message = page.getByText(vf.cancelled, { exact: true });
  await message.waitFor();
  await page.waitForTimeout(2000);
  check('cancelling: a message says so and stays long enough to be read', await message.isVisible());
  await cancelled.getByText(vf.statuses[4], { exact: true }).waitFor();
  check('cancelling: the row is closed', sent.status === 200 && sent.body.cancelReason === 'نمی‌آید' && await buttonCount(cancelled, vf.cancelTitle) === 0, JSON.stringify(sent));

  // The details, without the history and without a request that a resident may not make.
  await button(gridRow(page, 'نپذیرفته'), vf.viewTitle).click();
  const view = page.getByRole('dialog', { name: vf.viewTitle });
  await fieldOf(view, vf.fields.rejectReason).waitFor();
  check('details of a rejected request: the reason', plain(await fieldOf(view, vf.fields.rejectReason).innerText()) === 'ساختمان تعطیل است' && await view.getByText(vf.history.title, { exact: true }).count() === 0
    && plain(await fieldOf(view, vf.fields.startDateTime).innerText()) !== '—', plain(await view.innerText()));
  await shot('my-visitor-form-view');
  await page.keyboard.press('Escape');
  await gone(view);
  // The guest that the lobby gave a card: the resident sees the card and that it is out, never its number.
  await button(gridRow(page, 'از لابی'), vf.viewTitle).click();
  await fieldOf(view, vf.fields.cardState).waitFor();
  check('details of a guest with a card: no number for the resident', plain(await fieldOf(view, vf.fields.identificationType).innerText()) === fa.visitorSettings.identificationTypes[CARD]
    && plain(await fieldOf(view, vf.fields.cardState).innerText()) === vf.cardStates.notReturned && !(await page.content()).includes(CARD_NUMBER), plain(await view.innerText()));
  await page.keyboard.press('Escape');
  await gone(view);
  check('an approved request has its code, a rejected one has neither code nor cancel', await buttonCount(gridRow(page, 'پذیرفته'), vf.qrTitle) === 1 && await buttonCount(gridRow(page, 'نپذیرفته'), vf.qrTitle) === 0 && await buttonCount(gridRow(page, 'نپذیرفته'), vf.cancelTitle) === 0);

  const refused = apiLog.filter(({ status, url }) => status >= 400 && !url.includes('/hub/'));
  check('the page asks for nothing that a resident may not read', refused.length === 0, refused.map(({ status, url }) => `${status} ${url}`).join(' | '));
}, asResident);

part('sending the code', async ({ page, context }) => {
  await context.addInitScript(() => {
    window.sent = [];
    navigator.canShare = ({ files }) => files.length === 1;
    navigator.share = async (data) => {
      window.sent.push({ name: data.files[0].name, type: data.files[0].type, size: data.files[0].size, text: data.text });
      if (window.sent.length === 2) throw new DOMException('closed', 'AbortError');
      if (window.sent.length === 3) throw new Error('no application');
    };
  });
  await openMine(page);
  await button(gridRow(page, 'پذیرفته'), vf.qrTitle).click();
  const qr = qrDialog(page);
  await qrImage(qr);
  for (let count = 1; count <= 3; count += 1) {
    await button(qr, vf.qrShare).click();
    await page.waitForFunction((number) => window.sent.length === number, count);
    await page.waitForTimeout(150);
    const isFailed = await qr.getByText(vf.qrShareFailed, { exact: true }).count() === 1;
    check(['the picture is sent with who, where and when', 'closing the list of applications is no error', 'a send that fails is told'][count - 1], isFailed === (count === 3));
  }
  const [first] = await page.evaluate(() => window.sent);
  check('what is sent: a PNG with the name of the guest and the times', first.name === 'پذیرفته.png' && first.type === 'image/png' && first.size > 200 && plain(first.text).includes(`${buildingTitle} · ${fill(vf.unitTitle, { title: 101 })}`) && /\d{4}\/\d\d\/\d\d|[۰-۹]{4}\/[۰-۹]{2}/u.test(first.text), JSON.stringify(first));
}, asResident);

part('approvals', async ({ page, shot, apiLog }) => {
  await open(page, '/dashboard');
  await page.locator('.menu-collapse, li', { hasText: fa.menu.visitorGroup }).first().click();
  await page.locator('.menu-item:visible', { hasText: fa.menu.visitorFormApprovals }).first().click();
  await page.waitForURL('**/visitor-form-approvals');
  await page.locator('tr.grid-view-row').first().waitFor();
  await openApprovals(page);
  const row = gridRow(page, 'مهمان تأییدشدنی');
  await row.waitFor();
  const text = plain(await row.innerText());
  check('waiting: the guest, the resident, the place and the time', [residentName, buildingTitle, fill(vf.unitTitle, { title: 101 }), shown(at(1)).slice(0, 10), '0912', 'برای شام'].every((value) => text.includes(plain(value))), text);
  check('waiting: only requests that wait', await gridRow(page, 'پذیرفته').count() === 0 && await gridRow(page, 'نپذیرفته').count() === 0 && await gridRow(page, 'از لابی').count() === 0);
  await shot('visitor-form-approvals');
  await button(row, vf.viewTitle).click();
  const view = page.getByRole('dialog', { name: vf.viewTitle });
  await fieldOf(view, vf.fields.resident).waitFor();
  check('details: who asked', plain(await fieldOf(view, vf.fields.resident).innerText()) === plain(residentName) && await view.getByText(vf.history.registered).isVisible());
  await page.keyboard.press('Escape');
  await gone(view);

  await button(row, approvals.approve).click();
  await page.getByText(fill(approvals.approved, { name: 'مهمان تأییدشدنی' }), { exact: true }).waitFor();
  await row.waitFor({ state: 'detached' });
  check('approve: the request leaves the list', (await api(`${FORM}/GetById/${asked.approve}`)).status === 2);

  const rejected = gridRow(page, 'ردشدنی');
  await button(rejected, vf.rejectTitle).click();
  const ask = page.getByRole('dialog', { name: vf.rejectTitle });
  check('reject: it says that the resident sees the reason', plain(await ask.innerText()).includes(plain(fill(vf.rejectConfirm, { name: 'ردشدنی' }))));
  await ask.locator('button[type=submit]').click();
  check('reject: the reason is required', await ask.locator('#visitorFormReason').evaluate((input) => input.validity.valueMissing) && (await api(`${FORM}/GetById/${asked.reject}`)).status === 1);
  await ask.locator('#visitorFormReason').fill('   ');
  let sent = await saved(page, ask, 'Reject');
  check('reject: only spaces are no reason', sent.status === 500 && await ask.getByText(vf.errors['reject-reason-required'], { exact: true }).isVisible(), JSON.stringify(sent));
  await ask.locator('#visitorFormReason').fill('مهمانی ممنوع است');
  await shot('visitor-form-reject');
  sent = await saved(page, ask, 'Reject');
  await gone(ask);
  await page.getByText(fill(approvals.rejected, { name: 'ردشدنی' }), { exact: true }).waitFor();
  await rejected.waitFor({ state: 'detached' });
  check('reject: saved with the reason', sent.status === 200 && (await api(`${FORM}/GetById/${asked.reject}`)).rejectReason === 'مهمانی ممنوع است', JSON.stringify(sent));

  // The resident took it back while it was still on the screen of the manager.
  await residentApi(`${FORM}/MyCancel`, { id: asked.stale, cancelReason: null });
  const stale = gridRow(page, 'پس‌گرفته');
  await button(stale, approvals.approve).click();
  await stale.waitFor({ state: 'detached' });
  const main = plain(await page.locator('main').innerText());
  check('a request that was closed meanwhile: a message, and the list is read again', main.includes(vf.errors['not-pending']), main.slice(0, 200));

  await button(page, approvals.lists.reviewed).click();
  await filterGrid(page, fa, vf.fields.building, prefix, 'VisitorForm/GridViewData');
  const reviewed = gridRow(page, 'ردشدنی');
  await reviewed.waitFor();
  check('reviewed: both answers with the reason', plain(await reviewed.innerText()).includes('مهمانی ممنوع است') && plain(await reviewed.innerText()).includes(vf.statuses[3]) && plain(await gridRow(page, 'مهمان تأییدشدنی').innerText()).includes(vf.statuses[2])
    && await gridRow(page, 'فقط دیدنی').count() === 0 && await gridRow(page, 'از لابی').count() === 0, plain(await reviewed.innerText()));
  check('reviewed: nothing to answer', await buttonCount(page, approvals.approve) === 0 && await buttonCount(page, vf.rejectTitle) === 0);
  await shot('visitor-form-approvals-reviewed');
  const refused = apiLog.filter(({ status, url }) => status === 403 && !url.includes('/hub/'));
  check('the page asks for nothing that its menu does not allow', refused.length === 0, refused.map(({ url }) => url).join(' | '));
}, asManager);

part('staff', async ({ page, shot }) => {
  await open(page, '/visitor-forms');
  await page.getByRole('heading', { name: vf.title, exact: true }).waitFor();
  await filterGrid(page, fa, vf.fields.building, prefix, 'VisitorForm/GridViewData');
  await filterGrid(page, fa, vf.fields.fullName, 'ویرایشی', 'VisitorForm/GridViewData');
  const row = gridRow(page, 'ویرایشی');
  check('grid: the resident who asked', plain(await row.innerText()).includes(plain(residentName)), plain(await row.innerText()));
  await button(row, vf.editTitle).click();
  const dialog = inviteForm(page);
  await dialog.getByText(vf.placeOfResident, { exact: true }).waitFor();
  check('edit: the place of a request is fixed', await dialog.locator('#visitorFormPlace').isDisabled());
  await dialog.locator('#visitorFormDescription').fill('با لابی هماهنگ شد');
  const sent = await saved(page, dialog, 'Save/1');
  await gone(dialog);
  check('edit: the rest of a request is saved and it still waits', sent.status === 200 && sent.answer.isSaved && (await api(`${FORM}/GetById/${asked.edit}`)).status === 1, JSON.stringify(sent));
  for (const [name, status, line] of [['پذیرفته', 2, vf.history.approved], ['نپذیرفته', 3, fill(vf.history.rejected, { reason: 'ساختمان تعطیل است' })]]) {
    await filterGrid(page, fa, vf.fields.fullName, name, 'VisitorForm/GridViewData');
    await button(gridRow(page, name), vf.viewTitle).click();
    const view = page.getByRole('dialog', { name: vf.viewTitle });
    await fieldOf(view, vf.fields.reviewedAt).waitFor();
    check(`details: ${vf.statuses[status]}, by whom and in the history`, plain(await fieldOf(view, vf.fields.reviewedBy).innerText()) !== '—' && plain(await fieldOf(view, vf.fields.resident).innerText()) === plain(residentName)
      && plain(await fieldOf(view, vf.fields.identificationType).innerText()) === fa.visitorSettings.identificationTypes[3] && await view.getByText(line, { exact: true }).isVisible(), plain(await view.innerText()));
    await shot(`visitor-form-view-${status}`);
    await page.keyboard.press('Escape');
    await gone(view);
  }
});

part('notification rules', async ({ page, shot }) => {
  const definitions = (await api('/api/core/EventNotificationRule/GetEventDefinitions')).filter(({ eventCode }) => eventCode > 1300 && eventCode < 1400);
  await open(page, '/settings?tab=rules');
  await page.getByText(definitions[1].title, { exact: true }).first().waitFor();
  check('the five rules of the guests are in the list', definitions.length === 5 && (await Promise.all(definitions.map(({ title }) => page.getByText(title, { exact: true }).count()))).every((count) => count > 0), definitions.map(({ title }) => title).join(' | '));
  await shot('visitor-notification-rules');
});

for (const [name, language, options] of [['en dark', 'en', { colorScheme: 'dark' }], ['ar', 'ar', {}], ['390 px', 'fa', { width: 390 }]]) {
  part(name, async ({ page, shot }) => {
    const t = locales[language];
    const isFine = async () => !/(myVisitorForms|visitorForms|visitorFormApprovals)\./u.test(await page.locator('body').innerText()) && page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
    await openMine(page, t);
    check(`${name}: the page is translated and fits`, await isFine());
    await shot(`my-visitor-forms-${name.replace(' ', '-')}`);
    await button(gridRow(page, 'پذیرفته'), t.visitorForms.qrTitle).click();
    const qr = qrDialog(page, t);
    await qrImage(qr);
    check(`${name}: the QR code fits`, await isFine() && await qr.evaluate((element) => element.scrollWidth <= element.clientWidth + 1));
    await shot(`my-visitor-form-qr-${name.replace(' ', '-')}`);
    await page.keyboard.press('Escape');
    await gone(qr);
    const dialog = await openInvite(page, t);
    check(`${name}: the invitation is translated and fits`, await isFine());
    await page.keyboard.press('Escape');
    await gone(dialog);
  }, { language, ...options, ...asResident });
  part(`approvals ${name}`, async ({ page, shot }) => {
    const t = locales[language];
    await openApprovals(page, t);
    await gridRow(page, 'فقط دیدنی').waitFor();
    check(`approvals ${name}: translated and fits`, !/(visitorForms|visitorFormApprovals)\./u.test(await page.locator('body').innerText()) && await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
    await shot(`visitor-form-approvals-${name.replace(' ', '-')}`);
  }, { language, ...options, ...asManager });
}

part('resident, view only', async ({ page }) => {
  await openMine(page);
  const row = gridRow(page, 'پذیرفته');
  check('view only: no invitation and no cancel, but the code', await buttonCount(page, mine.addButton) === 0 && await buttonCount(page, vf.cancelTitle) === 0 && await buttonCount(row, vf.qrTitle) === 1);
  await open(page, '/visitor-forms');
  await page.waitForTimeout(1200);
  check('a resident does not open the page of the staff', await page.getByRole('heading', { name: vf.title, exact: true }).count() === 0);
}, { user: users.view, password: PASSWORD });

part('approver, view only', async ({ page }) => {
  await openApprovals(page);
  await gridRow(page, 'فقط دیدنی').waitFor();
  check('view only: the requests without the answers', await buttonCount(page, approvals.approve) === 0 && await buttonCount(page, vf.rejectTitle) === 0 && await buttonCount(page, vf.viewTitle) > 0);
}, { user: 'pw_view_3005', password: PASSWORD });

part('without the menus', async ({ page }) => {
  for (const [path, title] of [['/my-visitor-forms', mine.title], ['/visitor-form-approvals', approvals.title]]) {
    await open(page, path);
    await page.waitForTimeout(1200);
    check(`without the menu: ${path} does not open`, await page.getByRole('heading', { name: title, exact: true }).count() === 0);
  }
}, { user: 'pw_none', password: PASSWORD });

part('no place', async ({ page }) => {
  await page.route(`**${FORM}/MyPlaces`, (route) => route.fulfill({ json: [] }));
  await openMine(page);
  await button(page, mine.addButton).click();
  const dialog = inviteForm(page);
  await dialog.getByText(mine.noPlace, { exact: true }).waitFor();
  check('without a place the form says why', (await dialog.locator('button[type=submit]').getAttribute('class')).includes('cursor-not-allowed'));
}, asResident);

// This changes what an invitation gives, so it runs alone.
latePart('without QR codes', async ({ page }) => {
  await saveSettings([NO_IDENTIFICATION]);
  await openMine(page);
  const dialog = await openInvite(page);
  await chooseOption(dialog, '#visitorFormPlace', { value: `unit:${unit201.id}` });
  await dialog.locator('#visitorFormLastName').fill('بدون کد');
  const sent = await saved(page, dialog, 'MyAdd');
  await gone(dialog);
  const row = gridRow(page, 'بدون کد');
  await row.waitFor();
  await page.waitForTimeout(500);
  check('without the method «کد QR» an invitation has no code', sent.answer.status === 2 && await qrDialog(page).count() === 0 && await buttonCount(row, vf.qrTitle) === 0 && await buttonCount(row, vf.cancelTitle) === 1, JSON.stringify(sent));
}, asResident);

/** Four browsers at a time. */
const runAll = (list) => Promise.all(Array.from({ length: 4 }, async () => {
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
