// Live check of the system information page (/about) and its startup load (GeneralInfo/GetApplicationInfo, anonymous):
// - the settings are read when the app starts, already on the login page, without a token;
// - the footer's copyright text opens the page; licence, limits, modules, producers and Suprema SDK versions are shown
//   in fa (RTL, Persian digits and calendar) and en (LTR), light and dark;
// - a stubbed answer with an end date and active producers; a failed load shows the error and the retry loads it again;
// - a user without any menu (pw_none) still opens the page.
// Permission check needs GUARDIAN_UI_TEST_PASSWORD and the users of `setup-permission-users.mjs`.
// GUARDIAN_API: the backend the dev server talks to (default https://localhost:44318).
// node tools/ui-check/application-info.mjs
import { readFileSync } from 'node:fs';
import { BASE_URL, openSession } from './session.mjs';

const locales = Object.fromEntries(['fa', 'en'].map((language) => [language,
  JSON.parse(readFileSync(new URL(`../../src/i18n/locales/${language}.json`, import.meta.url), 'utf8'))]));
const dates = await import(new URL('../../src/utils/dateTime.ts', import.meta.url));
const ENDPOINT = '**/api/core/GeneralInfo/GetApplicationInfo';
const results = [];

function check(name, ok, detail = '') {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`);
}

/** The text of the field whose label is given (the <dd> after the <dt>). */
async function field(page, label) {
  const item = page.locator('dl > div').filter({ has: page.locator('dt', { hasText: new RegExp(`^${label.replace(/[()]/g, '\\$&')}$`) }) });
  return (await item.locator('dd').innerText()).trim();
}
/** Labels of the licensed / unlicensed items of a section's list. */
async function flags(page, sectionTitle, t) {
  const items = page.locator('section').filter({ has: page.locator('h2', { hasText: sectionTitle }) }).locator('li');
  const on = [];
  const off = [];
  for (const item of await items.all()) {
    const label = (await item.locator('span').first().innerText()).trim();
    const state = (await item.locator('.sr-only').innerText()).trim();
    (state === t.applicationInfo.licensed ? on : off).push(label);
  }
  return { on, off };
}

// ---------------------------------------------------------------- startup load, anonymous
{
  const { page, close } = await openSession({ login: false });
  const request = page.waitForRequest((r) => r.url().includes('/GeneralInfo/GetApplicationInfo'));
  const response = page.waitForResponse((r) => r.url().includes('/GeneralInfo/GetApplicationInfo'));
  await page.goto(`${BASE_URL}/login`, { waitUntil: 'commit' });
  const sent = await request;
  const answer = await response;
  check('settings are read on the login page, before signing in', answer.status() === 200, String(answer.status()));
  check('the startup request carries no token', !sent.headers().authorization, sent.headers().authorization ?? '');
  await close();
}

// ---------------------------------------------------------------- fa, light: real answer
{
  const t = locales.fa;
  const number = new Intl.NumberFormat('fa');
  const { page, shot, close } = await openSession({ locale: 'fa-IR' });
  const counted = [];
  page.on('request', (r) => r.url().includes('/GeneralInfo/GetApplicationInfo') && counted.push(r.url()));

  await page.goto(`${BASE_URL}/persons`, { waitUntil: 'commit' });
  const link = page.locator('footer a');
  await link.waitFor();
  check('footer copyright is a link to /about', (await link.getAttribute('href')) === '/about', await link.getAttribute('href'));
  check('footer link has a title', (await link.getAttribute('title')) === t.footer.aboutTitle);
  counted.length = 0; // the full page load above read the settings; the link must not read them again
  await link.click();
  await page.waitForURL('**/about');
  await page.getByRole('heading', { name: t.applicationInfo.title, level: 1 }).waitFor();
  check('clicking the copyright opens the system information page', true);
  check('no extra settings request on navigation (loaded once)', counted.length === 0, `requests=${counted.length}`);

  // The backend the UI talks to (VITE_API_BASE_URL of the dev server).
  const info = await (await page.request.get(`${process.env.GUARDIAN_API ?? 'https://localhost:44318'}/api/core/GeneralInfo/GetApplicationInfo`)).json();
  check('customer name', await field(page, t.applicationInfo.fields.customerName) === info.customerName);
  check('serial number in Persian digits', await field(page, t.applicationInfo.fields.serialNumber) === number.format(info.serialNumber),
    await field(page, t.applicationInfo.fields.serialNumber));
  check('no end date', await field(page, t.applicationInfo.fields.expireDate) === t.applicationInfo.noExpireDate);
  check('accounting mode', await field(page, t.applicationInfo.fields.accountingMode) === t.applicationInfo.accountingModes[info.accountingMode]);
  check('person limit, grouped Persian digits', await field(page, t.applicationInfo.fields.personCount) === number.format(info.personCount),
    await field(page, t.applicationInfo.fields.personCount));
  check('active device limit', await field(page, t.applicationInfo.fields.deviceCount) === number.format(info.deviceCount));
  check('all device limit', await field(page, t.applicationInfo.fields.totalDeviceCount) === number.format(info.totalDeviceCount));

  const modules = await flags(page, t.applicationInfo.sections.modules, t);
  const moduleFlags = Object.keys(t.applicationInfo.modules).map(Number);
  const expectedOn = moduleFlags.filter((flag) => (info.modules & flag) === flag).map((flag) => t.applicationInfo.modules[flag]);
  check('licensed modules marked', JSON.stringify(modules.on) === JSON.stringify(expectedOn), modules.on.join('، '));
  check('unlicensed modules listed too', modules.on.length + modules.off.length === moduleFlags.length, modules.off.join('، '));
  const versions = info.supremaProducerVersions.map((v) => t.applicationInfo.supremaVersion.replace('{{version}}', number.format(v)))
    .join(t.applicationInfo.listSeparator);
  check('Suprema SDK versions', await field(page, t.applicationInfo.fields.supremaVersions) === versions, await field(page, t.applicationInfo.fields.supremaVersions));
  if (info.activeProducers === undefined) {
    check('without activeProducers the page says so', await page.getByText(t.applicationInfo.producersUnknown).isVisible());
  }
  check('page is RTL', (await page.locator('html').getAttribute('dir')) === 'rtl');
  await shot('application-info-fa-light');

  // stubbed answer: an end date and the active producers
  await page.route(ENDPOINT, (route) => route.fulfill({
    json: { ...info, expireDate: '2027-03-20', activeProducers: 1 | 2 | 16 | 32, accountingMode: 1, customerName: 'مجتمع مسکونی بسیار طولانی برای آزمودن شکستن متن در کارت اطلاعات سیستم', supremaProducerVersions: [2] },
  }));
  await page.reload({ waitUntil: 'commit' });
  await page.getByRole('heading', { name: t.applicationInfo.title, level: 1 }).waitFor();
  await page.locator('dl').first().waitFor();
  check('end date in the Persian calendar', await field(page, t.applicationInfo.fields.expireDate) === dates.formatApiDate('2027-03-20', 'fa'),
    await field(page, t.applicationInfo.fields.expireDate));
  check('simple accounting mode', await field(page, t.applicationInfo.fields.accountingMode) === t.applicationInfo.accountingModes[1]);
  const producers = await flags(page, t.applicationInfo.sections.producers, t);
  check('active producers marked', JSON.stringify(producers.on) === JSON.stringify([1, 2, 16, 32].map((f) => t.applicationInfo.producers[f])), producers.on.join('، '));
  check('other producers listed as unlicensed', producers.off.length === 2, producers.off.join('، '));
  check('one Suprema version', await field(page, t.applicationInfo.fields.supremaVersions) === t.applicationInfo.supremaVersion.replace('{{version}}', number.format(2)));
  await shot('application-info-fa-stub');

  // failed load → error + retry
  await page.unroute(ENDPOINT);
  await page.route(ENDPOINT, (route) => route.abort());
  await page.reload({ waitUntil: 'commit' });
  const error = page.getByText(t.applicationInfo.loadError);
  await error.waitFor();
  check('failed load shows the error', await error.isVisible());
  await page.unroute(ENDPOINT);
  const again = page.waitForResponse((r) => r.url().includes('/GeneralInfo/GetApplicationInfo'));
  await page.getByRole('button', { name: t.applicationInfo.retry }).click();
  check('retry loads the settings again', (await again).status() === 200);
  await page.locator('dl').first().waitFor();
  check('page filled after the retry', await field(page, t.applicationInfo.fields.customerName) === info.customerName);
  await close();
}

// ---------------------------------------------------------------- en, dark
{
  const t = locales.en;
  const { page, shot, close } = await openSession({ locale: 'en-US', colorScheme: 'dark' });
  await page.evaluate(() => localStorage.setItem('i18nextLng', 'en'));
  await page.goto(`${BASE_URL}/about`, { waitUntil: 'commit' });
  await page.getByRole('heading', { name: t.applicationInfo.title, level: 1 }).waitFor();
  await page.locator('dl').first().waitFor();
  check('en: page is LTR', (await page.locator('html').getAttribute('dir')) === 'ltr');
  check('en: person limit with grouping', await field(page, t.applicationInfo.fields.personCount) === '100,000,000',
    await field(page, t.applicationInfo.fields.personCount));
  check('en: footer text', (await page.locator('footer a').innerText()).includes('All rights reserved'));
  await shot('application-info-en-dark');
  await close();
}

// ---------------------------------------------------------------- a user without any menu
if (process.env.GUARDIAN_UI_TEST_PASSWORD) {
  const t = locales.fa;
  const { page, shot, close } = await openSession({ user: 'pw_none', password: process.env.GUARDIAN_UI_TEST_PASSWORD });
  await page.locator('footer a').click();
  await page.waitForURL('**/about');
  await page.getByRole('heading', { name: t.applicationInfo.title, level: 1 }).waitFor();
  check('pw_none opens the page (no menu needed)', !(await page.getByText(t.noAccess.title).isVisible()));
  await shot('application-info-pw-none');
  await close();
}

const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
