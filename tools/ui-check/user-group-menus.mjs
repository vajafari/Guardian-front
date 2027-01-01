import { chooseOption } from './searchable-select.mjs';
// Live check of the menu permission list of the user group form: the people and property menus sit in the sections of the side
// menu («اطلاعات پایه», «ساختمان و ملک»), the BuildingManagement row names the units page too, no menu is lost or listed
// twice, and saved grants come back at their new places (add, then edit).
// Test data: user group «PW Menu Places» (access type "all buildings"), deleted again at the end (also when a check fails).
// node tools/ui-check/user-group-menus.mjs   (env GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD, GUARDIAN_API_URL for the backend,
// GUARDIAN_UI_DB for its database, default Guardian)
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { BASE_URL, openSession } from './session.mjs';

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
const API = process.env.GUARDIAN_API_URL ?? 'https://localhost:44318';
const locales = Object.fromEntries(['fa', 'en', 'ar'].map((language) => [language,
  JSON.parse(readFileSync(new URL(`../../src/i18n/locales/${language}.json`, import.meta.url), 'utf8'))]));
const catalogSource = readFileSync(new URL('../../src/data/userGroupMenus.ts', import.meta.url), 'utf8');
const GROUP_TITLE = 'PW Menu Places';
const results = [];

function check(name, ok, detail = '') {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`);
}
function rows(query) {
  const output = execFileSync('sqlcmd', ['-S', '.', '-U', 'sa', '-P', 'master', '-d', process.env.GUARDIAN_UI_DB ?? 'Guardian', '-C', '-h', '-1', '-W', '-s', '|', '-f', '65001',
    '-Q', `SET NOCOUNT ON; ${query}`], { encoding: 'utf8' }).trim();
  return output ? output.split(/\r?\n/).filter(Boolean).map((line) => line.split('|')) : [];
}
async function api(path, token, body) {
  const response = await fetch(`${API}${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`${path} ${response.status} ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : null;
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const grants = () => rows(`SELECT m.MenuCode, m.AccessType FROM core.UserGroupMenu m JOIN core.UserGroup g ON g.Id = m.UserGroupId
  WHERE g.Title = '${GROUP_TITLE}' ORDER BY m.MenuCode`).map(([code, access]) => [Number(code), Number(access)]);

const { token } = await api('/api/core/Auth/Token', null, { userId: process.env.GUARDIAN_UI_USER, secret: process.env.GUARDIAN_UI_PASSWORD });
// The backend does not delete a group that still has related rows (menu grants too), so the grants go first.
async function cleanup() {
  for (const [id] of rows(`SELECT LOWER(CAST(Id AS char(36))) FROM core.UserGroup WHERE Title = '${GROUP_TITLE}'`)) {
    rows(`DELETE FROM core.UserGroupMenu WHERE UserGroupId = '${id}'`);
    await api(`/api/core/UserGroup/Delete/${id}`, token, {});
  }
}
await cleanup();

// The menus as they were before the change: the same codes, only moved (65 menus: the locations menu 5 is gone, the video recorders 1008, the device events report 10021 and the two guest menus 3005 and 3006 came; the survey module has its own section
// «11000 نظرسنجی» at the end). The first four sections are the new arrangement.
const EXPECTED_SECTIONS = [
  ['اطلاعات پایه', ['مدیریت افراد', 'مدیریت پیمانکاران', 'رشته‌های تحصیلی', 'سمت‌ها']],
  ['ساختمان و ملک', ['ساختمان‌ها، واحدها، فضاها و قراردادها', 'آسانسور']],
  ['دوربین مدار بسته', ['دوربین‌ها', 'دستگاه‌های ضبط تصویر (NVR)', 'نظارت تصویری']],
  ['1 اطلاعات پایه > 1 عمومی', ['کاربران', 'گروه‌های دسترسی', 'تنظیمات نرم افزار']],
];
const UNTOUCHED_SECTIONS = ['1000 ارتباطات', '2000 کنترل دسترسی > GuardianController 2060-2079', '2000 کنترل دسترسی', '3000 مراجعین', '4000 پارکینگ',
  '8000 حسابداری', '9000 رزرو و عضویت فضاها', '10_000 گزارشات', '11000 نظرسنجی'];
const ACCESS_CONTROL_ROWS = ['شماتیک نقشه‌ها برای مانیتورینگ', 'ثبت تردد دستی', 'مدیریت کارت‌های تردد', 'حالت اضطرار'];

/** The sections of the open menu list with their row titles. */
const readSections = (page) => page.locator('#userGroupMenus').evaluate((list) => [...list.children].map((section) => ({
  title: section.children[0].textContent.trim(),
  rows: [...section.children].slice(1).map((row) => row.querySelector('label').textContent.trim()),
  codes: [...section.children].slice(1).map((row) => Number(row.querySelector('button[id^="userGroupMenu-"]').id.replace('userGroupMenu-', ''))),
})));
const sectionOf = (page, code) => page.locator(`#userGroupMenu-${code}`).evaluate((select) => select.closest('.mb-3').children[0].textContent.trim());
const valueOf = (page, code) => page.locator(`#userGroupMenu-${code}`).getAttribute('data-value');

async function openUserGroups(page) {
  const loaded = page.waitForResponse((r) => r.url().includes('/UserGroup/GetAll'));
  await page.goto(`${BASE_URL}/user-groups`, { waitUntil: 'commit' });
  await loaded;
  await page.locator('tbody tr').first().waitFor();
}

async function adminFa() {
  const t = locales.fa;
  const g = t.userGroups;
  const { page, shot, close } = await openSession({ locale: 'fa-IR', colorScheme: 'light' });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  try {
    await openUserGroups(page);
    await page.getByRole('button', { name: g.addButton, exact: true }).click();
    const dialog = page.getByRole('dialog', { name: g.addTitle });
    await dialog.locator('#userGroupMenus').waitFor();

    // --- the arrangement
    const sections = await readSections(page);
    const titles = sections.map((section) => section.title);
    check('sections: the side menu\'s three groups come first, then the base information, then the backend\'s numbered sections',
      same(titles, [...EXPECTED_SECTIONS.map(([title]) => title), ...UNTOUCHED_SECTIONS]), titles.join(' | '));
    for (const [title, expectedRows] of EXPECTED_SECTIONS) {
      const section = sections.find((candidate) => candidate.title === title);
      check(`section «${title}» lists ${expectedRows.join(' / ')}`, same(section?.rows, expectedRows), section?.rows.join(' / '));
    }
    const accessControl = sections.find((section) => section.title === '2000 کنترل دسترسی');
    check('section «2000 کنترل دسترسی»: elevators left it, the other menus stayed', same(accessControl.rows, ACCESS_CONTROL_ROWS), accessControl.rows.join(' / '));
    check('cameras, video recorders and camera monitoring left «1000 ارتباطات», the traffic monitoring stayed',
      ![1001, 1007, 1008].some((code) => sections.find((section) => section.title === '1000 ارتباطات').codes.includes(code))
      && sections.find((section) => section.title === '1000 ارتباطات').codes.includes(1005));
    check('contractors left the base-information section', !sections.find((section) => section.title === '1 اطلاعات پایه > 1 عمومی').rows.some((row) => ['مدیریت پیمانکاران', 'سمت‌ها', 'مدیریت افراد'].includes(row)));
    check('no menu of locations is left', !sections.some((section) => section.codes.includes(5) || section.rows.some((row) => /نواحی|منطقه|مناطق/.test(row))));
    check('the units page is named in the BuildingManagement row, inside «ساختمان و ملک»', await sectionOf(page, 4) === 'ساختمان و ملک'
      && (await dialog.locator('label[for="userGroupMenu-4"]').innerText()).includes('واحدها'));
    check('each moved menu sits in its new section (code 12 people, 2105 property)', await sectionOf(page, 12) === 'اطلاعات پایه' && await sectionOf(page, 2105) === 'ساختمان و ملک');

    // No menu lost or listed twice: the same codes as the catalog file, each once.
    const listed = sections.flatMap((section) => section.codes).sort((a, b) => a - b);
    const inCatalog = [...catalogSource.matchAll(/code: (\d+),/gu)].map((match) => Number(match[1])).sort((a, b) => a - b);
    check('every menu code of the catalog is listed exactly once (65 menus)', same(listed, inCatalog) && new Set(listed).size === listed.length && listed.length === 65, `${listed.length} listed, ${inCatalog.length} in the catalog`);
    check('every row has its own select with "no access" chosen on a new group', await dialog.locator('button[id^="userGroupMenu-"]').evaluateAll(
      (selects) => selects.every((select) => select.dataset.value === '0')));
    await shot('user-group-menus-add-fa');

    // --- add a group with grants in the moved sections
    await dialog.locator('#userGroupTitle').fill(GROUP_TITLE);
    await chooseOption(dialog, '#userGroupAccessType', { value: '3' });
    for (const [code, access] of [[4, '2'], [12, '1'], [2105, '2']]) await chooseOption(dialog, `#userGroupMenu-${code}`, { value: access });
    const addRequest = page.waitForRequest((r) => r.url().includes('/UserGroup/Add'));
    await dialog.getByRole('button', { name: g.save, exact: true }).click();
    const addBody = (await addRequest).postDataJSON();
    await dialog.waitFor({ state: 'hidden' });
    check('add: the request carries exactly the chosen grants', same(addBody.userGroupMenus.map((row) => [row.menuCode, row.accessType]).sort((a, b) => a[0] - b[0]),
      [[4, 2], [12, 1], [2105, 2]]), JSON.stringify(addBody.userGroupMenus));
    check('add: DB has the grants', same(grants(), [[4, 2], [12, 1], [2105, 2]]), JSON.stringify(grants()));

    // --- edit: the grants come back at the new places
    await page.locator('tbody tr', { hasText: GROUP_TITLE }).waitFor();
    await page.locator('tbody tr', { hasText: GROUP_TITLE }).locator('button').first().click();
    const edit = page.getByRole('dialog', { name: `${g.editTitle} - ${GROUP_TITLE}` });
    await edit.waitFor();
    await edit.getByRole('tab', { name: g.tabs.menus, exact: true }).click();
    await edit.locator('#userGroupMenus').waitFor();
    check('edit: the menus tab shows the same arrangement', same((await readSections(page)).map((section) => section.title),
      [...EXPECTED_SECTIONS.map(([title]) => title), ...UNTOUCHED_SECTIONS]));
    check('edit: saved grants selected at their new places', await valueOf(page, 4) === '2' && await valueOf(page, 12) === '1'
      && await valueOf(page, 2105) === '2' && await valueOf(page, 3) === '0' && await valueOf(page, 6) === '0');
    await shot('user-group-menus-edit-fa');
    await chooseOption(edit, '#userGroupMenu-12', { value: '0' });
    await chooseOption(edit, '#userGroupMenu-2105', { value: '1' });
    await chooseOption(edit, '#userGroupMenu-6', { value: '2' });
    const saveRequest = page.waitForRequest((r) => r.url().includes('/UserGroup/Save'));
    await edit.getByRole('button', { name: g.save, exact: true }).click();
    await saveRequest;
    await edit.waitFor({ state: 'hidden' });
    check('edit: DB has the changed grants (12 removed, 2105 changed, 6 added)', same(grants(), [[4, 2], [6, 2], [2105, 1]]), JSON.stringify(grants()));

    // --- the delete flow of this page: the backend refuses a group that still has menu grants (1062), the message is translated
    await page.locator('tbody tr', { hasText: GROUP_TITLE }).locator('button').nth(1).click();
    const confirm = page.getByRole('dialog').filter({ has: page.getByRole('heading', { name: t.common.confirmTitle, exact: true }) });
    await confirm.getByRole('button', { name: t.common.delete, exact: true }).click();
    await confirm.getByText(g.errors['has-related-data'], { exact: true }).waitFor({ timeout: 10000 }).catch(() => {});
    check('delete: a group that still has menu grants is refused with the translated message, the dialog stays open', await confirm.getByText(g.errors['has-related-data'], { exact: true }).isVisible()
      && rows(`SELECT COUNT(*) FROM core.UserGroup WHERE Title = '${GROUP_TITLE}'`)[0][0] === '1');
    await confirm.getByRole('button', { name: t.common.cancel, exact: true }).click();
    await confirm.waitFor({ state: 'hidden' });
    check('no page errors', errors.length === 0, errors.join(' | '));
  } finally {
    await close();
  }
}

// The list is Persian in every language; its layout must hold in LTR and on a narrow screen.
async function layout(language, colorScheme, locale) {
  const t = locales[language];
  const g = t.userGroups;
  const tag = `${language}/${colorScheme}`;
  const { page, shot, close } = await openSession({ locale, colorScheme });
  try {
    await page.addInitScript((lng) => localStorage.setItem('guardian.language', lng), language);
    await openUserGroups(page);
    await page.getByRole('button', { name: g.addButton, exact: true }).click();
    const dialog = page.getByRole('dialog', { name: g.addTitle });
    await dialog.locator('#userGroupMenus').waitFor();
    const fits = async () => dialog.locator('#userGroupMenus').evaluate((list) => {
      const box = list.getBoundingClientRect();
      const outside = [...list.querySelectorAll('button[id^="userGroupMenu-"], label')].filter((element) => {
        const rect = element.getBoundingClientRect();
        return rect.left < box.left - 1 || rect.right > box.right + 1;
      }).length;
      return { overflowX: list.scrollWidth - list.clientWidth, outside };
    });
    let result = await fits();
    check(`${tag}: the menu list does not overflow sideways, every title and select inside it`, result.overflowX <= 1 && result.outside === 0, JSON.stringify(result));
    const sections = await readSections(page);
    check(`${tag}: same sections and rows as in Persian (the list is not translated)`, same(sections.slice(0, 3).map((section) => section.title), EXPECTED_SECTIONS.slice(0, 3).map(([title]) => title)));
    await dialog.locator('#userGroupMenu-4').scrollIntoViewIfNeeded();
    await shot(`user-group-menus-${language}-${colorScheme}`);
    if (language === 'ar') {
      await page.setViewportSize({ width: 360, height: 800 });
      await page.waitForTimeout(400);
      result = await fits();
      check(`${tag}: narrow screen (360 px): the long «ساختمان‌ها، واحدها، فضاها و قراردادها» row stays inside the list`, result.overflowX <= 1 && result.outside === 0, JSON.stringify(result));
      await dialog.locator('#userGroupMenu-4').scrollIntoViewIfNeeded();
      await shot('user-group-menus-narrow');
    }
  } finally {
    await close();
  }
}

try {
  await Promise.all([adminFa(), layout('en', 'dark', 'en-US'), layout('ar', 'light', 'ar-SA')]);
} finally {
  await cleanup();
  check('test group deleted again', rows(`SELECT COUNT(*) FROM core.UserGroup WHERE Title = '${GROUP_TITLE}'`)[0][0] === '0');
}
const failed = results.filter((result) => !result.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
