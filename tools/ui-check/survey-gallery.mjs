// Whole-page screenshots of survey pages in one language, theme and width, for a visual review; prints page errors,
// failed API calls and anything that sticks out sideways.
// Usage: GUARDIAN_UI_URL=... GUARDIAN_UI_USER=... GUARDIAN_UI_PASSWORD=... \
//        node tools/ui-check/survey-gallery.mjs <tag> <fa|en|ar> <light|dark> <width> <path>...
import { BASE_URL, openSession } from './session.mjs';

const [tag, language, theme, width, ...paths] = process.argv.slice(2);
const { page, context, shot, apiLog, close } = await openSession({ colorScheme: theme });
page.setDefaultTimeout(20000);
const pageErrors = [];
page.on('pageerror', (error) => pageErrors.push(error.message));
await context.addInitScript(([lng, th]) => {
  localStorage.setItem('guardian.language', lng);
  localStorage.setItem('guardian.theme', th);
}, [language, theme]);

try {
  for (const [index, path] of paths.entries()) {
    await page.setViewportSize({ width: Number(width), height: 900 });
    await page.goto(`${BASE_URL}${path}`, { waitUntil: 'commit' });
    await page.waitForLoadState('networkidle').catch(() => {});
    // on a phone the side menu (open by default) is closed first, as a user would
    const menuToggle = page.locator('button[aria-controls="dashboard-side-menu"][aria-expanded="true"]');
    if (Number(width) < 768 && await menuToggle.count()) await menuToggle.click();
    await page.waitForTimeout(1200);
    // the dev server loads modules lazily: wait until every spinner is gone
    await page.waitForFunction(() => !document.querySelector('.animate-spin'), null, { timeout: 15000 }).catch(() => console.log('still loading', path));
    await page.waitForTimeout(300);
    // the layout scrolls inside its own container: grow the window to the content so the screenshot holds the whole page
    const extra = await page.evaluate(() => {
      const boxes = [...document.querySelectorAll('*')].filter((element) => {
        const style = getComputedStyle(element);
        return /(auto|scroll)/.test(style.overflowY) && element.scrollHeight > element.clientHeight + 4 && element.clientHeight > 300;
      });
      return Math.max(0, ...boxes.map((element) => element.scrollHeight - element.clientHeight));
    });
    if (extra > 0) {
      await page.setViewportSize({ width: Number(width), height: Math.min(900 + extra, 9000) });
      await page.waitForTimeout(400);
    }
    const sideways = await page.evaluate(() => {
      const limit = document.documentElement.clientWidth;
      return [...document.querySelectorAll('main *, [role=dialog] *')]
        .filter((element) => {
          const box = element.getBoundingClientRect();
          return box.width > 0 && (box.right > limit + 1 || box.left < -1) && !element.closest('.overflow-x-auto, .overflow-auto, table');
        })
        .slice(0, 5)
        .map((element) => `${element.tagName}.${String(element.className).slice(0, 60)}`);
    });
    await shot(`survey-g-${tag}-${index}`);
    console.log('page', path, sideways.length ? `SIDEWAYS ${JSON.stringify(sideways)}` : 'ok');
  }
} finally {
  for (const entry of apiLog.filter(({ status }) => status >= 400)) console.log('API', entry.status, entry.method, entry.url);
  if (pageErrors.length) console.log('PAGE ERRORS', pageErrors);
  await close();
}
