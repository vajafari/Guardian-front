// Live check of reservations and memberships between buildings: a hall of the common building is used by the people of a unit in a tower.
// - the manager's forms: every shared space is offered with its building, the unit is chosen on the grid of all buildings and stays when
//   the space changes, and a refusal of the server is named (39108 / 39203 not a resident of the unit, 39023 no common accounting entity);
// - the resident's forms: the spaces of the buildings of his user group and of no other, his own units with their building;
// - en (dark), ar and a 390 px window.
// A reservation or a membership cannot be deleted again, so a save that the form sends correctly is answered here and does not reach the
// server. GUARDIAN_UI_REAL_RSV=1 lets the saves through and checks what is stored; the test data then stays, so only on a throw-away database.
// Test data: access-world.mjs (made and deleted through the API).
// Needs GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD (admin), optional GUARDIAN_UI_URL / GUARDIAN_API_URL. The resident's part runs with
// GUARDIAN_UI_RESIDENT_USER / GUARDIAN_UI_RESIDENT_PASSWORD: a user of a group «only self» with the menus «رزروهای من» and «عضویت‌های من»;
// the check changes the buildings of that group and puts them back.
// node tools/ui-check/rsv-buildings.mjs
import { BASE_URL, openSession } from './session.mjs';
import { createResults, createWorld, filterGrid, fitsSideways, locales, PRINCIPAL_ROLE, RENT_CONTRACT, sameIds, signIn } from './access-world.mjs';
import { choosePeople, pickerDialog } from './person-picker-helpers.mjs';
import { chooseOption, openSelect, selectedLabel, waitForOptions } from './searchable-select.mjs';

const dates = await import(new URL('../../src/utils/dateTime.ts', import.meta.url));
const REAL = process.env.GUARDIAN_UI_REAL_RSV === '1';
const RESIDENT = { user: process.env.GUARDIAN_UI_RESIDENT_USER, password: process.env.GUARDIAN_UI_RESIDENT_PASSWORD };
const NATURE_COMMON = 2;
const HALL_TYPE = 7;
const COHABITANT_ROLE = 22;
const CONFIRMED = 2;
const PLAN = 'یک ماهه';
const { check, section, finish } = createResults();
const world = await createWorld(REAL ? `Rsv${Date.now() % 1_000_000}` : 'Rsv');
const { api, prefix, isoDay } = world;
const HALL = `${prefix} سالن اجتماعات`;
const DAY = isoDay(1);

/** The options of a drop-down with the building under each title. */
async function optionsWithBuilding(dialog, field) {
  const list = await openSelect(dialog, field);
  const options = await list.locator('[role=option]:not([data-value=""])').evaluateAll((items) => items.map((item) => {
    const [label, building] = [...item.querySelectorAll('span > span')].map((line) => line.textContent.trim());
    return { value: item.dataset.value, label, building };
  }));
  await dialog.page().keyboard.press('Escape');
  await list.waitFor({ state: 'detached' });
  return options;
}
const buildingOf = (options, value) => options.find((option) => option.value === value)?.building;

/** Chooses a unit on the grid by its building and number; returns how many units the building has there. */
async function chooseUnit(page, t, dialog, field, title, { buildingTitle, number }) {
  const loaded = page.waitForResponse((response) => response.url().includes('/BuildingUnit/GridView'));
  await dialog.locator(field).click();
  await loaded;
  const picker = pickerDialog(page, title);
  await picker.waitFor();
  await filterGrid(page, t, t.buildingUnits.fields.building, buildingTitle, '/BuildingUnit/GridView');
  const shown = await picker.locator('tr.grid-view-row').count();
  await picker.locator('tr.grid-view-row').filter({ has: page.locator('td', { hasText: new RegExp(`^\\s*(${number}|${dates.formatDigits(number, 'fa')})\\s*$`) }) }).locator('input[type=radio]').check();
  await picker.getByRole('button', { name: t.common.confirmTitle, exact: true }).click();
  await picker.waitFor({ state: 'detached' });
  return shown;
}
const unitText = async (dialog, field) => (await dialog.locator(`${field}Summary`).innerText()).replace(/\s+/g, ' ').trim();

/** Sends the form and returns the request's body with the server's status. */
async function submit(page, dialog, path) {
  const answered = page.waitForResponse((response) => response.url().includes(path) && response.request().method() === 'POST');
  await dialog.locator('button[type=submit]').click();
  const response = await answered;
  return { status: response.status(), body: response.request().postDataJSON() };
}
/** The next saves on this path are answered here with these data, as the server answers a correct one. */
const acceptSaves = (page, path, data) => (REAL ? null : page.route(`**${path}`, (route) => route.fulfill({
  status: 200, contentType: 'application/json', body: JSON.stringify(data),
})));
const refuseSaves = (page, path, errorCode) => page.route(`**${path}`, (route) => route.fulfill({
  status: 500, contentType: 'application/json', body: JSON.stringify({ errorCodes: [errorCode], additionalInfo: null, stackTrace: null }),
}));

/** Chooses the first free slot of the day; returns how many slots the day has. */
async function chooseSlot(dialog, t) {
  const slots = dialog.getByRole('group', { name: t.reservations.fields.slots, exact: true }).locator('button');
  await slots.first().waitFor();
  const count = await slots.count();
  await dialog.getByRole('group', { name: t.reservations.fields.slots, exact: true }).locator(`button:not([title="${t.reservations.slotTaken}"])`).first().click();
  return count;
}
async function openForm(page, path, t, addButton, field) {
  await page.goto(`${BASE_URL}${path}`, { waitUntil: 'commit' });
  await page.getByRole('button', { name: addButton, exact: true }).click();
  const dialog = page.getByRole('dialog').filter({ has: page.locator(field) });
  await dialog.waitFor();
  return dialog;
}

const resident = RESIDENT.user ? await signIn(RESIDENT.user, RESIDENT.password) : null;
const residentUser = resident && (await resident('/api/core/Account/GetCurrentUser')).user;
const group = residentUser && await api(`/api/core/UserGroup/GetById?Id=${residentUser.userGroupId}&E=1&S=1&C=1&M=1&Ga=1`);
/** The buildings of the resident's group; everything else of the group stays as it is. */
const setGroupBuildings = (buildingIds) => api('/api/core/UserGroup/Save', {
  id: group.id, title: group.title, accessType: group.accessType, maxConcurrentSessions: group.maxConcurrentSessions, cidrPrefix: group.cidrPrefix, cidrPrefixLength: group.cidrPrefixLength,
  userGroupBuildings: buildingIds.map((buildingId) => ({ userGroupId: group.id, buildingId })),
  userGroupPersons: group.userGroupPersons, userGroupContractors: group.userGroupContractors, userGroupMenus: group.userGroupMenus, userGroupAccesses: group.userGroupAccesses,
});

try {
  // ---------- test data: a hall in the tower and one with the same title in the common building; a unit of the tower with two residents ----------
  const common = await world.addBuilding('مشاع');
  const addHall = async (spaceNumber, buildingId) => {
    await world.addSpace(HALL_TYPE, NATURE_COMMON, spaceNumber, 'سالن اجتماعات', { buildingId, isReservable: true, isMembershipEnabled: true });
    const { id } = await world.spaceOf(spaceNumber, buildingId);
    await world.addSpaceCalendar(id, `تقویم ${spaceNumber}`, [{ startTime: 600, endTime: 1159, audience: 3, purpose: 2 }, { startTime: 1200, endTime: 2200, audience: 3, purpose: 1 }]);
    await api('/api/rsv/ReservationSetting/Save', {
      buildingSpaceId: id, slotType: 1, slotLengthInMinutes: 60, minSlotCount: 1, maxSlotCount: 3, slotPrice: 0, cancelDeadlineInHours: 1, earlyEntryInMinutes: 0, isApprovalRequired: false,
    });
    await api('/api/rsv/MembershipSetting/Save', {
      buildingSpaceId: id, isApprovalRequired: false, membershipPlans: [{ title: PLAN, durationValue: 1, durationUnit: 2, price: 0, isActive: true }],
    });
    return id;
  };
  const towerHall = await addHall('H1', world.buildingId);
  const commonHall = await addHall('H2', common.id);
  const unit = await world.unitOf(101);
  const inTower = { buildingTitle: world.buildingTitle, number: 101 };
  const principal = residentUser ? { id: residentUser.personId, firstName: residentUser.firstName, lastName: residentUser.lastName } : world.people[0];
  const [companion, stranger] = world.people.filter((person) => !sameIds([person.id], [principal.id]));
  const named = (person) => ({ first: person.firstName, last: person.lastName });
  await api('/api/core/Contract/AggregateSave', {
    title: `${prefix} اجاره`, contractNumber: `PW-${Date.now()}`, contractType: RENT_CONTRACT, buildingUnitId: unit.id, startDate: isoDay(-30), endDate: isoDay(300),
    contractPersons: [{ personId: principal.id, personRole: PRINCIPAL_ROLE }, { personId: companion.id, personRole: COHABITANT_ROLE }],
  });
  const stored = async (kind) => (await api(`/api/rsv/${kind}/Search`, { filter: { buildingSpaceIds: [commonHall] } }));

  const t = locales.fa;
  const r = t.reservations;
  const m = t.memberships;
  const { page, shot, close } = await openSession();
  page.setDefaultTimeout(12000);
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));

  await section('a reservation of the manager', async () => {
    const path = '/api/rsv/Reservation/Add';
    const dialog = await openForm(page, '/reservations', t, r.addButton, '#reservationSpace');
    await waitForOptions(dialog, '#reservationSpace', 2);
    const halls = (await optionsWithBuilding(dialog, '#reservationSpace')).filter(({ label }) => label === HALL);
    check('two halls with one title are told apart by their building', halls.length === 2 && buildingOf(halls, towerHall) === world.buildingTitle && buildingOf(halls, commonHall) === common.title, JSON.stringify(halls));
    await chooseOption(dialog, '#reservationSpace', { value: commonHall });
    const rows = await chooseUnit(page, t, dialog, '#reservationUnit', r.fields.unit, inTower);
    check('the unit grid offers the units of the other building too', rows === 2, String(rows));
    const chosen = await unitText(dialog, '#reservationUnit');
    check('the chosen unit names its building', /101|۱۰۱/.test(chosen) && chosen.includes(world.buildingTitle), chosen);
    await chooseOption(dialog, '#reservationSpace', { value: towerHall });
    await chooseOption(dialog, '#reservationSpace', { value: commonHall });
    check('another space does not clear the unit', await unitText(dialog, '#reservationUnit') === chosen);
    await dialog.locator('#reservationDate').fill(dates.formatIsoDate(DAY, 'fa'));
    check('the hours of the hall', await chooseSlot(dialog, t) === 6);

    await choosePeople(page, t, dialog.locator('#reservationReserver'), r.fields.reserver, [named(stranger)]);
    let sent = await submit(page, dialog, path);
    await dialog.getByText(r.errors['reserver-not-resident'], { exact: true }).waitFor();
    check('the server refuses somebody who does not live in the unit, and the form says so (39108)', sent.status !== 200 && await dialog.isVisible());
    await shot('rsv-buildings-refused-fa');

    await choosePeople(page, t, dialog.locator('#reservationReserver'), r.fields.reserver, [named(principal)]);
    await refuseSaves(page, path, 39023);
    await submit(page, dialog, path);
    await dialog.getByText(r.errors['unit-not-in-accounting-entity'], { exact: true }).waitFor();
    check('a hall with a price and a unit outside its accounting entity: the reason is named (39023)', true);
    await page.unroute(`**${path}`);

    await choosePeople(page, t, dialog.locator('#reservationCompanions'), r.fields.companions, [named(companion)]);
    await shot('rsv-buildings-reservation-fa');
    await acceptSaves(page, path, []);
    sent = await submit(page, dialog, path);
    await dialog.waitFor({ state: 'detached' });
    check('the hall of the common building is reserved for the unit of the tower', sent.status === 200 && sameIds([sent.body.buildingSpaceId], [commonHall]) && sameIds([sent.body.buildingUnitId], [unit.id])
      && sameIds([sent.body.reserverPersonId], [principal.id]) && sameIds(sent.body.personIds, [companion.id]) && sent.body.slotCount === 1 && Boolean(sent.body.startDateTime), JSON.stringify(sent.body));
    if (REAL) {
      const [row] = await stored('Reservation');
      check('stored: confirmed, with the unit of the tower', row?.status === CONFIRMED && sameIds([row.buildingUnitId], [unit.id]), JSON.stringify(row));
      await page.locator('tbody tr', { hasText: HALL }).first().waitFor();
      await shot('rsv-buildings-reservations-page-fa');
    }
    await page.unroute(`**${path}`);
  });

  await section('a membership of the manager', async () => {
    const path = '/api/rsv/Membership/Add';
    const dialog = await openForm(page, '/memberships', t, m.addButton, '#membershipSpace');
    await waitForOptions(dialog, '#membershipSpace', 2);
    const halls = (await optionsWithBuilding(dialog, '#membershipSpace')).filter(({ label }) => label === HALL);
    check('membership: both halls with their building', halls.length === 2 && buildingOf(halls, towerHall) === world.buildingTitle && buildingOf(halls, commonHall) === common.title, JSON.stringify(halls));
    await chooseUnit(page, t, dialog, '#membershipUnit', m.fields.unit, inTower);
    const chosen = await unitText(dialog, '#membershipUnit');
    await chooseOption(dialog, '#membershipSpace', { value: towerHall });
    await chooseOption(dialog, '#membershipSpace', { value: commonHall });
    check('membership: the unit may be chosen first and stays when the space changes', chosen.includes(world.buildingTitle) && await unitText(dialog, '#membershipUnit') === chosen, chosen);
    await waitForOptions(dialog, '#membershipPlan', 1);
    await chooseOption(dialog, '#membershipPlan', { label: PLAN });
    await dialog.locator('#membershipStartDate').fill(dates.formatIsoDate(DAY, 'fa'));

    await choosePeople(page, t, dialog.locator('#membershipPerson'), m.fields.person, [named(stranger)]);
    // The form asks for the warning of the contract end before the save, and the server refuses there with the error of the save.
    let sent = await submit(page, dialog, '/api/rsv/Membership/ContractEndWarning');
    await dialog.getByText(m.errors['person-not-resident'], { exact: true }).waitFor();
    check('membership: somebody who does not live in the unit is refused by name (39203)', sent.status !== 200 && await dialog.isVisible());

    await choosePeople(page, t, dialog.locator('#membershipPerson'), m.fields.person, [named(companion)]);
    await refuseSaves(page, path, 39023);
    await submit(page, dialog, path);
    await dialog.getByText(m.errors['unit-not-in-accounting-entity'], { exact: true }).waitFor();
    check('membership: a plan with a price and a unit outside the accounting entity: the reason is named (39023)', true);
    await page.unroute(`**${path}`);
    await shot('rsv-buildings-membership-fa');

    await acceptSaves(page, path, []);
    sent = await submit(page, dialog, path);
    await dialog.waitFor({ state: 'detached' });
    check('membership: a resident of the tower joins the hall of the common building', sent.status === 200 && sameIds([sent.body.buildingSpaceId], [commonHall]) && sameIds([sent.body.buildingUnitId], [unit.id])
      && sameIds([sent.body.personId], [companion.id]) && sent.body.startDate.startsWith(DAY), JSON.stringify(sent.body));
    if (REAL) {
      const [row] = await stored('Membership');
      check('membership stored: confirmed, with the unit of the tower', row?.status === CONFIRMED && sameIds([row.buildingUnitId], [unit.id]), JSON.stringify(row));
    }
    await page.unroute(`**${path}`);
  });
  check('no error in the pages of the manager', pageErrors.length === 0, pageErrors.join(' | '));
  await close();

  // ---------- the resident ----------
  if (resident) {
    await setGroupBuildings([common.id]);
    const session = await openSession(RESIDENT);
    const own = session.page;
    own.setDefaultTimeout(12000);
    const ownErrors = [];
    own.on('pageerror', (error) => ownErrors.push(error.message));
    const reservationForm = () => openForm(own, '/my-reservations', t, t.myReservations.addButton, '#myReservationSpace');
    const membershipForm = () => openForm(own, '/my-memberships', t, t.myMemberships.addButton, '#myMembershipSpace');

    await section('a reservation of the resident', async () => {
      const path = '/api/rsv/Reservation/MyAdd';
      let dialog = await reservationForm();
      await waitForOptions(dialog, '#myReservationSpace', 1);
      const spaces = await optionsWithBuilding(dialog, '#myReservationSpace');
      check('resident: only the hall of the common building, the building of his group', spaces.length === 1 && spaces[0].value === commonHall && spaces[0].building === common.title, JSON.stringify(spaces));
      const units = await optionsWithBuilding(dialog, '#myReservationUnit');
      const [ownUnit] = units.filter(({ building }) => building === world.buildingTitle);
      check('resident: his unit is offered with its own building', Boolean(ownUnit) && /101|۱۰۱/.test(ownUnit.label), JSON.stringify(units));
      await chooseOption(dialog, '#myReservationSpace', { value: commonHall });
      await dialog.locator('#myReservationDate').fill(dates.formatIsoDate(DAY, 'fa'));
      check('resident: the hours of the hall', await chooseSlot(dialog, t) === 6);
      await chooseOption(dialog, '#myReservationUnit', { value: ownUnit.value });
      await session.shot('rsv-buildings-resident-reservation-fa');
      await acceptSaves(own, path, { status: CONFIRMED });
      const sent = await submit(own, dialog, path);
      await dialog.waitFor({ state: 'detached' });
      check('resident: the reservation is sent with the unit of the tower', sent.status === 200 && sameIds([sent.body.buildingSpaceId], [commonHall]) && sameIds([sent.body.buildingUnitId], [unit.id]), JSON.stringify(sent.body));
      check('resident: and confirmed', await own.getByText(t.myReservations.confirmed, { exact: true }).isVisible());
      if (REAL) {
        await own.locator('tbody tr', { hasText: HALL }).first().waitFor();
        await session.shot('rsv-buildings-resident-page-fa');
      }
      await own.unroute(`**${path}`);

      await setGroupBuildings([common.id, world.buildingId]);
      dialog = await reservationForm();
      await waitForOptions(dialog, '#myReservationSpace', 2);
      const both = await optionsWithBuilding(dialog, '#myReservationSpace');
      check('resident: a building added to the group brings its hall', sameIds(both.map(({ value }) => value), [towerHall, commonHall]) && buildingOf(both, towerHall) === world.buildingTitle, JSON.stringify(both));

      await setGroupBuildings([]);
      const answered = own.waitForResponse((response) => response.url().includes('/Reservation/MySpaces'));
      dialog = await reservationForm();
      await answered;
      await waitForOptions(dialog, '#myReservationUnit', 1);
      check('resident: a group without a building sees no space, although he has a unit', await dialog.locator('#myReservationSpace').getAttribute('data-option-count') === '0');
      await setGroupBuildings([common.id]);
    });

    await section('a membership of the resident', async () => {
      const path = '/api/rsv/Membership/MyAdd';
      const dialog = await membershipForm();
      await waitForOptions(dialog, '#myMembershipSpace', 1);
      const spaces = await optionsWithBuilding(dialog, '#myMembershipSpace');
      check('resident membership: only the hall of the common building', spaces.length === 1 && spaces[0].value === commonHall && spaces[0].building === common.title, JSON.stringify(spaces));
      const [ownUnit] = (await optionsWithBuilding(dialog, '#myMembershipUnit')).filter(({ building }) => building === world.buildingTitle);
      await chooseOption(dialog, '#myMembershipSpace', { value: commonHall });
      await chooseOption(dialog, '#myMembershipPlan', { label: PLAN });
      await chooseOption(dialog, '#myMembershipUnit', { value: ownUnit.value });
      await chooseOption(dialog, '#myMembershipPerson', { value: principal.id });
      check('resident membership: the people of his contract', (await selectedLabel(dialog, '#myMembershipPerson')).includes(principal.lastName));
      await dialog.locator('#myMembershipStartDate').fill(dates.formatIsoDate(DAY, 'fa'));
      await session.shot('rsv-buildings-resident-membership-fa');
      await acceptSaves(own, path, { status: CONFIRMED });
      const sent = await submit(own, dialog, path);
      await dialog.waitFor({ state: 'detached' });
      check('resident membership: sent with the unit of the tower', sent.status === 200 && sameIds([sent.body.buildingSpaceId], [commonHall]) && sameIds([sent.body.buildingUnitId], [unit.id])
        && sameIds([sent.body.personId], [principal.id]), JSON.stringify(sent.body));
      check('resident membership: and confirmed', await own.getByText(t.myMemberships.confirmed, { exact: true }).isVisible());
      await own.unroute(`**${path}`);
    });
    check('no error in the pages of the resident', ownErrors.length === 0, ownErrors.join(' | '));
    await session.close();
  }

  // ---------- other languages, dark, narrow ----------
  for (const [language, locale, colorScheme, width] of [['en', 'en-US', 'dark', 1440], ['ar', 'ar-SA', 'light', 1440], ['fa', 'fa-IR', 'light', 390]]) {
    const name = `${language}${width < 1000 ? ` ${width} px` : ''}`;
    await section(name, async () => {
      const text = locales[language];
      const session = await openSession({ locale, colorScheme });
      try {
        session.page.setDefaultTimeout(12000);
        await session.page.addInitScript((lng) => localStorage.setItem('guardian.language', lng), language);
        await session.page.setViewportSize({ width, height: 900 });
        const dialog = await openForm(session.page, '/reservations', text, text.reservations.addButton, '#reservationSpace');
        await waitForOptions(dialog, '#reservationSpace', 2);
        await chooseOption(dialog, '#reservationSpace', { value: commonHall });
        await chooseUnit(session.page, text, dialog, '#reservationUnit', text.reservations.fields.unit, inTower);
        check(`${name}: the unit names its building and nothing scrolls sideways`, (await unitText(dialog, '#reservationUnit')).includes(world.buildingTitle) && await fitsSideways(dialog));
        await session.shot(`rsv-buildings-${language}${width < 1000 ? '-narrow' : ''}`);
      } finally {
        await session.close();
      }
    });
  }
} finally {
  if (group) {
    await setGroupBuildings(group.userGroupBuildings.map(({ buildingId }) => buildingId));
    const now = await api(`/api/core/UserGroup/GetById?Id=${group.id}&S=1&M=1`);
    check('the group of the resident has its own buildings and menus again', sameIds(now.userGroupBuildings.map(({ buildingId }) => buildingId), group.userGroupBuildings.map(({ buildingId }) => buildingId))
      && now.userGroupMenus.length === group.userGroupMenus.length);
  }
  if (!REAL) await world.cleanup();
}
finish();
