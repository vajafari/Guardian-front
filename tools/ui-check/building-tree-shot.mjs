// Close-up screenshots of the expanded buildings tree (fa light, en dark) to judge how building / floor / unit rows read.
// node tools/ui-check/building-tree-shot.mjs
import { BASE_URL, openSession } from './session.mjs';

for (const [name, locale, colorScheme] of [['fa-light', 'fa-IR', 'light'], ['en-dark', 'en-US', 'dark']]) {
  const { page, close } = await openSession({ locale, colorScheme });
  const loaded = page.waitForResponse((r) => r.url().includes('/Building/Search'));
  await page.goto(`${BASE_URL}/buildings`, { waitUntil: 'commit' });
  await loaded;
  await page.locator('button[aria-controls^="building-tree-"]').first().waitFor();
  await page.getByRole('button', { name: locale.startsWith('fa') ? 'باز کردن همه' : 'Expand all', exact: true }).click();
  await page.locator('[id^="building-tree-floor-"] li').first().waitFor();
  await page.waitForTimeout(300);
  const tree = page.locator('main ul').filter({ has: page.locator('button[aria-controls^="building-tree-"]') }).first();
  await tree.screenshot({ path: `tools/ui-check/out/building-tree-close-${name}.png` });
  await close();
}
