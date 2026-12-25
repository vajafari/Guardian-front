// Live check of the unread system message UI against a test backend: the header bell (count, panel, mark one / all read,
// Escape and outside click, «دیدن همه») and the «اعلان‌های من» page (list, read items stay faded, mark all, empty state).
// It marks the user's messages read for real, so run it on a test database.
// Usage: GUARDIAN_UI_URL=... GUARDIAN_UI_USER=<user with a person and ≥ 8 unread system messages> GUARDIAN_UI_PASSWORD=... \
//        [NTF_INSERT_CMD=<shell command that adds one unread system message for that user>] \
//        [NTF_MANY_USER=<user with more than 99 unread messages>] [NTF_VIEWER_USER=<view-only user with unread messages>] \
//        node tools/ui-check/notifications-inbox.mjs
// NTF_INSERT_CMD checks that the count refreshes when the user comes back to the tab; the other two check the 99+ badge and that
// the bell's buttons stay on a page the user may only view. Every optional user takes GUARDIAN_UI_PASSWORD.
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { BASE_URL, openSession } from './session.mjs';

const fa = JSON.parse(readFileSync(new URL('../../src/i18n/locales/fa.json', import.meta.url), 'utf8'));
const en = JSON.parse(readFileSync(new URL('../../src/i18n/locales/en.json', import.meta.url), 'utf8'));
const n = fa.notifications.inbox;

let passed = 0;
let failed = 0;
function check(name, ok, detail = '') {
  if (ok) passed += 1; else failed += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${!ok && detail ? ` — ${detail}` : ''}`);
}
const faDigits = (value) => new Intl.NumberFormat('fa', { useGrouping: false }).format(value);

async function settle(page) {
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.waitForFunction(() => !document.querySelector('.animate-spin'), null, { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(300);
}
const bell = (page) => page.locator('button[aria-controls="notification-panel"]');
const badge = (page) => page.getByTestId('notification-badge');
const panel = (page) => page.locator('#notification-panel');

const { page, shot, apiLog, close } = await openSession();
page.setDefaultTimeout(20000);
const pageErrors = [];
const dialogs = [];
page.on('pageerror', (error) => pageErrors.push(error.message));
page.on('dialog', (dialog) => { dialogs.push(dialog.message()); void dialog.dismiss(); });
let unreadAnswer = [];
page.on('response', async (response) => {
  if (response.url().includes('/Notification/GetUnreadList') && response.ok()) unreadAnswer = await response.json().catch(() => []);
});

try {
  // --- bell count
  await page.goto(`${BASE_URL}/dashboard`, { waitUntil: 'commit' });
  await badge(page).waitFor();
  await settle(page);
  const firstCount = Number((await badge(page).innerText()).replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));
  check('bell: the badge shows the unread count in Persian digits', firstCount >= 8 && /^[۰-۹]+$/.test(await badge(page).innerText()), await badge(page).innerText());
  check('bell: the label carries the count', (await bell(page).getAttribute('aria-label')).includes(faDigits(firstCount)));

  // --- panel
  await bell(page).click();
  await panel(page).waitFor();
  await settle(page);
  await shot('ntf-01-panel');
  const items = panel(page).locator('li');
  check('panel: at most six messages', await items.count() === 6, String(await items.count()));
  const panelText = await panel(page).innerText();
  check('panel: the rest is counted', panelText.includes(n.more.replace('{{value}}', faDigits(firstCount - 6))), panelText.slice(-120));
  check('panel: future, read and SMS messages are not listed', !/نباید دیده شود/.test(panelText));
  const titles = await items.locator('p.font-semibold').allInnerTexts();
  const expected = [...unreadAnswer]
    .sort((x, y) => Date.parse(y.startDateTime ?? y.createdDateTime) - Date.parse(x.startDateTime ?? x.createdDateTime))
    .slice(0, 6).map((item) => item.title.trim());
  check('panel: newest first', JSON.stringify(titles.map((title) => title.trim())) === JSON.stringify(expected), `${titles.join(' | ')} ≠ ${expected.join(' | ')}`);
  check('panel: the bell says expanded', await bell(page).getAttribute('aria-expanded') === 'true');

  await page.keyboard.press('Escape');
  check('panel: Escape closes it', await panel(page).count() === 0);
  check('panel: focus goes back to the bell', await bell(page).evaluate((element) => element === document.activeElement));

  await bell(page).click();
  await panel(page).waitFor();
  await settle(page);
  const firstTitle = (await items.first().locator('p.font-semibold').innerText()).trim();
  await items.first().getByRole('button', { name: n.markReadOf.replace('{{title}}', firstTitle) }).click();
  await page.waitForFunction((count) => document.querySelector('[data-testid=notification-badge]')?.textContent
    === new Intl.NumberFormat('fa', { useGrouping: false }).format(count), firstCount - 1);
  check('panel: «خواندم» lowers the badge', true);
  check('panel: the read message leaves the panel', !(await panel(page).innerText()).includes(firstTitle));
  check('panel: MarkAsRead answered 200', apiLog.some((entry) => entry.url.includes('MarkAsRead') && entry.status === 200));

  await page.mouse.click(10, 500);
  check('panel: an outside click closes it', await panel(page).count() === 0);

  // --- the page
  await bell(page).click();
  await panel(page).getByRole('link', { name: n.viewAll }).click();
  await page.waitForURL('**/my-notifications');
  check('page: «دیدن همه» closes the panel', await panel(page).count() === 0);
  await page.getByRole('heading', { name: n.title, level: 1 }).waitFor();
  await settle(page);
  await shot('ntf-02-page');
  const rows = page.locator('main li');
  const unread = firstCount - 1;
  check('page: every unread message is listed', await rows.count() === unread, `${await rows.count()} / ${unread}`);
  check('page: the count line', (await page.getByTestId('unread-count-line').innerText()).includes(faDigits(unread)));
  const mainText = await page.locator('main').innerText();
  check('page: the message already read is not listed', !mainText.includes(firstTitle));
  check('page: HTML in a message is shown as text', mainText.includes('<b>Saturday</b>') && mainText.includes('<script>') && dialogs.length === 0);
  const multiLine = rows.filter({ hasText: 'مهلت پرداخت' }).locator('p.whitespace-pre-line');
  check('page: line breaks of the body are kept', (await multiLine.innerText()).split('\n').length >= 3, await multiLine.innerText());

  const second = rows.nth(1);
  const secondTitle = (await second.locator('h2').innerText()).trim();
  await second.getByRole('button', { name: n.markReadOf.replace('{{title}}', secondTitle) }).click();
  await page.locator('main li[data-read=true]').first().waitFor();
  await settle(page);
  check('page: a message read here stays, faded, with «خوانده شد»',
    await page.locator('main li[data-read=true]').count() === 1 && (await page.locator('main li[data-read=true]').innerText()).includes(n.read));
  check('page: and keeps its place', (await rows.nth(1).getAttribute('data-read')) === 'true');
  await page.waitForFunction((count) => document.querySelector('[data-testid=notification-badge]')?.textContent
    === new Intl.NumberFormat('fa', { useGrouping: false }).format(count), unread - 1).catch(() => {});
  check('page: the bell follows', await badge(page).innerText() === faDigits(unread - 1), await badge(page).innerText());
  check('page: the count line follows', (await page.getByTestId('unread-count-line').innerText()).includes(faDigits(unread - 1)));

  if (process.env.NTF_INSERT_CMD) {
    execSync(process.env.NTF_INSERT_CMD, { stdio: 'ignore' });
    await page.waitForTimeout(5500);
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await page.waitForFunction((count) => document.querySelector('[data-testid=notification-badge]')?.textContent
      === new Intl.NumberFormat('fa', { useGrouping: false }).format(count), unread).catch(() => {});
    check('refresh: coming back to the tab brings the new count', await badge(page).innerText() === faDigits(unread), await badge(page).innerText());
    await page.locator('main li', { hasText: 'پیام تازه بعد از بازگشت به برگه' }).waitFor().catch(() => {});
    check('refresh: the page lists the new message and keeps the faded one',
      await page.locator('main li', { hasText: 'پیام تازه بعد از بازگشت به برگه' }).count() === 1 && await page.locator('main li[data-read=true]').count() === 1);
  }

  await page.getByRole('button', { name: n.markAllRead }).click();
  await page.getByText(n.allRead).waitFor();
  await settle(page);
  await shot('ntf-03-page-all-read');
  check('page: «همه را خواندم» fades every message', await page.locator('main li[data-read=false]').count() === 0 && await rows.count() > 0);
  check('page: the badge is gone', await badge(page).count() === 0);
  check('page: «همه را خواندم» is gone', await page.getByRole('button', { name: n.markAllRead }).count() === 0);

  await page.reload({ waitUntil: 'commit' });
  await page.getByText(n.empty).waitFor();
  await settle(page);
  await shot('ntf-04-page-empty');
  check('page: after a reload the empty state shows', await rows.count() === 0 && await page.getByText(n.emptyHint).isVisible());

  await bell(page).click();
  await panel(page).getByText(n.empty).waitFor();
  check('panel: the empty state shows', true);
  check('panel: no «همه را خواندم» without messages', await panel(page).getByRole('button', { name: n.markAllRead }).count() === 0);
  await page.keyboard.press('Escape');

  await page.getByRole('link', { name: fa.notifications.mine }).click();
  await page.waitForURL('**/my-notification-settings');
  check('page: the settings link opens «تنظیمات اعلان من»', true);
} catch (error) {
  check('no unexpected error', false, error.message);
  await shot('ntf-error').catch(() => {});
} finally {
  check('no page errors', pageErrors.length === 0, pageErrors.join(' | '));
  const serverErrors = apiLog.filter((entry) => entry.status >= 500);
  check('no server errors', serverErrors.length === 0, JSON.stringify(serverErrors));
  await close();
}

// --- 99+
if (process.env.NTF_MANY_USER) {
  const session = await openSession({ user: process.env.NTF_MANY_USER, colorScheme: 'dark', locale: 'en-US' });
  try {
    await session.page.goto(`${BASE_URL}/dashboard`, { waitUntil: 'commit' });
    await badge(session.page).waitFor();
    check('99+: the badge is capped', await badge(session.page).innerText() === '99+', await badge(session.page).innerText());
    await bell(session.page).click();
    await panel(session.page).locator('li').first().waitFor();
    await settle(session.page);
    await session.shot('ntf-05-panel-en-dark');
    check('99+: the panel counts the rest in English', (await panel(session.page).innerText()).includes(en.notifications.inbox.more_other.replace('{{value}}', '114')));
  } catch (error) {
    check('99+: no unexpected error', false, error.message);
  } finally {
    await session.close();
  }
}

// --- a view-only page keeps the bell's buttons
if (process.env.NTF_VIEWER_USER) {
  const session = await openSession({ user: process.env.NTF_VIEWER_USER, locale: 'ar' });
  try {
    await session.page.goto(`${BASE_URL}/persons`, { waitUntil: 'commit' });
    await badge(session.page).waitFor();
    await settle(session.page);
    const writeButtonsOnPage = await session.page.locator('main button:has(svg)').count();
    await bell(session.page).click();
    await panel(session.page).locator('li').first().waitFor();
    await settle(session.page);
    await session.shot('ntf-06-panel-ar-viewer');
    const ar = JSON.parse(readFileSync(new URL('../../src/i18n/locales/ar.json', import.meta.url), 'utf8')).notifications.inbox;
    check('viewer: «تحديد كمقروء» stays on a view-only page', await panel(session.page).getByRole('button', { name: new RegExp(ar.markRead) }).count() >= 2,
      String(writeButtonsOnPage));
    check('viewer: «تحديد الكل كمقروء» stays too', await panel(session.page).getByRole('button', { name: ar.markAllRead }).count() === 1);
    await session.page.keyboard.press('Escape');
    await session.page.setViewportSize({ width: 390, height: 844 });
    // The side menu stays open at every width (app-wide); close it to see the page itself.
    const menuToggle = session.page.locator('button[aria-controls="dashboard-side-menu"]');
    if (await menuToggle.getAttribute('aria-expanded') === 'true') await menuToggle.click();
    await bell(session.page).click();
    await panel(session.page).locator('li').first().waitFor();
    await session.page.waitForTimeout(400);
    await session.shot('ntf-07-panel-ar-390');
    const box = await panel(session.page).boundingBox();
    check('390 px: the panel fits the screen', box !== null && box.x >= 0 && box.x + box.width <= 390, JSON.stringify(box));
    await panel(session.page).getByRole('link', { name: ar.viewAll }).click();
    await session.page.waitForURL('**/my-notifications');
    await settle(session.page);
    await session.shot('ntf-08-page-ar-390');
    const overflow = await session.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check('390 px: the page has no sideways scroll', overflow <= 0, String(overflow));
  } catch (error) {
    check('viewer: no unexpected error', false, error.message);
  } finally {
    await session.close();
  }
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
