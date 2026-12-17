// The dev server's certificate is trusted by the browser: Edge opens https://localhost:5173 WITHOUT ignoring certificate errors
// (session.mjs does ignore them), signs in against the backend (also https, its own certificate) and loads a page — no certificate
// error, no failed request, no CORS error. Run: GUARDIAN_UI_USER=... GUARDIAN_UI_PASSWORD=... node tools/ui-check/trusted-certificate.mjs
import { chromium } from 'playwright-core';
import { BASE_URL } from './session.mjs';

const results = [];
const check = (name, ok, detail = '') => {
  results.push(ok);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`);
};

const browser = await chromium.launch({ channel: 'msedge', headless: true });
const context = await browser.newContext({ ignoreHTTPSErrors: false, locale: 'fa-IR' });
const page = await context.newPage();
const problems = [];
// a request cut off by the next navigation (ERR_ABORTED, e.g. the favicon) is not a failure
page.on('requestfailed', (request) => { if (request.failure()?.errorText !== 'net::ERR_ABORTED') problems.push(`${request.method()} ${request.url()} — ${request.failure()?.errorText}`); });
page.on('console', (message) => { if (message.type() === 'error') problems.push(`console: ${message.text()}`); });
try {
  const response = await page.goto(`${BASE_URL}/login`, { waitUntil: 'commit' });
  await page.waitForSelector('#username', { timeout: 20000 });
  check('the login page opens over https with no certificate error', response?.ok() === true, `${response?.status()} ${page.url()}`);
  const security = await response.securityDetails();
  check('the page certificate is the trusted localhost one', security?.subjectName === 'localhost', JSON.stringify({ subject: security?.subjectName, issuer: security?.issuer, validTo: security?.validTo }));

  await page.fill('#username', process.env.GUARDIAN_UI_USER);
  await page.fill('#password', process.env.GUARDIAN_UI_PASSWORD);
  const tokenResponse = page.waitForResponse((r) => r.url().includes('/Auth/Token'), { timeout: 20000 });
  await page.click('button[type=submit]');
  const token = await tokenResponse;
  check('the backend (https, its own certificate) answers the sign-in with no CORS or certificate error', token.ok(), `${token.status()} ${token.url()}`);
  await page.waitForURL('**/dashboard', { timeout: 20000 });
  check('the app reaches the dashboard', page.url().endsWith('/dashboard'), page.url());

  const rows = page.waitForResponse((r) => r.url().includes('/GridView') || r.url().includes('GridViewData'), { timeout: 20000 });
  await page.goto(`${BASE_URL}/persons`, { waitUntil: 'commit' });
  const grid = await rows;
  check('a page loads its data from the backend', grid.ok(), `${grid.status()} ${new URL(grid.url()).pathname}`);
  check('no failed request and no console error on the way', problems.length === 0, problems.join(' | '));
} finally {
  await browser.close();
}
const failed = results.filter((ok) => !ok).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
if (failed) process.exitCode = 1;
