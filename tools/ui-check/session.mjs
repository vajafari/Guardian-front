// Shared setup for Claude's live UI checks (Playwright driving the installed Microsoft Edge).
// Usage from a check script in this folder:
//   import { openSession } from './session.mjs';
//   const { page, shot, close } = await openSession();
//   await page.goto(`${BASE_URL}/persons`, { waitUntil: 'commit' });
//   await shot('persons');
//   await close();
// Credentials come from the environment (never commit them):
//   GUARDIAN_UI_USER, GUARDIAN_UI_PASSWORD, optional GUARDIAN_UI_URL (default https://localhost:5173).
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

export const BASE_URL = process.env.GUARDIAN_UI_URL ?? 'https://localhost:5173';
export const OUT_DIR = join(dirname(fileURLToPath(import.meta.url)), 'out');

export async function openSession({
  login = true, user, password, locale = 'fa-IR', colorScheme = 'light', headless = true, timezoneId, cameras = 0,
} = {}) {
  mkdirSync(OUT_DIR, { recursive: true });
  // `cameras`: so many fake cameras that the browser gives without asking, each with a moving picture of its own.
  // Without `--disable-gpu` a fake camera that was shown once cannot be opened again in headless Edge.
  const args = cameras > 0 ? [`--use-fake-device-for-media-stream=device-count=${cameras}`, '--use-fake-ui-for-media-stream', '--disable-gpu'] : [];
  const browser = await chromium.launch({ channel: 'msedge', headless, args });
  const context = await browser.newContext({
    ignoreHTTPSErrors: true,
    locale,
    colorScheme,
    timezoneId, // e.g. 'Europe/London' to check date conversion outside the server's zone
    viewport: { width: 1440, height: 900 },
  });
  const page = await context.newPage();
  const apiLog = [];
  page.on('response', (response) => {
    const url = response.url();
    if (url.includes('/api/') && !url.includes('/src/')) {
      apiLog.push({ status: response.status(), method: response.request().method(), url });
    }
  });
  page.on('pageerror', (error) => console.log('PAGE ERROR', error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') console.log('CONSOLE ERROR', message.text());
  });

  if (login) {
    const userId = user ?? process.env.GUARDIAN_UI_USER;
    const secret = password ?? process.env.GUARDIAN_UI_PASSWORD;
    if (!userId || !secret) throw new Error('Set GUARDIAN_UI_USER and GUARDIAN_UI_PASSWORD');
    // 'commit' rather than 'load': the load event can hang on the Vite dev server.
    await page.goto(`${BASE_URL}/login`, { waitUntil: 'commit' });
    await page.waitForSelector('#username');
    await page.fill('#username', userId);
    await page.fill('#password', secret);
    await page.click('button[type=submit]');
    await page.waitForURL('**/dashboard', { timeout: 15000 });
  }

  return {
    browser,
    context,
    page,
    apiLog,
    shot: (name) => page.screenshot({ path: join(OUT_DIR, `${name}.png`), fullPage: true }),
    close: () => browser.close(),
  };
}

/**
 * Runs a part of a check in a browser of its own, so that the parts of a check can run at the same time. `results` comes from
 * `createResults` (access-world.mjs), `language` is the language of the page, `width` its width; the other options are those of `openSession`.
 */
export async function browserPart({ check, section }, name, run, { language = 'fa', width, ...options } = {}) {
  const start = Date.now();
  await section(name, async () => {
    const session = await openSession(options);
    try {
      const { page } = session;
      page.setDefaultTimeout(10000);
      if (language !== 'fa') await page.evaluate((code) => localStorage.setItem('guardian.language', code), language);
      if (width) await page.setViewportSize({ width, height: 900 });
      const pageErrors = [];
      page.on('pageerror', (error) => pageErrors.push(error.message));
      await run(session);
      check(`${name}: no page error`, pageErrors.length === 0, pageErrors.join(' | '));
    } catch (error) {
      await session.shot(`stopped-${name.replace(/[^a-z0-9]+/gi, '-')}`).catch(() => {});
      throw error;
    } finally {
      await session.close();
    }
  });
  console.log(`     (${name}: ${Math.round((Date.now() - start) / 1000)} s)`);
}
