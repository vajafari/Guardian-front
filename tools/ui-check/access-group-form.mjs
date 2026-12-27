// Live check of the access group form: the rules (level + calendar) and the «اعضا» tab, where the people of the group are
// chosen on the person grid; cars are not part of a group. Test data: access-world.mjs (made and deleted through the API; the
// first two active people of the database are put in the test group and leave it when it is deleted).
// Needs GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD (admin), GUARDIAN_API_URL and GUARDIAN_UI_URL.
// node tools/ui-check/access-group-form.mjs
import { BASE_URL, openSession } from './session.mjs';
import { createResults, createWorld, fitsSideways, gridRow, locales, openTab, sameIds, selectedTab } from './access-world.mjs';
import { choosePeople } from './person-picker-helpers.mjs';
import { chooseOption, optionTexts } from './searchable-select.mjs';

const { check, section, finish } = createResults();
const world = await createWorld('Group');
const { api, prefix } = world;
const GROUP_URL = '/api/core/GuardianControllerAccessGroup';
const groupTitle = `${prefix} کارکنان`;
const people = world.people.slice(0, 3).map((person) => ({ ...person, first: person.firstName, last: person.lastName }));
const groupByTitle = async (title) => {
  const row = (await api(`${GROUP_URL}/GridViewData?C=&S=&P=1&I=100000`)).rows.find(({ Title }) => Title === title);
  return row && api(`${GROUP_URL}/GetById/${row.Id}`);
};
const memberIds = (group) => group.accessGroupPersonsFullInfo.map(({ personId }) => personId);

async function openGroups(page) {
  await page.goto(`${BASE_URL}/access-groups`, { waitUntil: 'commit' });
  await page.locator('.grid-view-headings').first().waitFor();
}
async function openGroup(page, t, title) {
  await openGroups(page);
  await gridRow(page, title).locator('button').nth(1).click();
  const dialog = page.getByRole('dialog', { name: `${t.accessGroups.editTitle} - ${title}` });
  await dialog.waitFor();
  return dialog;
}
async function saveAndRead(page, dialog, t) {
  const answered = page.waitForResponse((response) => response.url().includes(`${GROUP_URL}/Save/`));
  await dialog.getByRole('button', { name: t.accessGroups.save, exact: true }).click();
  const response = await answered;
  return { status: response.status(), body: response.request().postDataJSON() };
}
const t = locales.fa;
const tabs = t.accessGroups.tabs;
const chips = (dialog, person) => dialog.locator('[role=tabpanel]:not([hidden])').getByText(person.last, { exact: false });

try {
  const { page, shot, close } = await openSession();
  page.setDefaultTimeout(8000);
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));

  await section('add a group with people', async () => {
    await openGroups(page);
    const headers = (await page.locator('thead tr.grid-view-headings th').allInnerTexts()).map((text) => text.trim());
    check('grid: no column of cars', !headers.some((text) => text.includes('خودرو')), headers.join(' | '));
    await page.getByRole('button', { name: t.accessGroups.addButton }).click();
    const dialog = page.getByRole('dialog', { name: t.accessGroups.addTitle });
    await dialog.waitFor();
    check('add: the tabs are the group, its rules and its members',
      JSON.stringify(await dialog.getByRole('tab').allInnerTexts()) === JSON.stringify([tabs.identity, tabs.rules, tabs.members]));
    await page.waitForFunction(() => document.querySelector('#accessGroupNumber')?.value !== '');
    await dialog.locator('#accessGroupTitle').fill(groupTitle);

    await openTab(dialog, tabs.rules);
    const level = dialog.getByRole('button', { name: t.accessGroups.fields.accessLevel }).or(dialog.locator(`[aria-label="${t.accessGroups.fields.accessLevel}"]`)).first();
    const calendar = dialog.locator(`[aria-label="${t.accessGroups.fields.calendar}"]`).first();
    check('add: the levels are listed', (await optionTexts(dialog, level)).includes(world.wholeSite.title));
    await chooseOption(dialog, level, { label: world.wholeSite.title });
    await chooseOption(dialog, calendar, { label: world.calendar.title });
    await shot('access-group-rules');

    await openTab(dialog, tabs.members);
    check('add: nothing about cars on the members tab', !(await dialog.locator('[role=tabpanel]:not([hidden])').innerText()).includes('خودرو'));
    await choosePeople(page, t, dialog.locator('#accessGroupPersons'), t.accessGroups.fields.persons, people.slice(0, 2));
    for (const person of people.slice(0, 2)) await chips(dialog, person).first().waitFor(); // the names are read after the choice
    check('add: the chosen people are named', await dialog.locator('[role=tabpanel]:not([hidden]) li').count() === 2);
    await shot('access-group-members');
    const saved = await saveAndRead(page, dialog, t);
    await dialog.waitFor({ state: 'detached' });
    const group = await groupByTitle(groupTitle);
    check('add: the group is saved with its rule and people', saved.status === 200 && sameIds(memberIds(group), people.slice(0, 2).map(({ id }) => id))
      && group.accessGroupAccessDataFullInfo[0].accessLevelId === world.wholeSite.id && group.accessGroupAccessDataFullInfo[0].calendarId === world.calendar.id,
    JSON.stringify(group).slice(0, 500));
    check('add: the request has no cars', !Object.keys(saved.body).some((key) => /car/i.test(key)), Object.keys(saved.body).join(','));
    check('grid: the number of its people', (await gridRow(page, groupTitle).innerText()).split(/\s+/).includes('2'), await gridRow(page, groupTitle).innerText());
  });

  await section('edit the people', async () => {
    const dialog = await openGroup(page, t, groupTitle);
    await openTab(dialog, tabs.members);
    await chips(dialog, people[1]).first().waitFor();
    // one more on the grid, where the present ones are ticked
    const picker = await choosePeople(page, t, dialog.locator('#accessGroupPersons'), t.accessGroups.fields.persons, [people[2]], { confirm: false });
    await shot('access-group-picker');
    await picker.getByRole('button', { name: t.common.confirmTitle, exact: true }).click();
    await picker.waitFor({ state: 'detached' });
    let saved = await saveAndRead(page, dialog, t);
    await dialog.waitFor({ state: 'detached' });
    check('edit: a third person is added to the two', saved.status === 200 && sameIds(memberIds(await groupByTitle(groupTitle)), people.map(({ id }) => id)));

    // one off with the cross of his chip
    await openGroup(page, t, groupTitle);
    await openTab(dialog, tabs.members);
    await chips(dialog, people[0]).first().waitFor();
    const chip = dialog.locator('[role=tabpanel]:not([hidden]) li').filter({ hasText: people[0].last });
    await chip.getByRole('button').click();
    saved = await saveAndRead(page, dialog, t);
    await dialog.waitFor({ state: 'detached' });
    check('edit: a person is taken out', saved.status === 200 && sameIds(memberIds(await groupByTitle(groupTitle)), people.slice(1).map(({ id }) => id)));
  });

  await section('errors', async () => {
    const dialog = await openGroup(page, t, groupTitle);
    await openTab(dialog, tabs.members);
    await page.route(`**${GROUP_URL}/Save/1`, (route) => route.fulfill({
      status: 500, contentType: 'application/json', headers: { 'access-control-allow-origin': new URL(BASE_URL).origin, 'access-control-allow-credentials': 'true' },
      body: JSON.stringify({ errorCodes: [6001] }),
    }));
    await openTab(dialog, tabs.identity);
    await dialog.getByRole('button', { name: t.accessGroups.save, exact: true }).click();
    await dialog.getByText(t.accessGroups.errors['person-invalid']).waitFor();
    check('error 6001: its message, on the members tab', await selectedTab(dialog) === tabs.members);
    await page.unroute(`**${GROUP_URL}/Save/1`);
    await page.keyboard.press('Escape');
  });

  await section('delete', async () => {
    await openGroups(page);
    await gridRow(page, groupTitle).locator('button').nth(2).click();
    const confirm = page.getByRole('dialog').last();
    const answered = page.waitForResponse((response) => response.url().includes(`${GROUP_URL}/Delete/`));
    await confirm.getByRole('button', { name: t.common.delete }).or(confirm.getByRole('button', { name: t.common.confirmTitle })).first().click();
    check('delete: the group with its people is deleted', (await answered).status() === 200 && !await groupByTitle(groupTitle));
  });
  check('no page error', pageErrors.length === 0, pageErrors.join(' | '));
  await close();

  await Promise.all([['en', 'en-US', 'dark', 1440], ['ar', 'ar-SA', 'light', 390]].map(([language, locale, colorScheme, width]) =>
    section(`${language} ${width}`, async () => {
      const session = await openSession({ locale, colorScheme });
      session.page.setDefaultTimeout(15000);
      await session.page.evaluate((code) => localStorage.setItem('guardian.language', code), language);
      await session.page.setViewportSize({ width, height: 900 });
      const texts = locales[language];
      await openGroups(session.page);
      await session.page.getByRole('button', { name: texts.accessGroups.addButton }).click();
      const dialog = session.page.getByRole('dialog', { name: texts.accessGroups.addTitle });
      await openTab(dialog, texts.accessGroups.tabs.members);
      check(`${language} ${width}: the form fits`, await fitsSideways(dialog));
      await session.shot(`access-group-${language}-${colorScheme}-${width}-members`);
      await session.close();
    })));
} finally {
  await world.cleanup();
}
finish();
