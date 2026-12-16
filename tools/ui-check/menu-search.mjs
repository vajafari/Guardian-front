// Live check of the side-menu search: matching (own title, group title, Arabic/Persian letter variants, half-space),
// keyboard (Enter, arrows, Escape), clear button, permission filtering, fa/en/ar and dark mode.
// Needs: dev server, backend, GUARDIAN_UI_USER/PASSWORD (admin), GUARDIAN_UI_TEST_PASSWORD (pw_check_none user,
// see setup-permission-users.mjs).
// node tools/ui-check/menu-search.mjs
import { readFileSync } from 'node:fs';
import { BASE_URL, openSession } from './session.mjs';

const locales = Object.fromEntries(['fa', 'en', 'ar'].map((language) => [language,
  JSON.parse(readFileSync(new URL(`../../src/i18n/locales/${language}.json`, import.meta.url), 'utf8'))]));
const FIN_KEYS = ['finSetup', 'chargePlans', 'serviceBillingTypes', 'chargeIssues', 'serviceBillings', 'lateFeeRuns', 'cashAccounts',
  'cashTransfers', 'fundTransfers', 'receipts', 'buildingDeposits', 'unidentifiedDeposits', 'forgivenesses', 'cheques', 'chequeFates',
  'partyPayments', 'expenseInvoices', 'payrolls', 'journalEntries'];
const results = [];

function check(name, ok, detail = '') {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`);
}

async function open(t, options = {}) {
  const session = await openSession(options);
  const errors = [];
  session.page.on('pageerror', (error) => errors.push(error.message));
  const grid = session.page.waitForResponse((r) => r.url().includes('/Person/GridView'));
  await session.page.goto(`${BASE_URL}/persons`, { waitUntil: 'commit' });
  await grid;
  const search = session.page.getByRole('searchbox', { name: t.menu.search });
  await search.waitFor();
  return { ...session, errors, search };
}

const resultItems = (page) => page.locator('#side-menu-search-results .menu-item');
const resultTexts = async (page) => (await resultItems(page).allInnerTexts()).map((text) => text.replace(/\s+/g, ' ').trim());

// ---------- fa, admin ----------
{
  const t = locales.fa;
  const { page, search, errors, shot, close } = await open(t);
  check('fa: search box above the menu with its placeholder', await search.getAttribute('placeholder') === t.menu.search);
  check('fa: full menu shown while the box is empty', await page.locator('.menu-collapse').count() >= 8);

  await search.fill('رسید');
  const receiptTexts = await resultTexts(page);
  check('fa: own title matches', receiptTexts.some((text) => text.startsWith(t.menu.receipts)), receiptTexts.join(' | '));
  check('fa: result shows its group', receiptTexts.some((text) => text.includes(t.menu.finGroup)));
  check('fa: groups hidden while searching', await page.locator('.menu-collapse:visible').count() === 0);
  await shot('menu-search-fa-receipts');

  // Typed with Arabic ي/ك and a plain space instead of the half-space of «گروه‌های کاربری».
  await search.fill('گروه هاي كاربري');
  const userGroupTexts = await resultTexts(page);
  check('fa: Arabic letters and space vs half-space still match', userGroupTexts.length === 1
    && userGroupTexts[0].startsWith(t.menu.userGroups), userGroupTexts.join(' | '));
  await search.fill('گروههای');
  check('fa: word typed without the half-space matches', (await resultTexts(page)).some((text) => text.startsWith(t.menu.userGroups)));

  await search.fill(t.menu.finGroup);
  const finTexts = await resultTexts(page);
  const missingFin = FIN_KEYS.filter((key) => !finTexts.some((text) => text.startsWith(t.menu[key])));
  check('fa: group title lists all of its pages', missingFin.length === 0, `results ${finTexts.length}, missing ${missingFin.join(',')}`);
  await shot('menu-search-fa-group');

  await search.fill('رسید دریافت مالی');
  check('fa: several words must all match (title + group)', (await resultTexts(page)).length === 1);

  await search.fill('zzzz');
  check('fa: no results message', await page.locator('#side-menu-search-results').innerText() === t.menu.noResults);
  check('fa: result count announced', (await page.locator('[role=search] [aria-live]').innerText()) === t.menu.resultsCount.replace('{{total}}', '0'));

  // Enter opens the first result.
  await search.fill(t.menu.receipts);
  await search.press('Enter');
  await page.waitForURL('**/fin/receipts');
  await page.waitForTimeout(500); // the active class follows the route a render later
  check('fa: Enter opens the first result', page.url().endsWith('/fin/receipts'));
  check('fa: query kept after navigation, current page marked active',
    await search.inputValue() === t.menu.receipts
    && await resultItems(page).first().evaluate((el) => el.classList.contains('menu-item-active')));

  // Arrows move between results and back to the box; Enter on a focused result opens it.
  await search.fill('کاربر');
  const userTexts = await resultTexts(page);
  await search.press('ArrowDown');
  const focused = () => page.evaluate(() => (document.activeElement instanceof HTMLElement ? document.activeElement.innerText : '')
    .replace(/\s+/g, ' ').trim());
  const first = await focused();
  await page.keyboard.press('ArrowDown');
  const second = await focused();
  check('fa: ArrowDown moves into and through the results', first === userTexts[0] && second === userTexts[1], `${first} / ${second}`);
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  check('fa: ArrowUp from the first result returns to the box', await search.evaluate((el) => el === document.activeElement));
  await search.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  const target = (await resultTexts(page))[1];
  await page.keyboard.press('Enter');
  await page.waitForURL((url) => !url.pathname.endsWith('/fin/receipts'));
  const expectedPath = target.startsWith(t.menu.users) ? '/users' : '/user-groups';
  check('fa: Enter on a focused result opens it', new URL(page.url()).pathname === expectedPath, `${target} → ${page.url()}`);

  // Escape inside the results clears the search and returns focus to the box.
  await resultItems(page).first().focus();
  await page.keyboard.press('Escape');
  check('fa: Escape in the results clears and refocuses the box', await search.inputValue() === ''
    && await search.evaluate((el) => el === document.activeElement) && await page.locator('.menu-collapse').count() >= 8);

  await search.fill('رسید');
  await search.press('Escape');
  check('fa: Escape in the box clears it', await search.inputValue() === '');

  await search.fill('رسید');
  await page.getByRole('button', { name: t.menu.clearSearch }).click();
  check('fa: clear button empties the box and keeps focus there', await search.inputValue() === ''
    && await search.evaluate((el) => el === document.activeElement));
  check('fa: clear button hidden while empty', await page.getByRole('button', { name: t.menu.clearSearch }).count() === 0);

  // Long titles with their group must fit the narrow menu; the page title is truncated after the group name.
  await search.fill('گزارش');
  const overflow = await page.locator('#side-menu-search-results').evaluate((box) => box.scrollWidth > box.clientWidth + 1);
  check('fa: results fit the menu width', !overflow);
  const truncatedTitles = await resultItems(page).evaluateAll((items) => items
    .filter((item) => { const title = item.querySelectorAll('span')[0]; return title.scrollWidth > title.clientWidth + 1; })
    .map((item) => item.innerText));
  check('fa: page titles are not cut at the default menu width', truncatedTitles.length === 0, truncatedTitles.join(' | '));
  await shot('menu-search-fa-reports');
  check('fa: no page errors', errors.length === 0, errors.join(' | '));
  await close();
}

// ---------- en, dark ----------
{
  const t = locales.en;
  const { page, search, errors, shot, close } = await open(t, { locale: 'en-US', colorScheme: 'dark' });
  await search.fill('USER');
  const texts = await resultTexts(page);
  check('en: case-insensitive match', texts.some((text) => text.startsWith(t.menu.users)) && texts.some((text) => text.startsWith(t.menu.userGroups)),
    texts.join(' | '));
  await shot('menu-search-en-dark');
  check('en: no page errors', errors.length === 0, errors.join(' | '));
  await close();
}

// ---------- ar ----------
{
  const t = locales.ar;
  const { page, search, errors, shot, close } = await open(t, { locale: 'ar-SA' });
  // Typed without the hamza/alif variants used in the Arabic titles.
  const plain = t.menu.users.replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه');
  await search.fill(plain);
  const texts = await resultTexts(page);
  check('ar: letter variants match', texts.some((text) => text.startsWith(t.menu.users)), `${plain} → ${texts.join(' | ')}`);
  await shot('menu-search-ar');
  check('ar: no page errors', errors.length === 0, errors.join(' | '));
  await close();
}

// ---------- fa, pw_check_none (persons menu only) ----------
if (process.env.GUARDIAN_UI_TEST_PASSWORD) {
  const t = locales.fa;
  const { page, search, close } = await open(t, { user: 'pw_check_none', password: process.env.GUARDIAN_UI_TEST_PASSWORD });
  await search.fill(t.menu.finGroup);
  check('pw_check_none: pages without access are not found', await page.locator('#side-menu-search-results').innerText() === t.menu.noResults);
  await search.fill(t.menu.persons);
  const texts = await resultTexts(page);
  check('pw_check_none: accessible page is found', texts.length === 1 && texts[0].startsWith(t.menu.persons), texts.join(' | '));
  await close();
} else {
  console.log('SKIP  pw_check_none checks (GUARDIAN_UI_TEST_PASSWORD not set)');
}

const failed = results.filter((result) => !result.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
