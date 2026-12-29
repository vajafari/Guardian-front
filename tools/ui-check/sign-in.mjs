// Live check of the sign-in page (/login): every try carries the id of this browser, which stays after a reload and a sign-out (the
// backend counts the wrong passwords per id), a wrong password never signs in however often it is tried, and each refusal has its own
// message in the three languages; the form of a password that must be changed sends its captcha with its cookie. The refusals that need a
// system setting (the temporary lock) or a special account (expired, password to be changed) are answered by this script, everything else
// by the backend. No password is changed.
// Needs GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD and GUARDIAN_UI_URL.
// node tools/ui-check/sign-in.mjs
import { createResults, fitsSideways, locales } from './access-world.mjs';
import { BASE_URL, openSession } from './session.mjs';

const { check, section, finish } = createResults();
const { GUARDIAN_UI_USER: user, GUARDIAN_UI_PASSWORD: password } = process.env;
const WRONG_TRIES = 6;
const isTokenCall = (request) => request.method() === 'POST' && request.url().endsWith('/Auth/Token');

/** A browser of its own on the login page, with the id that each of its sign-ins carried. */
async function openLogin({ language = 'fa', ...options } = {}) {
  const session = await openSession({ login: false, ...options });
  const { page } = session;
  const ids = [];
  page.on('request', (request) => { if (isTokenCall(request)) ids.push(request.headers()['x-pds-connection-id']); });
  await page.addInitScript((code) => localStorage.setItem('guardian.language', code), language);
  const open = async () => {
    await page.goto(`${BASE_URL}/login`, { waitUntil: 'commit' });
    await page.waitForSelector('#username');
  };
  await open();
  return {
    ...session,
    ids,
    open,
    signIn: async (secret) => {
      await page.fill('#username', user);
      await page.fill('#password', secret);
      const answer = page.waitForResponse((response) => isTokenCall(response.request()));
      await page.click('button[type=submit]');
      return answer;
    },
    stored: (key) => page.evaluate((name) => localStorage.getItem(`guardian.${name}`), key),
    message: async () => (await page.locator('.alert').innerText()).trim(),
  };
}

await section('the id of the browser', async () => {
  const first = await openLogin();
  const { page, ids, signIn, stored, message } = first;
  const answers = [];
  for (let attempt = 0; attempt < WRONG_TRIES; attempt += 1) {
    const answer = await signIn(`${password}x`);
    answers.push(`${answer.status()} ${await message()} ${await stored('token')} ${new URL(page.url()).pathname}`);
  }
  check('a wrong password never signs in', answers.every((text) => text === `500 ${locales.fa.errors['invalid-credentials']} null /login`), answers.join(' | '));
  const id = await stored('loginConnectionId');
  check('every try carries the id of this browser', /^[0-9a-f]{32}$/.test(id) && ids.length === WRONG_TRIES && ids.every((sent) => sent === id), `${id} — ${ids.join(' ')}`);
  await first.open();
  await signIn(`${password}x`);
  check('the id stays after a reload', ids.at(-1) === id, ids.at(-1));
  await signIn(password);
  await page.waitForURL('**/dashboard', { timeout: 15000 });
  check('the right password signs in after the wrong ones, with the same id', ids.at(-1) === id && Boolean(await stored('token')), ids.at(-1));
  await page.locator('header').getByText(new RegExp(user)).click();
  await page.locator('li.menu-item', { hasText: locales.fa.header.logout }).click();
  await page.waitForSelector('#username');
  check('a sign-out keeps the id and drops the session', await stored('loginConnectionId') === id && await stored('token') === null && await stored('refreshToken') === null);
  await signIn(password);
  await page.waitForURL('**/dashboard', { timeout: 15000 });
  check('and the next sign-in carries it again', ids.at(-1) === id, ids.at(-1));
  const second = await openLogin();
  await second.signIn(`${password}x`);
  check('another browser has its own id', /^[0-9a-f]{32}$/.test(second.ids[0]) && second.ids[0] !== id, second.ids[0]);
  await second.close();
  await first.close();
});

await section('a page without https', async () => {
  // such a page has no crypto.randomUUID; the id must not depend on it
  const session = await openLogin();
  await session.page.addInitScript(() => { delete Crypto.prototype.randomUUID; });
  await session.page.evaluate(() => localStorage.removeItem('guardian.loginConnectionId'));
  await session.open();
  await session.signIn(password);
  await session.page.waitForURL('**/dashboard', { timeout: 15000 });
  check('signs in without crypto.randomUUID', await session.page.evaluate(() => crypto.randomUUID === undefined) && /^[0-9a-f]{32}$/.test(session.ids[0]), session.ids[0]);
  await session.close();
});

const REFUSALS = [[1039, 'invalid-credentials'], [1034, 'temporarily-locked'], [1033, 'temporarily-locked'], [1009, 'account-expired']];
for (const [language, options] of [['fa', {}], ['en', { colorScheme: 'dark' }], ['ar', {}]]) {
  await section(`the refusals (${language})`, async () => {
    const session = await openLogin({ language, ...options });
    const { page, signIn, message } = session;
    const texts = locales[language];
    let code;
    await page.route('**/Auth/Token', (route) => route.fulfill({
      status: 500, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': new URL(BASE_URL).origin, 'Access-Control-Allow-Credentials': 'true' },
      body: JSON.stringify({ errorCodes: [code] }),
    }));
    if (language === 'ar') await page.setViewportSize({ width: 390, height: 844 });
    for (const [refusal, key] of REFUSALS) {
      code = refusal;
      await signIn(password);
      const shown = await message();
      check(`${language}: ${refusal} shows its own message`, shown === texts.errors[key], shown);
      if (refusal === 1033) {
        check(`${language}: the message of the lock fits in the card`, await fitsSideways(page.locator('.alert')) && await fitsSideways(page.locator('html')));
        await session.shot(`sign-in-locked-${language}`);
      }
    }
    code = 1051;
    const captcha = page.waitForResponse((response) => response.url().includes('/Captcha/CaptchaImage'));
    await signIn(password);
    await page.waitForSelector('#forceNewPassword');
    check(`${language}: 1051 opens the form of the new password, with its captcha`, (await captcha).ok() && await page.getByText(texts.login.passwordExpiredNotice).isVisible());
    await page.fill('#forceNewPassword', `${password}1`);
    await page.fill('#forceConfirmPassword', `${password}1`);
    await page.fill('#forceSecurityImage', '999'); // never the answer of a captcha, so nothing changes
    const isForceChange = (request) => request.method() === 'POST' && request.url().includes('/ChangePasswordOnForceChangeByUser');
    const refusal = page.waitForResponse((response) => isForceChange(response.request()));
    await page.click('button[type=submit]');
    const { cookie = '' } = await (await refusal).request().allHeaders();
    check(`${language}: the new password goes with the cookie of its captcha`, /(^|; )cidcn=/.test(cookie));
    check(`${language}: a wrong captcha shows its own message`, await message() === texts.errors['invalid-captcha'], await message());
    await session.close();
  });
}

finish();
