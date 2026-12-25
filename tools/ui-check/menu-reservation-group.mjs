// The side-menu group «رزرو و عضویت فضاها» lists, in this order: reservation settings, reservations, membership
// settings, memberships — then the resident pages (my reservations, my memberships).
// node tools/ui-check/menu-reservation-group.mjs   (env GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD)
import { readFileSync } from 'node:fs';
import { BASE_URL, openSession } from './session.mjs';

const locales = Object.fromEntries(['fa', 'en', 'ar'].map((language) => [language,
  JSON.parse(readFileSync(new URL(`../../src/i18n/locales/${language}.json`, import.meta.url), 'utf8'))]));
let failures = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failures += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`);
};

const ORDER = [
  ['reservationSettings', '/reservation-settings'],
  ['reservations', '/reservations'],
  ['membershipSettings', '/membership-settings'],
  ['memberships', '/memberships'],
  ['myReservations', '/my-reservations'],
  ['myMemberships', '/my-memberships'],
];

for (const [language, scheme] of [['fa', 'light'], ['en', 'dark'], ['ar', 'light']]) {
  const t = locales[language].menu;
  const { page, shot, close } = await openSession({ locale: language === 'fa' ? 'fa-IR' : language === 'ar' ? 'ar-SA' : 'en-US', colorScheme: scheme });
  const tag = `${language}/${scheme}`;
  try {
    await page.addInitScript((lng) => localStorage.setItem('guardian.language', lng), language);
    await page.goto(`${BASE_URL}/dashboard`, { waitUntil: 'commit' });
    const group = () => page.locator('.menu-collapse').filter({ has: page.getByText(t.reservationGroup, { exact: true }) }).first();
    await group().waitFor();
    await group().getByText(t.reservationGroup, { exact: true }).first().click();
    await page.waitForTimeout(500);
    const itemTexts = async () => (await group().locator('.menu-item').allInnerTexts()).map((text) => text.replace(/\s+/g, ' ').trim());

    const expected = ORDER.map(([key]) => t[key]);
    const items = await itemTexts();
    check(`${tag}: the group lists settings, reservations, membership settings, memberships, then the resident pages`,
      JSON.stringify(items) === JSON.stringify(expected), items.join(' | '));
    check(`${tag}: all ${expected.length} items visible`, await group().locator('.menu-item:visible').count() === expected.length);
    await shot(`menu-reservation-group-${language}-${scheme}`);

    // Every item opens its own page and, after a reload, its group is open on its own with that item in place.
    for (const [key, path] of ORDER) {
      await group().locator('.menu-item', { hasText: t[key] }).first().click();
      await page.waitForURL(`**${path}`);
      await page.waitForTimeout(400);
      check(`${tag}: «${t[key]}» opens ${path}`, new URL(page.url()).pathname === path);
    }
    await page.reload({ waitUntil: 'commit' });
    await page.locator('.menu-collapse').first().waitFor();
    await page.waitForTimeout(800);
    const reopened = await itemTexts();
    check(`${tag}: after a reload the group is open and keeps the order`, JSON.stringify(reopened) === JSON.stringify(expected), reopened.join(' | '));

    // The side-menu search (a word of the group's name matches the whole group) lists the items in the same order; each
    // result row carries the group's name after the item's title.
    const search = page.locator('aside input, nav input, [class*="side"] input').first();
    check(`${tag}: the side menu has a search box`, await search.count() > 0);
    if (await search.count()) {
      await search.fill(language === 'fa' ? 'عضویت' : language === 'ar' ? 'عضويات' : 'member');
      await page.waitForTimeout(500);
      const found = (await page.locator('.menu-item:visible').allInnerTexts()).map((text) => text.replace(/\s+/g, ' ').trim());
      const positions = expected.map((label) => found.findIndex((row) => row === label || row.startsWith(`${label} `)));
      check(`${tag}: the search lists the six items in the menu's order`,
        positions.every((position, index) => position >= 0 && (index === 0 || position > positions[index - 1])), found.join(' | '));
    }
  } finally {
    await close();
  }
}

console.log(failures === 0 ? '\nAll checks passed.' : `\n${failures} check(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
