// Live check of the warning of a membership that goes on after the contract of the member ends (the manager's form and the resident's):
// - the first save only shows the warning, with the two days and «nothing is refunded» for a plan with a price; saving again saves it;
// - a changed plan takes the warning away, another description does not; a membership within the contract is saved at once;
// - a plan of sessions, which has no end day; a refusal of the server; en (dark), ar and a 390 px window.
// A membership cannot be deleted again, so the save itself is answered here; the question before it reaches the server.
// Test data: access-world.mjs (made and deleted through the API).
// Needs GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD (admin), optional GUARDIAN_UI_URL / GUARDIAN_API_URL. The resident's part runs with
// GUARDIAN_UI_RESIDENT_USER / GUARDIAN_UI_RESIDENT_PASSWORD, as in rsv-buildings.mjs; it changes the buildings of his group and puts them back.
// node tools/ui-check/membership-contract-end.mjs
import { BASE_URL, browserPart } from './session.mjs';
import { createResults, createWorld, fill, filterGrid, fitsSideways, locales, PRINCIPAL_ROLE, RENT_CONTRACT, sameIds, signIn } from './access-world.mjs';
import { choosePeople, pickerDialog } from './person-picker-helpers.mjs';
import { chooseOption, waitForOptions } from './searchable-select.mjs';

const dates = await import(new URL('../../src/utils/dateTime.ts', import.meta.url));
const RESIDENT = { user: process.env.GUARDIAN_UI_RESIDENT_USER, password: process.env.GUARDIAN_UI_RESIDENT_PASSWORD };
const MONTH = 'یک ماهه';
const YEAR = 'یک ساله';
const PAID = 'یک ساله پولی';
const SESSIONS = 'ده جلسه';
const QUESTION = '/Membership/ContractEndWarning';
const ADD = '/api/rsv/Membership/Add';
const results = createResults();
const { check } = results;
const world = await createWorld('CeWarn');
const { api, prefix, isoDay } = world;
const CONTRACT_END = isoDay(60);

const resident = RESIDENT.user ? await signIn(RESIDENT.user, RESIDENT.password) : null;
const residentUser = resident && (await resident('/api/core/Account/GetCurrentUser')).user;
const group = residentUser && await api(`/api/core/UserGroup/GetById?Id=${residentUser.userGroupId}&E=1&S=1&C=1&M=1&Ga=1`);
const setGroupBuildings = (buildingIds) => api('/api/core/UserGroup/Save', {
  id: group.id, title: group.title, accessType: group.accessType, maxConcurrentSessions: group.maxConcurrentSessions, cidrPrefix: group.cidrPrefix, cidrPrefixLength: group.cidrPrefixLength,
  userGroupBuildings: buildingIds.map((buildingId) => ({ userGroupId: group.id, buildingId })),
  userGroupPersons: group.userGroupPersons, userGroupContractors: group.userGroupContractors, userGroupMenus: group.userGroupMenus, userGroupAccesses: group.userGroupAccesses,
});

/** Opens the form and fills everything but the plan. */
async function openFilled(page, t, isResident, person, unitId, gymId) {
  const key = isResident ? 'myMembership' : 'membership';
  await page.goto(`${BASE_URL}${isResident ? '/my-memberships' : '/memberships'}`, { waitUntil: 'commit' });
  await page.getByRole('button', { name: (isResident ? t.myMemberships : t.memberships).addButton, exact: true }).click();
  const dialog = page.getByRole('dialog').filter({ has: page.locator(`#${key}Space`) });
  await dialog.waitFor();
  await waitForOptions(dialog, `#${key}Space`, 1);
  await chooseOption(dialog, `#${key}Space`, { value: gymId });
  await waitForOptions(dialog, `#${key}Plan`, 4);
  if (isResident) {
    await chooseOption(dialog, '#myMembershipUnit', { value: unitId });
    await chooseOption(dialog, '#myMembershipPerson', { value: person.id });
  } else {
    await choosePeople(page, t, dialog.locator('#membershipPerson'), t.memberships.fields.person, [{ first: person.firstName, last: person.lastName }]);
    const loaded = page.waitForResponse((response) => response.url().includes('/BuildingUnit/GridView'));
    await dialog.locator('#membershipUnit').click();
    await loaded;
    const picker = pickerDialog(page, t.memberships.fields.unit);
    await filterGrid(page, t, t.buildingUnits.fields.building, world.buildingTitle, '/BuildingUnit/GridView');
    await picker.locator('tr.grid-view-row').filter({ has: page.locator('td', { hasText: /^\s*(101|۱۰۱|١٠١)\s*$/ }) }).locator('input[type=radio]').check();
    await picker.getByRole('button', { name: t.common.confirmTitle, exact: true }).click();
    await picker.waitFor({ state: 'detached' });
  }
  return { dialog, key, plan: (label) => chooseOption(dialog, `#${key}Plan`, { label }) };
}
/** Answers the saves here and keeps what was sent. */
async function catchSaves(page, path, data) {
  const sent = [];
  await page.route(`**${path}`, (route) => { sent.push(route.request().postDataJSON()); return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(data) }); });
  return sent;
}
async function ask(page, dialog, question = QUESTION) {
  const answered = page.waitForResponse((response) => response.url().includes(question) && response.request().method() === 'POST');
  await dialog.locator('button[type=submit]').click();
  return (await answered).json();
}
const textOf = async (locator) => (await locator.innerText()).replace(/[\u2066-\u2069\u200e\u200f]/g, '');

try {
  await world.addSpace(7, 2, 'CE1', 'سالن ورزش', { isMembershipEnabled: true, accessLevelId: world.residents.id, countingIoType: 1, buildingSpaceCountingDoors: [{ doorId: world.lobby.id }] });
  const gym = await world.spaceOf('CE1');
  const plans = [{ title: MONTH, durationValue: 1, durationUnit: 2 }, { title: YEAR, durationValue: 12, durationUnit: 2 }, { title: PAID, durationValue: 12, durationUnit: 2 }, { title: SESSIONS, trafficCount: 10 }];
  await api('/api/rsv/MembershipSetting/Save', { buildingSpaceId: gym.id, isApprovalRequired: false, membershipPlans: plans.map((plan) => ({ price: 0, isActive: true, ...plan })) });
  const unit = await world.unitOf(101);
  const principal = residentUser ? { id: residentUser.personId, firstName: residentUser.firstName, lastName: residentUser.lastName } : world.people[0];
  const stranger = world.people.find((person) => !sameIds([person.id], [principal.id]));
  await api('/api/core/Contract/AggregateSave', {
    title: `${prefix} اجاره`, contractNumber: `PW-${Date.now()}`, contractType: RENT_CONTRACT, buildingUnitId: unit.id, startDate: isoDay(-30), endDate: CONTRACT_END,
    contractPersons: [{ personId: principal.id, personRole: PRINCIPAL_ROLE }],
  });
  if (resident) await setGroupBuildings([world.buildingId]);
  /** A price needs an accounting entity; the form only reads it, so it is added to the answer that carries the plans. */
  const withPrice = (page) => page.route(/\/MembershipSetting\/GetByBuildingSpaceId|\/Membership\/MySpaces/, async (route) => {
    const response = await route.fetch();
    return route.fulfill({ response, body: (await response.text()).replace(new RegExp(`("title":"${PAID}".*?"price":)0(\\.0+)?`), '$15000') });
  });
  const longer = (t, language, end) => fill(t.memberships.contractEndWarning.longer, { contractEnd: dates.formatIsoDate(CONTRACT_END, language), membershipEnd: dates.formatIsoDate(end, language) });

  const parts = [
    browserPart(results, 'the form of the manager', async ({ page, shot }) => {
      const t = locales.fa; const m = t.memberships; const w = m.contractEndWarning;
      await withPrice(page);
      const sent = await catchSaves(page, ADD, []);
      const { dialog, plan } = await openFilled(page, t, false, principal, unit.id, gym.id);
      const save = dialog.locator('button[type=submit]');
      await dialog.locator('#membershipStartDate').fill(dates.formatIsoDate(isoDay(0), 'fa'));
      await plan(YEAR);
      let answer = await ask(page, dialog);
      await dialog.getByText(longer(t, 'fa', answer.membershipEndDate)).waitFor();
      const text = await textOf(dialog);
      check('the warning has both days, and without a price no word about money', text.includes(w.closed) && !text.includes(w.closedWithoutRefund) && answer.contractEndDate === CONTRACT_END, text);
      check('nothing is saved yet, and the button says what the next click does', sent.length === 0 && (await save.innerText()).trim() === m.saveWithWarning);
      await shot('membership-contract-end-fa');
      await dialog.locator('#membershipDescription').fill('توضیح');
      check('another description keeps the warning', await dialog.getByText(w.closed, { exact: true }).isVisible());
      await plan(PAID);
      await dialog.getByText(w.closed, { exact: true }).waitFor({ state: 'detached' });
      check('another plan takes the warning away', (await save.innerText()).trim() === m.save);
      await ask(page, dialog);
      await dialog.getByText(w.closedWithoutRefund, { exact: true }).waitFor();
      check('a plan with a price: nothing is refunded', sent.length === 0);
      await shot('membership-contract-end-paid-fa');
      await plan(SESSIONS);
      answer = await ask(page, dialog);
      await dialog.getByText(fill(w.withoutEnd, { contractEnd: dates.formatIsoDate(CONTRACT_END, 'fa') }), { exact: true }).waitFor();
      check('a plan of sessions has no end day', answer.membershipEndDate === null && sent.length === 0);
      await save.click();
      await dialog.waitFor({ state: 'detached' });
      check('the second click saves it, once', sent.length === 1 && sent[0].description === 'توضیح' && sameIds([sent[0].personId], [principal.id]), JSON.stringify(sent));
    }),
    browserPart(results, 'within the contract, and a refusal', async ({ page, apiLog }) => {
      const t = locales.fa; const m = t.memberships;
      const sent = await catchSaves(page, ADD, []);
      let form = await openFilled(page, t, false, principal, unit.id, gym.id);
      await form.dialog.locator('#membershipStartDate').fill(dates.formatIsoDate(isoDay(0), 'fa'));
      await form.plan(MONTH);
      await form.dialog.locator('button[type=submit]').click();
      await form.dialog.waitFor({ state: 'detached' });
      check('a month within the contract is saved with one click', sent.length === 1 && apiLog.some(({ url }) => url.includes(QUESTION)), JSON.stringify(sent));
      form = await openFilled(page, t, false, stranger, unit.id, gym.id);
      await form.dialog.locator('#membershipStartDate').fill(dates.formatIsoDate(isoDay(0), 'fa'));
      await form.plan(YEAR);
      await ask(page, form.dialog);
      await form.dialog.getByText(m.errors['person-not-resident'], { exact: true }).waitFor();
      check('somebody who does not live there is refused before the save, with the message of the save', sent.length === 1 && (await form.dialog.locator('button[type=submit]').innerText()).trim() === m.save);
    }),
    ...(resident ? [browserPart(results, 'the form of the resident', async ({ page, shot }) => {
      const t = locales.fa; const m = t.memberships; const w = m.contractEndWarning;
      await withPrice(page);
      const sent = await catchSaves(page, '/api/rsv/Membership/MyAdd', { status: 2 });
      const { dialog, plan } = await openFilled(page, t, true, principal, (await resident('/api/core/Contract/MySearch')).find((row) => sameIds([row.buildingUnitId], [unit.id])).id, gym.id);
      await dialog.locator('#myMembershipStartDate').fill(dates.formatIsoDate(isoDay(0), 'fa'));
      await plan(PAID);
      const answer = await ask(page, dialog, '/Membership/MyContractEndWarning');
      await dialog.getByText(longer(t, 'fa', answer.membershipEndDate)).waitFor();
      check('resident: the same warning, with the money', await dialog.getByText(w.closedWithoutRefund, { exact: true }).isVisible() && sent.length === 0);
      await shot('membership-contract-end-resident-fa');
      await dialog.getByRole('button', { name: m.saveWithWarning, exact: true }).click();
      await dialog.waitFor({ state: 'detached' });
      check('resident: the second click sends the request', sent.length === 1 && await page.getByText(t.myMemberships.confirmed, { exact: true }).isVisible(), JSON.stringify(sent));
    }, RESIDENT)] : []),
  ];
  await Promise.all(parts);
  await Promise.all([['en', 'en-US', 'dark', 1440], ['ar', 'ar-SA', 'light', 1440], ['fa', 'fa-IR', 'light', 390]].map(([language, locale, colorScheme, width]) =>
    browserPart(results, `${language} ${width}`, async ({ page, shot }) => {
      const t = locales[language];
      const { dialog, plan } = await openFilled(page, t, false, principal, unit.id, gym.id);
      await dialog.locator('#membershipStartDate').fill(dates.formatIsoDate(isoDay(0), language));
      await plan(YEAR);
      const answer = await ask(page, dialog);
      await dialog.getByText(longer(t, language, answer.membershipEndDate)).waitFor();
      check(`${language} ${width}: the days are in the calendar of the language and nothing scrolls sideways`, await fitsSideways(dialog));
      await shot(`membership-contract-end-${language}-${width}`);
    }, { locale, colorScheme, language, width })));
} finally {
  if (group) await setGroupBuildings(group.userGroupBuildings.map(({ buildingId }) => buildingId));
  await world.cleanup();
}
results.finish();
