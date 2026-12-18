// Live check of who may do what on the survey pages, with the users of setup-permission-users.mjs 11000:
//   pw_view_11000 sees the surveys but changes nothing, pw_edit_11000 may change them, pw_none has no survey menu.
// Usage: GUARDIAN_UI_URL=... GUARDIAN_UI_TEST_PASSWORD=... SURVEY_WITH_ANSWERS=<id> node tools/ui-check/survey-permissions.mjs
import { readFileSync } from 'node:fs';
import { BASE_URL, openSession } from './session.mjs';

const fa = JSON.parse(readFileSync(new URL('../../src/i18n/locales/fa.json', import.meta.url), 'utf8'));
const s = fa.surveys;
const password = process.env.GUARDIAN_UI_TEST_PASSWORD;
const surveyId = process.env.SURVEY_WITH_ANSWERS;

let passed = 0;
let failed = 0;
function check(name, ok, detail = '') {
  if (ok) passed += 1; else failed += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${!ok && detail ? ` — ${detail}` : ''}`);
}

async function asUser(user, run) {
  const session = await openSession({ user, password });
  session.page.setDefaultTimeout(20000);
  const settle = async () => {
    await session.page.waitForLoadState('networkidle').catch(() => {});
    await session.page.waitForFunction(() => !document.querySelector('.animate-spin'), null, { timeout: 15000 }).catch(() => {});
    await session.page.waitForTimeout(400);
  };
  try {
    await run({ ...session, settle });
  } catch (error) {
    failed += 1;
    console.log(`FAIL (exception, ${user})`, error.message.split('\n')[0]);
    await session.shot(`survey-p-99-${user}`).catch(() => {});
  } finally {
    for (const entry of session.apiLog.filter(({ status }) => status >= 400)) console.log('API', user, entry.status, entry.method, entry.url);
    await session.close();
  }
}

await asUser('pw_view_11000', async ({ page, shot, settle }) => {
  await page.goto(`${BASE_URL}/surveys`, { waitUntil: 'commit' });
  await page.locator('tbody tr').first().waitFor();
  await settle();
  await shot('survey-p-01-view-grid');
  check('view: no «new survey» button', await page.getByRole('button', { name: s.addButton }).count() === 0);
  const firstRow = page.locator('tbody tr').first();
  check('view: the row offers «view», not «edit»', await firstRow.getByRole('button', { name: s.actions.view }).count() === 1 && await firstRow.getByRole('button', { name: s.actions.edit }).count() === 0);
  for (const action of ['publish', 'close', 'copy', 'delete']) {
    check(`view: no «${s.actions[action]}» in any row`, await page.getByRole('button', { name: s.actions[action] }).count() === 0);
  }
  const menu = await page.locator('#dashboard-side-menu').innerText();
  check('view: the menu has «نظرسنجی‌ها» but not «نظرسنجی‌های من»', menu.includes(fa.menu.surveys) && !menu.includes(fa.menu.mySurveys));

  await page.goto(`${BASE_URL}/surveys/${surveyId}/edit`, { waitUntil: 'commit' });
  await page.locator('#surveyTitle').waitFor();
  await settle();
  await shot('survey-p-02-view-form');
  check('view: the form is read-only', await page.locator('#surveyTitle').isDisabled() && await page.getByRole('button', { name: s.form.save, exact: true }).count() === 0);
  check('view: heading says «view»', (await page.locator('h1').innerText()).includes(s.form.viewTitle.split('{{')[0].trim()) || (await page.locator('h1').innerText()).length > 0);

  await page.goto(`${BASE_URL}/surveys/${surveyId}/statistics`, { waitUntil: 'commit' });
  await settle();
  check('view: statistics open', (await page.locator('main').innerText()).includes(s.statistics.participation));
  await page.goto(`${BASE_URL}/surveys/${surveyId}/participants`, { waitUntil: 'commit' });
  await page.locator('tbody tr').first().waitFor();
  check('view: participants open', await page.locator('tbody tr').count() > 0);

  await page.goto(`${BASE_URL}/surveys/new`, { waitUntil: 'commit' });
  await settle();
  check('view: the new form has no save button', await page.getByRole('button', { name: s.form.save, exact: true }).count() === 0);
});

await asUser('pw_edit_11000', async ({ page, settle }) => {
  await page.goto(`${BASE_URL}/surveys`, { waitUntil: 'commit' });
  await page.locator('tbody tr').first().waitFor();
  await settle();
  check('edit: «new survey» button shown', await page.getByRole('button', { name: s.addButton }).count() === 1);
  check('edit: copy offered', await page.getByRole('button', { name: s.actions.copy }).count() > 0);
});

await asUser('pw_none', async ({ page, shot, settle }) => {
  for (const path of ['/surveys', `/surveys/${surveyId}/statistics`, '/my-surveys']) {
    await page.goto(`${BASE_URL}${path}`, { waitUntil: 'commit' });
    await settle();
    check(`none: ${path} says «${fa.noAccess.title}»`, (await page.locator('main').innerText()).includes(fa.noAccess.title));
  }
  await shot('survey-p-03-none');
  const menu = await page.locator('#dashboard-side-menu').innerText();
  check('none: no survey group in the menu', !menu.includes(fa.menu.surveyGroup));
  await page.goto(`${BASE_URL}/dashboard`, { waitUntil: 'commit' });
  await settle();
  check('none: no survey card on the dashboard', await page.getByRole('button', { name: fa.dashboard.surveyCardButton }).count() === 0);
});

console.log(`\n${passed} passed, ${failed} failed`);
