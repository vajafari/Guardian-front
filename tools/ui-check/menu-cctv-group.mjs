// The side-menu group «دوربین مدار بسته» lists, in this order: cameras, video recorders, video surveillance. They left the group
// «سخت‌افزار و دسترسی», where the traffic monitoring stayed. A user sees the group when at least one of its pages is allowed, with only
// those pages (the grants are put into the answer of Account/GetCurrentUser). The hardware group is checked too: its pages in order, and no lists
// of the relays, the IO ports and the Wiegand ports, which are set only in the board designer. The parts run at the same time; nothing is saved.
// node tools/ui-check/menu-cctv-group.mjs   (env GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD)
import { createResults, locales } from './access-world.mjs';
import { BASE_URL, browserPart } from './session.mjs';

const results = createResults();
const { check, finish } = results;
const PAGES = [['cameras', '/cameras'], ['networkVideoRecorders', '/network-video-recorders'], ['cameraMonitoring', '/camera-monitoring']];
const HARDWARE = ['devices', 'doors', 'boardDesigner', 'trafficMonitoring', 'calendarTemplates', 'calendars', 'accessLevels', 'accessGroups', 'tempAccessPersons'];
/** The addresses of the lists of the ports, which are gone. */
const GONE = ['/relays', '/io-ports', '/wiegands'];
const VIEW = 1;
const ALL_BUILDINGS = 3;

const groupOf = (page, title) => page.locator('.menu-collapse').filter({ has: page.getByText(title, { exact: true }) }).first();
const itemTexts = async (group) => (await group.locator('.menu-item').allInnerTexts()).map((text) => text.replace(/\s+/g, ' ').trim());
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
/** Opens a page of the app and waits until the menu shows what the user may see. */
async function openMenu(page, path) {
  const loaded = page.waitForResponse((response) => response.url().includes('/Account/GetCurrentUser'));
  await page.goto(`${BASE_URL}${path}`, { waitUntil: 'commit' });
  await loaded;
  await page.locator('.menu-collapse').first().waitFor();
}

const languagePart = (language, locale, colorScheme) => browserPart(results, `${language} ${colorScheme}`, async ({ page, shot }) => {
  const t = locales[language].menu;
  await openMenu(page, '/dashboard');
  const group = groupOf(page, t.cctvGroup);
  await group.getByText(t.cctvGroup, { exact: true }).click();
  await group.locator('.menu-item').last().waitFor();
  const expected = PAGES.map(([key]) => t[key]);
  check(`${language}: cameras, video recorders, video surveillance`, same(await itemTexts(group), expected), (await itemTexts(group)).join(' | '));

  const groups = (await page.locator('.menu-collapse-item, .menu-collapse > :first-child').allInnerTexts()).map((text) => text.trim());
  check(`${language}: the group stands after «${t.hardwareGroup}»`, groups.indexOf(t.cctvGroup) === groups.indexOf(t.hardwareGroup) + 1, groups.join(' | '));
  const hardware = groupOf(page, t.hardwareGroup);
  await hardware.getByText(t.hardwareGroup, { exact: true }).click();
  await hardware.locator('.menu-item').last().waitFor();
  const hardwareItems = await itemTexts(hardware);
  check(`${language}: the hardware group has its own pages in order, without the ports of the boards`, same(hardwareItems, HARDWARE.map((key) => t[key])), hardwareItems.join(' | '));
  await shot(`menu-cctv-${language}-${colorScheme}`);

  for (const [key, path] of PAGES) {
    await group.locator('.menu-item').filter({ has: page.getByText(t[key], { exact: true }) }).click();
    await page.waitForURL(`**${path}`);
    await openMenu(page, path);
    const active = group.locator('.menu-item-active');
    await active.waitFor();
    check(`${language}: «${t[key]}» opens its page, and the group is open there after a reload`, (await active.innerText()).trim() === t[key] && await active.isVisible());
  }

  await page.getByRole('searchbox', { name: t.search }).fill(t.cctvGroup);
  const found = page.locator('#side-menu-search-results .menu-item');
  await found.first().waitFor();
  const titles = (await found.allInnerTexts()).map((text) => text.replace(/\s+/g, ' ').trim());
  check(`${language}: the name of the group finds its pages`, titles.length === expected.length && expected.every((title, index) => titles[index].startsWith(title)), titles.join(' | '));
}, { language, locale, colorScheme });

const permissionPart = () => browserPart(results, 'the menus of the user', async ({ page }) => {
  for (const path of GONE) {
    await page.goto(`${BASE_URL}${path}`, { waitUntil: 'commit' });
    await page.waitForURL('**/dashboard');
  }
  check('the old addresses of the port lists open the dashboard', new URL(page.url()).pathname === '/dashboard');
  const t = locales.fa.menu;
  let codes = [];
  await page.route('**/Account/GetCurrentUser', async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    body.user.isSystemAdmin = false;
    body.userGroup = { ...body.userGroup, accessType: ALL_BUILDINGS, userGroupMenus: codes.map((menuCode) => ({ menuCode, accessType: VIEW })) };
    await route.fulfill({ response, json: body });
  });
  for (const [granted, keys] of [[[1008, 1000], ['networkVideoRecorders']], [[1007, 1000], ['cameraMonitoring']], [[1001, 1000], ['cameras', 'cameraMonitoring']], [[1000], []]]) {
    codes = granted;
    await openMenu(page, '/devices');
    const group = groupOf(page, t.cctvGroup);
    if (keys.length === 0) {
      check(`menus ${granted}: no group`, await page.getByText(t.cctvGroup, { exact: true }).count() === 0);
      continue;
    }
    await group.getByText(t.cctvGroup, { exact: true }).click();
    await group.locator('.menu-item').first().waitFor();
    check(`menus ${granted}: ${keys.join(', ')}`, same(await itemTexts(group), keys.map((key) => t[key])), (await itemTexts(group)).join(' | '));
  }
  codes = [2065];
  await openMenu(page, '/doors');
  const hardware = groupOf(page, t.hardwareGroup);
  await hardware.locator('.menu-item').first().waitFor();
  check('menus 2065: of the hardware only the doors', same(await itemTexts(hardware), [t.doors]), (await itemTexts(hardware)).join(' | '));
});

await Promise.all([
  languagePart('fa', 'fa-IR', 'light'), languagePart('en', 'en-US', 'dark'), languagePart('ar', 'ar-SA', 'light'), permissionPart(),
]);
finish();
