// Live check of the settings page (`/settings`): its four tabs and their address, «تنظیمات سیستم» (one save for two endpoints, the lock of the sign-in, number
// formats with their example, discard, the limits, a refusal of the server) and «مجوز استفاده» (validity, meters, modules, the two updates with their
// refusals, and the menu that follows the new licence), en dark / ar / 390 px, the messages of the sign-in page, and a view-only user.
// The system settings are saved for real and put back. The answers about the licence are made here, so the check never changes the licence of the server.
// Needs GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD (admin), GUARDIAN_API_URL and GUARDIAN_UI_URL. With GUARDIAN_UI_VIEWER, a user who may only view menu 99,
// and GUARDIAN_UI_TEST_PASSWORD the permission part runs too.
// node tools/ui-check/settings-page.mjs
import { BASE_URL, browserPart } from './session.mjs';
import { createResults, fill, fitsSideways, locales, signIn } from './access-world.mjs';

const results = createResults();
const { check, finish } = results;
const api = await signIn();
const CONFIG = '/api/core/Config';
const SETUP = '/api/fin/FinSetup';
const before = { setting: await api(`${CONFIG}/GetSystemConfig`), formats: await api(`${SETUP}/NumberFormats`) };
const putBack = async () => {
  await api(`${CONFIG}/SaveSystemConfig`, before.setting);
  await api(`${SETUP}/NumberFormatSave`, before.formats.map(({ formType, format }) => ({ formType, format })));
};

const open = (page, path) => page.goto(`${BASE_URL}${path}`, { waitUntil: 'commit' });
const tab = (page, t, name) => page.getByRole('tab', { name: t.settings.tabs[name], exact: true });
/** The app's button is off with its look and `preventDefault`, not with the `disabled` attribute. */
const isOff = (button) => button.evaluate((element) => element.classList.contains('cursor-not-allowed'));
const isoDay = (days) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
const number = (value, language = 'fa') => new Intl.NumberFormat(language).format(value);

const LICENCE = {
  modules: 1 | 2 | 8 | 16 | 256, serialNumber: 77, customerName: 'مجتمع آزمایشی', expireDate: isoDay(200), personCount: 100, deviceCount: 10, totalDeviceCount: 20,
  supremaProducerVersions: [2], accountingMode: 2, activeProducers: 2 | 16 | 32, customerNumber: 'C-77', licenseIssueDate: '2026-12-01T08:00:00Z',
  isLicenseServerAddressSet: true, usedPersonCount: 40, usedDeviceCount: 9, usedTotalDeviceCount: 20,
};
/** Answers about the licence; `state` may be changed while the page is open. An update that is accepted puts `state.next` in place. */
async function mockLicence(page, state) {
  const headers = { 'access-control-allow-origin': new URL(BASE_URL).origin, 'access-control-allow-credentials': 'true', 'access-control-allow-headers': '*, authorization, content-type, x-time-contract' };
  const answer = (route, json, status = 200) => route.fulfill({ status, headers, json });
  state.uploads = [];
  await page.route('**/GeneralInfo/GetApplicationInfo', (route) => answer(route, state.info));
  await page.route('**/api/core/License/**', (route) => {
    const request = route.request();
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    state.uploads.push({ url: request.url(), body: request.postData() ?? '' });
    if (state.refusal) return answer(route, { errorCodes: [state.refusal] }, 500);
    state.info = state.next;
    return answer(route, null);
  });
  return state;
}

const parts = [];
const part = (name, run, options) => parts.push(() => browserPart(results, name, run, options));

part('tabs', async ({ page }) => {
  const t = locales.fa;
  await open(page, '/dashboard');
  await page.getByRole('link', { name: t.menu.settings, exact: true }).or(page.getByRole('menuitem', { name: t.menu.settings, exact: true })).or(page.getByText(t.menu.settings, { exact: true })).first().click();
  await page.waitForURL('**/settings');
  await page.locator('#passwordMinLength').waitFor();
  check('the menu opens «تنظیمات» on the system settings', await page.getByRole('heading', { level: 1 }).innerText() === t.settings.title
    && await tab(page, t, 'system').getAttribute('aria-selected') === 'true');
  await page.locator('#passwordMinLength').fill('44');
  await tab(page, t, 'rules').click();
  await page.getByRole('button', { name: fill(t.notifications.addForEvent, { event: '' }).trim() }).first().waitFor();
  check('another tab is in the address', page.url().endsWith('/settings?tab=rules'), page.url());
  await tab(page, t, 'system').click();
  check('what was typed is still there after another tab', await page.locator('#passwordMinLength').inputValue() === '44');
  await open(page, '/settings/notifications');
  await page.waitForURL('**/settings?tab=rules');
  check('the old address of the notification rules opens their tab', await tab(page, t, 'rules').getAttribute('aria-selected') === 'true');
});

// The only part that saves, so that two parts never write the settings at the same time.
part('system settings', async ({ page, shot, apiLog }) => {
  const t = locales.fa;
  const s = t.systemSettings;
  await open(page, '/settings');
  const save = page.getByRole('button', { name: s.save, exact: true });
  const field = (id) => page.locator(`#${id}`);
  await field('passwordMinLength').waitFor();
  const posts = () => apiLog.filter(({ method, url }) => method === 'POST' && /SaveSystemConfig|NumberFormatSave/u.test(url)).map(({ url }) => url.split('/').pop());
  check('nothing to save: the button is off', await isOff(save));

  await field('passwordMinLength').fill('9');
  await field('disableInactiveUserIntervalInDays').fill('400');
  await page.getByRole('checkbox', { name: s.fields.passwordNumbers, exact: true }).setChecked(!before.setting.passwordNumbers);
  await page.getByRole('checkbox', { name: s.fields.isParkingAntiPassbackActive }).setChecked(!before.setting.isParkingAntiPassbackActive);
  await field('loginRetryMode').selectOption('1');
  check('without a lock its two fields are not there', await field('loginMaxRetryCount').count() === 0 && await field('loginInactiveTimeInMinutes').count() === 0);
  await field('loginRetryMode').selectOption('2');
  check('the lock starts with numbers that work', Number(await field('loginMaxRetryCount').inputValue()) > 0 && Number(await field('loginInactiveTimeInMinutes').inputValue()) > 0);
  await field('loginMaxRetryCount').fill('7');
  await field('loginInactiveTimeInMinutes').fill('20');
  check('the save bar says that something is not saved, and is in view', await page.getByText(s.unsaved).isVisible()
    && await save.evaluate((button) => button.getBoundingClientRect().bottom <= window.innerHeight));
  await shot('settings-system-unsaved');
  await save.click();
  await page.getByText(s.saved).waitFor();
  check('only the changed part is sent', posts().join() === 'SaveSystemConfig', posts().join());
  let setting = await api(`${CONFIG}/GetSystemConfig`);
  const expected = { ...before.setting, passwordMinLength: 9, disableInactiveUserIntervalInDays: 400, passwordNumbers: !before.setting.passwordNumbers,
    isParkingAntiPassbackActive: !before.setting.isParkingAntiPassbackActive, loginRetryMode: 2, loginMaxRetryCount: 7, loginInactiveTimeInMinutes: 20 };
  check('the settings are saved and the others stay', JSON.stringify(setting) === JSON.stringify(expected), JSON.stringify(setting));

  const formatField = field('number-format-9');
  await formatField.fill('REC/{yyyy}/{000}');
  const year = new Intl.DateTimeFormat('en-u-ca-persian', { year: 'numeric' }).format(new Date()).match(/\d+/u)[0];
  check('the example of a number follows the typing', (await field('number-format-9-example').innerText()).includes(`REC/${year}/001`), await field('number-format-9-example').innerText());
  await formatField.fill('REC/{yyyy}');
  check('a format without a counter has no example', await field('number-format-9-example').innerText() === s.numberExampleNone);
  await save.click();
  check('a format without a counter is not sent', await formatField.evaluate((input) => input.validity.patternMismatch) && posts().length === 1);
  await formatField.fill(`${'A'.repeat(31)}{000}`);
  await save.click();
  await page.getByText(s.errors['number-format-invalid']).waitFor();
  check('more than 30 fixed characters: the server refuses and the page says why', posts().length === 2);
  await formatField.fill('REC/{yyyy}/{000}');
  await save.click();
  await page.getByText(s.saved).waitFor();
  const formats = await api(`${SETUP}/NumberFormats`);
  check('one number format is saved and the others stay', formats.every(({ formType, format }, index) => format === (formType === 9 ? 'REC/{yyyy}/{000}' : before.formats[index].format)));

  await field('passwordMinLength').fill('2');
  await save.click();
  check('a number under its limit is not sent', await field('passwordMinLength').evaluate((input) => input.validity.rangeUnderflow) && posts().length === 3, posts().join());
  await page.getByRole('button', { name: s.discard }).click();
  check('discard brings the saved values back', await field('passwordMinLength').inputValue() === '9' && await isOff(save));
  await page.reload({ waitUntil: 'commit' });
  await field('passwordMinLength').waitFor();
  check('after a reload the saved values are shown', await field('passwordMinLength').inputValue() === '9' && await field('loginMaxRetryCount').inputValue() === '7'
    && await formatField.inputValue() === 'REC/{yyyy}/{000}');
});

part('licence', async ({ page, shot }) => {
  const t = locales.fa;
  const l = t.license;
  const state = await mockLicence(page, { info: LICENCE, next: { ...LICENCE, modules: 1, accountingMode: 1, activeProducers: 16 | 32 } });
  await open(page, '/settings?tab=license');
  const panel = page.getByRole('tabpanel');
  await panel.getByRole('meter').first().waitFor();
  const text = await panel.innerText();
  check('the band shows the customer, the numbers and the days left', [LICENCE.customerName, LICENCE.customerNumber, '77', fill(l.status.valid, { days: number(200) }),
    t.applicationInfo.accountingModes['2']].every((value) => text.includes(value)), text.slice(0, 300));
  check('the meters: room left, almost full, full', text.includes(fill(l.usage.left, { left: number(60) })) && text.includes(fill(l.usage.nearlyFull, { left: number(1) })) && text.includes(l.usage.full));
  const states = async (names) => Object.fromEntries(await Promise.all(Object.entries(names).map(async ([flag, name]) => [flag,
    (await panel.getByRole('listitem').filter({ has: page.getByText(name, { exact: true }) }).innerText()).includes(t.applicationInfo.notLicensed) ? 0 : 1])));
  check('the modules that were bought are marked', JSON.stringify(await states(t.applicationInfo.modules)) === JSON.stringify({ 1: 1, 2: 1, 4: 0, 8: 1, 16: 1, 64: 0, 256: 1 }));
  check('the producers too, Suprema with its version', JSON.stringify(await states(t.applicationInfo.producers)) === JSON.stringify({ 1: 0, 2: 1, 4: 0, 8: 0, 16: 1, 32: 1 })
    && text.includes(fill(t.applicationInfo.supremaVersion, { version: number(2) })));
  const menu = () => page.getByRole('navigation').or(page.locator('aside')).first().innerText();
  const moduleGroups = [t.menu.parkingGroup, t.menu.visitorGroup, t.menu.finGroup, t.menu.reportsGroup];
  const shownGroups = async () => {
    const lines = (await menu()).split('\n');
    return moduleGroups.filter((name) => lines.includes(name));
  };
  check('the menu has the groups of the modules', (await shownGroups()).length === moduleGroups.length, (await shownGroups()).join());
  await shot('settings-licence');

  const fromServer = page.getByRole('button', { name: l.server.button });
  for (const [code, name] of [[5606, 'server-failed'], [5604, 'older-than-current'], [5608, 'too-many-persons'], [5609, 'too-many-devices'], [5607, 'file-not-written']]) {
    state.refusal = code;
    await fromServer.click();
    await page.getByText(l.errors[name]).waitFor();
  }
  check('a refused update from the server says why and the page stays', !await isOff(fromServer) && (await menu()).includes(t.menu.parkingGroup));
  const file = page.locator('input[type=file]');
  const choose = (content) => file.setInputFiles({ name: 'License.bin', mimeType: 'application/octet-stream', buffer: Buffer.from(content) });
  for (const [code, name] of [[5600, 'file-invalid'], [5602, 'customer-mismatch'], [5603, 'expired'], [5601, 'public-key-invalid']]) {
    state.refusal = code;
    await choose('wrong');
    await page.getByText(l.errors[name]).waitFor();
  }
  check('a refused file says why', state.uploads.at(-1).url.endsWith('/UpdateFromFile') && state.uploads.at(-1).body.includes('name="file"'));

  state.refusal = null;
  await choose('good');
  await page.getByText(l.updated).waitFor();
  check('after an update the page is opened again on the same tab', page.url().endsWith('/settings?tab=license'), page.url());
  const menuAfter = await menu();
  check('the groups of the returned modules are gone from the menu', (await shownGroups()).length === 0 && menuAfter.includes(t.menu.propertyGroup), menuAfter);
  await tab(page, t, 'system').click();
  await page.locator('#passwordMinLength').waitFor();
  check('without the parking module its settings are not shown', await page.locator('#openDoorEventProcessIntervalInSecond').count() === 0);
  check('without the accounting module the number formats are not shown', await page.locator('[id^=number-format-]').count() === 0);
  await page.getByPlaceholder(t.menu.search ?? '').or(page.locator('aside input, nav input')).first().fill(t.menu.elevators);
  check('a page of a returned module is not found in the menu search either', !(await menu()).split('\n').includes(t.menu.elevators));
  await page.getByPlaceholder(t.menu.search ?? '').or(page.locator('aside input, nav input')).first().fill(t.menu.receipts);
  check('nor a page of accounting', !(await menu()).split('\n').includes(t.menu.receipts));
  await open(page, '/settings');
  await page.locator('#passwordMinLength').waitFor();
  state.info = { ...state.info, usedPersonCount: 41 };
  await tab(page, t, 'license').click();
  await panel.locator('[role=meter][aria-valuenow="41"]').waitFor();
  check('opening the tab counts the persons again', true);
  await page.reload({ waitUntil: 'commit' });
  await panel.getByRole('meter').first().waitFor();
  check('«the new licence is in place» is said once', await page.getByText(l.updated).count() === 0);
  state.next = LICENCE;
  await fromServer.click();
  await page.getByText(l.updated).waitFor();
  check('an update from the server brings the modules back', (await shownGroups()).length === moduleGroups.length, (await shownGroups()).join());
});

part('licence states', async ({ page, shot }) => {
  const t = locales.fa;
  const l = t.license;
  const state = await mockLicence(page, {});
  const band = async (expireDate) => {
    state.info = { ...LICENCE, expireDate, isLicenseServerAddressSet: false, licenseIssueDate: null };
    await open(page, '/settings?tab=license');
    await page.getByRole('meter').first().waitFor();
    return page.getByRole('region', { name: l.summary }).innerText();
  };
  check('close to its end', (await band(isoDay(5))).includes(fill(l.status.ending, { days: number(5) })));
  check('without the address of the company the first way is off and says why', await isOff(page.getByRole('button', { name: l.server.button })) && await page.getByText(l.server.noAddress).isVisible());
  await shot('settings-licence-ending');
  check('on its end date it is over', (await band(isoDay(0))).includes(l.status.expired));
  check('no end date', (await band(null)).includes(l.status.noEnd));
});

part('sign-in messages', async ({ page }) => {
  const t = locales.fa;
  const headers = { 'access-control-allow-origin': new URL(BASE_URL).origin, 'access-control-allow-credentials': 'true' };
  for (const [code, name] of [[22, 'license-expired'], [68, 'license-missing']]) {
    await page.route('**/api/core/Auth/Token', (route) => (route.request().method() === 'OPTIONS' ? route.continue() : route.fulfill({ status: 500, headers, json: { errorCodes: [code] } })));
    await open(page, '/login');
    await page.locator('#username').fill('someone');
    await page.locator('#password').fill('secret');
    await page.locator('button[type=submit]').click();
    await page.getByText(t.errors[name]).waitFor();
    await page.unroute('**/api/core/Auth/Token');
  }
  check('the sign-in page says when the licence has ended or is missing', true);
}, { login: false });

for (const [name, language, options] of [['en dark', 'en', { colorScheme: 'dark' }], ['ar', 'ar', {}], ['390 px', 'fa', { width: 390 }]]) {
  part(name, async ({ page, shot }) => {
    await mockLicence(page, { info: LICENCE });
    if (options.width) await page.evaluate(() => localStorage.setItem('guardian.sidebar', 'closed'));
    for (const [id, ready] of [['system', '#passwordMinLength'], ['license', '[role=meter]']]) {
      await open(page, `/settings?tab=${id}`);
      await page.locator(ready).first().waitFor();
      const text = await page.locator('main').innerText();
      check(`${name}: every text of «${id}» is translated and nothing is wider than the page`, !/\b(settings|systemSettings|license|applicationInfo)\.[a-z]/u.test(text) && await fitsSideways(page.locator('main')));
      await shot(`settings-${id}-${name.replace(' ', '-')}`);
    }
  }, { language, ...options });
}

const viewer = process.env.GUARDIAN_UI_VIEWER;
if (viewer) part('view only', async ({ page }) => {
  const t = locales.fa;
  await open(page, '/settings');
  await page.locator('#passwordMinLength').waitFor();
  check('view only: the system settings are shown, off and without a save button', await page.locator('#passwordMinLength').isDisabled() && await page.getByText(t.systemSettings.introReadOnly).isVisible()
    && await page.getByRole('button', { name: t.systemSettings.save, exact: true }).count() === 0);
  await tab(page, t, 'license').click();
  await page.getByRole('meter').first().waitFor();
  check('view only: the licence is shown without the two updates', await page.getByText(t.license.sections.update).count() === 0 && await page.locator('input[type=file]').count() === 0);
}, { user: viewer, password: process.env.GUARDIAN_UI_TEST_PASSWORD });

try {
  // Four browsers at a time.
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (parts.length) await parts.shift()();
  }));
} finally {
  await putBack();
}
finish();
