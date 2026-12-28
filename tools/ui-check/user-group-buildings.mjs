// Live check of the buildings of a user group: a group sees exactly the buildings chosen in its form (there is no list of areas).
// - which lists each access type has: admin none, «only self» the buildings with a hint and no persons, «all buildings» neither,
//   «some buildings and persons» both;
// - an «only self» group with the common building is added, opened and changed to every other type; what is sent and what is stored;
// - «some buildings and persons» without a building and a person is refused, «only self» without a building is not;
// - en (dark), ar and a 390 px window.
// Test data: two buildings and the groups «PW GroupBuildings …» (made and deleted through the API); the first active person of the database.
// Needs GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD (admin), optional GUARDIAN_UI_URL / GUARDIAN_API_URL.
// node tools/ui-check/user-group-buildings.mjs
import { BASE_URL, openSession } from './session.mjs';
import { createResults, fill, fitsSideways, locales, sameIds, signIn } from './access-world.mjs';
import { choosePeople } from './person-picker-helpers.mjs';
import { chooseOption, selectedValue } from './searchable-select.mjs';

const { check, section, finish } = createResults();
const api = await signIn();
const PREFIX = 'PW GroupBuildings';
const GROUP = `${PREFIX} ساکنان`;
const TOWER = `${PREFIX} برج`;
const COMMON = `${PREFIX} مشاع`;
const [ADMIN, ONLY_SELF, ALL_BUILDINGS, SOME_BUILDINGS] = ['1', '2', '3', '4'];
const BUILDINGS = '#userGroupBuildings';
const PERSONS = '#userGroupPersons';
const NO_ID = '00000000-0000-0000-0000-000000000000';

const ownGroups = async () => (await api('/api/core/UserGroup/GetAll')).filter((group) => group.title.startsWith(PREFIX));
const ownBuildings = async () => (await api('/api/core/Building/Search', { filter: {} })).filter((building) => building.title.startsWith(PREFIX));
const stored = async (title) => {
  const { id } = (await ownGroups()).find((group) => group.title === title);
  const group = await api(`/api/core/UserGroup/GetById?Id=${id}&E=1&S=1&C=1&M=1&Ga=1`);
  return { ...group, buildingIds: group.userGroupBuildings.map((row) => row.buildingId), personIds: group.userGroupPersons.map((row) => row.personId) };
};
async function cleanup() {
  for (const { id, title } of await ownGroups()) {
    // A group that still has buildings, persons or menus is not deleted.
    await api('/api/core/UserGroup/Save', {
      id, title, accessType: Number(ALL_BUILDINGS), maxConcurrentSessions: 1, userGroupBuildings: [], userGroupPersons: [], userGroupContractors: [], userGroupMenus: [], userGroupAccesses: [],
    });
    await api(`/api/core/UserGroup/Delete/${id}`, {});
  }
  for (const { id } of await ownBuildings()) await api(`/api/core/Building/Delete/${id}`, {});
}

async function openGroups(page, t) {
  await page.goto(`${BASE_URL}/user-groups`, { waitUntil: 'commit' });
  await page.getByRole('button', { name: t.userGroups.addButton, exact: true }).waitFor();
}
/** The form of a new group with its lists read. */
async function openAdd(page, t) {
  await openGroups(page, t);
  await page.getByRole('button', { name: t.userGroups.addButton, exact: true }).click();
  const dialog = page.getByRole('dialog', { name: t.userGroups.addTitle, exact: true });
  await dialog.locator(`${BUILDINGS} input[type=checkbox]`).first().waitFor();
  return dialog;
}
/** The form of a saved group on its «access» tab. */
async function openEdit(page, t, title) {
  await openGroups(page, t);
  await page.locator('tbody tr', { hasText: title }).locator('button').first().click();
  const dialog = page.getByRole('dialog', { name: `${t.userGroups.editTitle} - ${title}`, exact: true });
  await dialog.getByRole('tab', { name: t.userGroups.tabs.access, exact: true }).click();
  return dialog;
}
const building = (dialog, title) => dialog.locator(BUILDINGS).getByRole('checkbox', { name: title, exact: true });
/** Which of the two lists the form shows now, and the hint of «only self». */
const lists = async (dialog, t) => ({
  buildings: await dialog.locator(BUILDINGS).count() === 1,
  persons: await dialog.locator(PERSONS).count() === 1,
  hint: await dialog.getByText(t.userGroups.onlySelfBuildingsHint, { exact: true }).count() === 1,
});
const isExactly = (shown, buildings, persons, hint) => shown.buildings === buildings && shown.persons === persons && shown.hint === hint;
async function save(page, dialog, t) {
  const answered = page.waitForResponse((response) => /\/UserGroup\/(Add|Save)/.test(response.url()));
  await dialog.getByRole('button', { name: t.userGroups.save, exact: true }).click();
  const response = await answered;
  const body = response.request().postDataJSON();
  await dialog.waitFor({ state: 'detached' });
  return {
    status: response.status(), body, keys: Object.keys(body),
    buildingIds: body.userGroupBuildings.map((row) => row.buildingId), personIds: body.userGroupPersons.map((row) => row.personId),
  };
}

try {
  await cleanup(); // of a run that was stopped
  for (const title of [TOWER, COMMON]) {
    await api('/api/core/Building/Add', { buildingNumber: 8000 + Math.floor(Math.random() * 900), title });
  }
  const buildings = await ownBuildings();
  const tower = buildings.find(({ title }) => title === TOWER);
  const common = buildings.find(({ title }) => title === COMMON);
  const person = (await api('/api/core/Person/SearchSummaryByFullName/10/1?q=')).find((candidate) => candidate.firstName && candidate.lastName);

  const t = locales.fa;
  const g = t.userGroups;
  const { page, shot, close } = await openSession();
  page.setDefaultTimeout(15000);
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));

  await section('add', async () => {
    const dialog = await openAdd(page, t);
    check('new group («some buildings and persons»): the buildings and the persons, no hint',
      await selectedValue(dialog, '#userGroupAccessType') === SOME_BUILDINGS && isExactly(await lists(dialog, t), true, true, false), JSON.stringify(await lists(dialog, t)));
    check('no list of areas in the form', !/منطقه|مناطق|نواحی/.test((await dialog.innerText()).replaceAll('منطقه زمانی', '')));

    await chooseOption(dialog, '#userGroupAccessType', { value: ADMIN });
    check('admin: a note and no list', await dialog.getByText(g.adminAccessNote, { exact: true }).isVisible() && isExactly(await lists(dialog, t), false, false, false)
      && await dialog.locator('#userGroupMenus').count() === 0);
    await chooseOption(dialog, '#userGroupAccessType', { value: ALL_BUILDINGS });
    check('all buildings: neither buildings nor persons; the menus, contractors and groups stay', isExactly(await lists(dialog, t), false, false, false)
      && await dialog.locator('#userGroupContractors').count() === 1 && await dialog.locator('#userGroupAccesses').count() === 1 && await dialog.locator('#userGroupMenus').count() === 1);

    // «some buildings and persons» needs a building or a person.
    await chooseOption(dialog, '#userGroupAccessType', { value: SOME_BUILDINGS });
    await dialog.locator('#userGroupTitle').fill(GROUP);
    await dialog.getByRole('button', { name: g.save, exact: true }).click();
    check('some buildings and persons without any: refused with its message, nothing is saved', await dialog.getByText(g.errors['buildings-or-persons-required'], { exact: true }).isVisible()
      && !(await ownGroups()).length);

    await chooseOption(dialog, '#userGroupAccessType', { value: ONLY_SELF });
    check('only self: the buildings with the hint, no persons', isExactly(await lists(dialog, t), true, false, true), JSON.stringify(await lists(dialog, t)));
    await building(dialog, COMMON).check();
    await shot('user-group-buildings-only-self-fa');
    const saved = await save(page, dialog, t);
    check('only self: the chosen building is sent, no person', saved.status === 200 && saved.body.accessType === 2 && sameIds(saved.buildingIds, [common.id]) && saved.personIds.length === 0, JSON.stringify(saved.body));
    check('no list of areas is sent', !saved.keys.some((key) => /location|area/i.test(key)), saved.keys.join(', '));
    const group = await stored(GROUP);
    check('only self: exactly this building is stored', group.accessType === 2 && sameIds(group.buildingIds, [common.id]) && group.personIds.length === 0, JSON.stringify(group.buildingIds));
    const row = page.locator('tbody tr', { hasText: GROUP });
    await row.waitFor();
    check('the list names its access type', (await row.innerText()).includes(g.accessTypes[ONLY_SELF]));
  });

  await section('edit', async () => {
    let dialog = await openEdit(page, t, GROUP);
    const radio = (value) => dialog.getByRole('radio', { name: g.accessTypes[value], exact: true });
    await building(dialog, COMMON).waitFor();
    check('edit: «only self» is chosen and its building is ticked, the other is not', await radio(ONLY_SELF).isChecked() && await building(dialog, COMMON).isChecked()
      && !await building(dialog, TOWER).isChecked() && isExactly(await lists(dialog, t), true, false, true));
    await shot('user-group-buildings-edit-fa');

    await radio(SOME_BUILDINGS).check();
    check('edit: «some buildings and persons» keeps the ticked building and offers the persons', isExactly(await lists(dialog, t), true, true, false) && await building(dialog, COMMON).isChecked());
    await building(dialog, TOWER).check();
    await choosePeople(page, t, dialog.locator(PERSONS), g.fields.persons, [{ first: person.firstName, last: person.lastName }]);
    let saved = await save(page, dialog, t);
    let group = await stored(GROUP);
    check('edit: both buildings and the person are sent and stored', saved.status === 200 && saved.body.accessType === 4 && sameIds(saved.buildingIds, [common.id, tower.id]) && sameIds(saved.personIds, [person.id])
      && group.accessType === 4 && sameIds(group.buildingIds, [common.id, tower.id]) && sameIds(group.personIds, [person.id]), JSON.stringify([saved.buildingIds, saved.personIds, group.buildingIds, group.personIds]));

    dialog = await openEdit(page, t, GROUP);
    await building(dialog, COMMON).waitFor();
    await radio(ONLY_SELF).check();
    await building(dialog, TOWER).uncheck();
    saved = await save(page, dialog, t);
    group = await stored(GROUP);
    check('edit: back to «only self» keeps the buildings and drops the persons', saved.status === 200 && sameIds(saved.buildingIds, [common.id]) && saved.personIds.length === 0
      && group.accessType === 2 && sameIds(group.buildingIds, [common.id]) && group.personIds.length === 0, JSON.stringify([group.buildingIds, group.personIds]));

    dialog = await openEdit(page, t, GROUP);
    await building(dialog, COMMON).waitFor();
    await building(dialog, COMMON).uncheck();
    saved = await save(page, dialog, t);
    group = await stored(GROUP);
    check('edit: «only self» without a building is accepted (its users see no shared space)', saved.status === 200 && group.accessType === 2 && group.buildingIds.length === 0);

    dialog = await openEdit(page, t, GROUP);
    await building(dialog, COMMON).waitFor();
    await building(dialog, COMMON).check();
    await radio(ALL_BUILDINGS).check();
    check('edit: «all buildings» has no list', isExactly(await lists(dialog, t), false, false, false));
    saved = await save(page, dialog, t);
    group = await stored(GROUP);
    check('edit: «all buildings» sends and stores no building and no person', saved.status === 200 && saved.buildingIds.length + saved.personIds.length === 0 && group.accessType === 3
      && group.buildingIds.length + group.personIds.length === 0, JSON.stringify([saved.buildingIds, group.buildingIds]));
  });

  await section('an unknown building', async () => {
    // A building that was deleted while the form was open: the form stays open with a message.
    const dialog = await openAdd(page, t);
    await dialog.locator('#userGroupTitle').fill(`${PREFIX} دوم`);
    await chooseOption(dialog, '#userGroupAccessType', { value: ONLY_SELF });
    await building(dialog, TOWER).check();
    await page.route('**/UserGroup/Add', async (route) => {
      const body = route.request().postDataJSON();
      await route.continue({ postData: JSON.stringify({ ...body, userGroupBuildings: [{ ...body.userGroupBuildings[0], buildingId: NO_ID }] }) });
    });
    const answered = page.waitForResponse((response) => response.url().includes('/UserGroup/Add'));
    await dialog.getByRole('button', { name: g.save, exact: true }).click();
    check('a building that is not there any more is refused and the form stays open', (await answered).status() !== 200 && await dialog.isVisible()
      && !(await ownGroups()).some((group) => group.title === `${PREFIX} دوم`));
    await page.unroute('**/UserGroup/Add');
  });

  check('no error in the page', pageErrors.length === 0, pageErrors.join(' | '));
  await close();

  // ---------- other languages, dark, narrow ----------
  await api('/api/core/UserGroup/Add', {
    id: crypto.randomUUID(), title: `${PREFIX} نما`, accessType: 2, maxConcurrentSessions: 1, userGroupPersons: [], userGroupContractors: [], userGroupMenus: [], userGroupAccesses: [],
    userGroupBuildings: [{ userGroupId: NO_ID, buildingId: common.id }],
  });
  for (const [language, locale, colorScheme, width] of [['en', 'en-US', 'dark', 1440], ['ar', 'ar-SA', 'light', 1440], ['fa', 'fa-IR', 'light', 390]]) {
    const name = `${language}${width < 1000 ? ` ${width} px` : ''}`;
    await section(name, async () => {
      const text = locales[language];
      const session = await openSession({ locale, colorScheme });
      try {
        session.page.setDefaultTimeout(15000);
        await session.page.addInitScript((lng) => localStorage.setItem('guardian.language', lng), language);
        await session.page.setViewportSize({ width, height: 900 });
        const dialog = await openEdit(session.page, text, `${PREFIX} نما`);
        await building(dialog, COMMON).waitFor();
        check(`${name}: the buildings and the hint are translated`, isExactly(await lists(dialog, text), true, false, true)
          && await dialog.locator(BUILDINGS).locator('legend', { hasText: text.userGroups.fields.buildings }).count() === 1 && await building(dialog, COMMON).isChecked());
        check(`${name}: nothing scrolls sideways`, await fitsSideways(dialog));
        await session.shot(`user-group-buildings-${language}${width < 1000 ? '-narrow' : ''}`);
      } finally {
        await session.close();
      }
    });
  }
} finally {
  await cleanup();
  check(fill('cleaned: {{groups}} groups, {{buildings}} buildings left', { groups: (await ownGroups()).length, buildings: (await ownBuildings()).length }),
    !(await ownGroups()).length && !(await ownBuildings()).length);
}
finish();
