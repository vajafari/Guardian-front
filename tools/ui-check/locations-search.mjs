// Live check of the search box on the locations page (/locations), the same box the buildings tree has (TreeSearchBox).
// - typing filters the tree at once (no Enter): a location whose title, number or description matches is shown with everything
//   below it (closed until opened by hand), a location with a match below it is shown and opened, the rest is hidden;
// - Persian / Arabic digits find Latin ones and Arabic letter variants find the Persian ones; nothing found → a message;
//   Escape and the × button clear the box and bring the normal tree back; expand all / collapse all work on the shown branches;
// - the edit and «add sub-location» buttons of a found location work; a view-only user sees the box and no write buttons;
// - en (dark), ar and a 360 px window. Read-only: it creates nothing.
// Needs: dev server + backend, GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD (admin), GUARDIAN_UI_TEST_PASSWORD (pw_view_5 = a user
// whose group has view access to the locations menu, code 5; setup-permission-users.mjs 5), optional GUARDIAN_UI_URL /
// GUARDIAN_API_URL. node tools/ui-check/locations-search.mjs
import { readFileSync } from 'node:fs';
import { BASE_URL, openSession } from './session.mjs';

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
const API = process.env.GUARDIAN_API_URL ?? 'https://localhost:44318';
const locales = Object.fromEntries(['fa', 'en', 'ar'].map((language) => [language,
  JSON.parse(readFileSync(new URL(`../../src/i18n/locales/${language}.json`, import.meta.url), 'utf8'))]));
const fa = locales.fa;
const results = [];
const pageErrors = [];

function check(name, ok, detail = '') {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`);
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
const fill = (template, values) => template.replace(/\{\{(\w+)\}\}/g, (_, key) => values[key]);

// The check's own matching rule (independent of the app's): digits of any script → Latin, Arabic letter variants → Persian, case folded,
// every typed word must occur in `title number description`.
const normalize = (text) => text
  .replace(/[۰-۹]/g, (digit) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)))
  .replace(/[٠-٩]/g, (digit) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)))
  .replace(/ي/g, 'ی').replace(/ك/g, 'ک').toLowerCase();
const toPersianDigits = (text) => text.replace(/[0-9]/g, (digit) => '۰۱۲۳۴۵۶۷۸۹'[digit]);

const { token } = await api('/api/core/Auth/Token', null, { userId: process.env.GUARDIAN_UI_USER, secret: process.env.GUARDIAN_UI_PASSWORD });
const locations = await api('/api/core/Location/GetAll', token);
const byId = new Map(locations.map((location) => [location.id, location]));
const childrenOf = (id) => locations.filter((location) => location.parentLocationId === id);
const ancestorsOf = (location) => {
  const list = [];
  for (let parent = byId.get(location.parentLocationId); parent; parent = byId.get(parent.parentLocationId)) list.push(parent);
  return list;
};
const descendantsOf = (location) => childrenOf(location.id).flatMap((child) => [child, ...descendantsOf(child)]);
console.log(`locations ${locations.length}`);

/** What the tree must show for a search: titles of the rows on the page, in no particular order. */
function expectedRows(query) {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  const selfHit = (location) => {
    const text = normalize(`${location.title} ${location.locationNumber} ${location.description ?? ''}`);
    return words.every((word) => text.includes(word));
  };
  const hits = locations.filter(selfHit);
  const shown = new Set(locations.filter((location) => hits.includes(location)
    || ancestorsOf(location).some(selfHit)
    || descendantsOf(location).some(selfHit)).map((location) => location.id));
  // a branch is open by itself when something below it matched on its own text
  const opened = (location) => descendantsOf(location).some(selfHit);
  return locations
    .filter((location) => shown.has(location.id) && ancestorsOf(location).every(opened))
    .map((location) => location.title);
}

// ---------- helpers ----------
const searchBox = (page, t) => page.getByLabel(t.locations.searchLabel, { exact: true });
const rowTitles = (page) => page.locator('main ul li span.font-semibold').allInnerTexts();
const sameRows = (actual, expected) => actual.length === expected.length && [...actual].sort().join('|') === [...expected].sort().join('|');
async function openPage(page, t) {
  const loaded = page.waitForResponse((r) => r.url().includes('/Location/GetAll'));
  await page.goto(`${BASE_URL}/locations`, { waitUntil: 'commit' });
  await loaded;
  await page.getByRole('button', { name: t.locations.expandAll, exact: true }).waitFor();
}
async function search(page, t, text) {
  await searchBox(page, t).fill(text);
  await page.waitForTimeout(250);
}
async function section(name, body) {
  try {
    await body();
  } catch (error) {
    check(`${name}: finished without an exception`, false, String(error.message).split('\n').slice(0, 4).join(' ⏎ '));
  }
}

const root = locations.find((location) => !location.parentLocationId);
const middle = childrenOf(root.id)[0];
const leaf = locations.find((location) => childrenOf(location.id).length === 0 && ancestorsOf(location).length >= 2);
const sibling = childrenOf(middle.id).find((location) => location.id !== leaf.id) ?? leaf;

const { page, shot, close } = await openSession({});
page.on('pageerror', (error) => pageErrors.push(error.message));
try {
  await section('locations search', async () => {
    await openPage(page, fa);
    const box = searchBox(page, fa);
    check('the page has the search box (labelled, with the placeholder)', await box.isVisible() && await box.getAttribute('placeholder') === fa.locations.searchLabel);
    const normalRows = await rowTitles(page);
    check('without a search: the roots are open, deeper levels closed (as before)', normalRows.length === 1 + childrenOf(root.id).length, `${normalRows.length} rows`);

    // a leaf: its ancestors are shown and open, nothing else
    await search(page, fa, leaf.title);
    check('a sub-location title: shows it under its opened parents, hides the rest', sameRows(await rowTitles(page), expectedRows(leaf.title)),
      `${(await rowTitles(page)).join(' / ')}`);
    check('every parent on the way is open', (await page.locator('main li button[aria-expanded="true"]').count()) === ancestorsOf(leaf).length,
      `${await page.locator('main li button[aria-expanded="true"]').count()} open / ${ancestorsOf(leaf).length}`);
    await shot('locations-search-leaf-fa');

    // typing is live: more words narrow it further
    await search(page, fa, `${leaf.title} zzz`);
    check('one more word that matches nothing → the message', await page.getByText(fa.locations.noMatches, { exact: true }).isVisible() && (await rowTitles(page)).length === 0);

    // a number, in Persian digits (the number is part of the searched text)
    const number = String(leaf.locationNumber);
    await search(page, fa, toPersianDigits(number));
    check(`Persian digits («${toPersianDigits(number)}») find the number ${number}`, sameRows(await rowTitles(page), expectedRows(number)) && (await rowTitles(page)).includes(leaf.title),
      `${(await rowTitles(page)).length} rows / expected ${expectedRows(number).length}`);

    // Arabic letter variants (ي ك) find the Persian text
    const persianLetters = locations.find((location) => /[یک]/u.test(location.title));
    const arabicTyped = persianLetters.title.replace(/ی/g, 'ي').replace(/ک/g, 'ك');
    await search(page, fa, arabicTyped);
    check(`Arabic letters («${arabicTyped}») find «${persianLetters.title}»`, (await rowTitles(page)).includes(persianLetters.title) && sameRows(await rowTitles(page), expectedRows(arabicTyped)));

    // a parent that matches on its own text: it and everything below it are in the tree, closed until opened by hand
    await search(page, fa, root.title);
    const rootRows = await rowTitles(page);
    check('a location matching on its own: shown, closed (its sub-locations wait behind the arrow)', sameRows(rootRows, expectedRows(root.title)), `${rootRows.length} rows`);
    const rootToggle = page.locator('main li button[aria-expanded]').first();
    if (rootRows.length === 1) {
      check('the arrow is closed and opens the children by hand', await rootToggle.getAttribute('aria-expanded') === 'false');
      await rootToggle.click();
      check('after opening: its children are there, deeper levels still closed',
        (await rowTitles(page)).length === 1 + childrenOf(root.id).length, `${(await rowTitles(page)).length} rows`);
    } else {
      check('(the root text also matches a child, so it opens by itself)', rootRows.length > 1);
    }

    // several words, any order
    const twoWords = `${leaf.title.split(/\s+/).slice(-1)[0]} ${String(leaf.locationNumber)}`;
    await search(page, fa, twoWords);
    check(`two words in any order («${twoWords}») match like the check's own rule`, sameRows(await rowTitles(page), expectedRows(twoWords)));

    // expand all / collapse all act on what is shown
    await search(page, fa, middle.title.split(/\s+/)[0]);
    await page.getByRole('button', { name: fa.locations.expandAll, exact: true }).click();
    const togglesAfterExpand = await page.locator('main li button[aria-expanded]').evaluateAll((nodes) => nodes.map((node) => node.getAttribute('aria-expanded')));
    check('expand all (while searching) opens every shown branch', togglesAfterExpand.length > 0 && togglesAfterExpand.every((value) => value === 'true'), `${togglesAfterExpand.length} toggles`);
    await page.getByRole('button', { name: fa.locations.collapseAll, exact: true }).click();
    const togglesAfterCollapse = await page.locator('main li button[aria-expanded]').evaluateAll((nodes) => nodes.map((node) => node.getAttribute('aria-expanded')));
    check('collapse all (while searching) closes every shown branch', togglesAfterCollapse.length > 0 && togglesAfterCollapse.every((value) => value === 'false'));

    // Escape and the × button
    await search(page, fa, leaf.title);
    await box.press('Escape');
    check('Escape clears the box and brings back the normal tree', await box.inputValue() === '' && (await rowTitles(page)).length > 0);
    await search(page, fa, leaf.title);
    await page.getByRole('button', { name: fa.locations.clearSearch, exact: true }).click();
    check('the × button clears the box too, and then it is gone', await box.inputValue() === '' && await page.getByRole('button', { name: fa.locations.clearSearch, exact: true }).count() === 0);
    // the buttons pressed during a search act on the found tree only: the tree browsed before it comes back as it was
    check('after clearing, the tree browsed before the search is back (the collapse all of the search did not touch it)', (await rowTitles(page)).length === normalRows.length, `${(await rowTitles(page)).length} / ${normalRows.length}`);
    // a search starts afresh: closing everything in the browsed tree does not hide the next match
    await page.getByRole('button', { name: fa.locations.collapseAll, exact: true }).click();
    check('collapse all (no search) closes the browsed tree down to the roots', (await rowTitles(page)).length === 1);
    await search(page, fa, leaf.title);
    check('a search after «collapse all» still opens the way to its match', sameRows(await rowTitles(page), expectedRows(leaf.title)), `${(await rowTitles(page)).join(' / ')}`);
    await box.press('Escape');
    check('and clearing it brings the closed tree back', (await rowTitles(page)).length === 1);

    // a found location: edit and add-child work on it
    await search(page, fa, leaf.title);
    await page.getByRole('button', { name: fill(fa.locations.addChildTo, { title: leaf.title }), exact: true }).click();
    const dialog = page.getByRole('dialog');
    await dialog.waitFor();
    check('«add sub-location» on a found row opens the form for that parent', await dialog.getByRole('heading', { name: fa.locations.addChild }).isVisible()
      && await dialog.locator('#locationParent').inputValue() === leaf.title, await dialog.locator('#locationParent').inputValue());
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
    await page.getByRole('button', { name: fill(fa.locations.editLocation, { title: leaf.title }), exact: true }).click();
    await page.waitForURL(`**/locations/${leaf.id}/edit`);
    check('«edit» on a found row opens that location', page.url().endsWith(`/locations/${leaf.id}/edit`));
    await page.goBack();
    await page.getByRole('button', { name: fa.locations.expandAll, exact: true }).waitFor();
    check('back from the edit page shows the locations page again', page.url().endsWith('/locations'));
  });

  // ===================================================================== languages
  for (const [language, colorScheme] of [['en', 'dark'], ['ar', 'light']]) {
    await section(`locations ${language}`, async () => {
      const t = locales[language];
      const session = await openSession({ locale: language === 'ar' ? 'ar-SA' : 'en-US', colorScheme });
      session.page.on('pageerror', (error) => pageErrors.push(error.message));
      try {
        await session.page.evaluate((lang) => localStorage.setItem('i18nextLng', lang), language);
        await openPage(session.page, t);
        check(`${language}: the search box is translated («${t.locations.searchLabel}»)`, await searchBox(session.page, t).isVisible());
        await search(session.page, t, leaf.title);
        check(`${language}: search works`, sameRows(await rowTitles(session.page), expectedRows(leaf.title)));
        await session.page.getByRole('button', { name: t.locations.clearSearch, exact: true }).waitFor();
        await search(session.page, t, `${leaf.title} zzz`);
        check(`${language}: the no-match message is translated`, await session.page.getByText(t.locations.noMatches, { exact: true }).isVisible());
        await search(session.page, t, leaf.title);
        await session.shot(`locations-search-${language}`);
        check(`${language}: no sideways scroll`, await session.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
      } finally {
        await session.close();
      }
    });
  }

  await section('locations narrow', async () => {
    const session = await openSession({});
    session.page.on('pageerror', (error) => pageErrors.push(error.message));
    try {
      await session.page.setViewportSize({ width: 360, height: 720 });
      await openPage(session.page, fa);
      await search(session.page, fa, sibling.title);
      check('360 px: the box and the found rows fit (no sideways scroll)', await session.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)
        && await searchBox(session.page, fa).isVisible() && (await rowTitles(session.page)).length > 0);
      await session.shot('locations-search-narrow');
    } finally {
      await session.close();
    }
  });

  // ===================================================================== a view-only user
  await section('locations view-only user', async () => {
    const password = process.env.GUARDIAN_UI_TEST_PASSWORD;
    if (!password) {
      check('view-only user (skipped: no GUARDIAN_UI_TEST_PASSWORD)', true);
      return;
    }
    const session = await openSession({ user: 'pw_view_5', password });
    session.page.on('pageerror', (error) => pageErrors.push(error.message));
    try {
      await openPage(session.page, fa);
      await search(session.page, fa, leaf.title);
      check('view-only user: the search works', sameRows(await rowTitles(session.page), expectedRows(leaf.title)));
      check('view-only user: «view» instead of «edit», no add buttons', await session.page.getByRole('button', { name: fill(fa.locations.viewLocation, { title: leaf.title }), exact: true }).count() === 1
        && await session.page.getByRole('button', { name: fa.locations.addButton, exact: true }).count() === 0
        && await session.page.getByRole('button', { name: fill(fa.locations.addChildTo, { title: leaf.title }), exact: true }).count() === 0);
    } finally {
      await session.close();
    }
  });
} finally {
  await close();
}

check('no page errors', pageErrors.length === 0, pageErrors.slice(0, 3).join(' | '));
const failed = results.filter((result) => !result.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exitCode = failed.length ? 1 : 0;
