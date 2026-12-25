// Smoke check: sign in, open the persons page, report the API calls and take screenshots.
// node tools/ui-check/smoke.mjs
import { BASE_URL, openSession } from './session.mjs';

const { page, apiLog, shot, close } = await openSession();
try {
  await shot('dashboard');
  // Wait for the grid's own request, not just for a <tr>: the table renders a placeholder row before the data arrives.
  const gridResponse = page.waitForResponse((response) => response.url().includes('/Person/GridViewPersonFullInfoWithDevice'));
  await page.goto(`${BASE_URL}/persons`, { waitUntil: 'commit' });
  await gridResponse;
  await page.waitForTimeout(500);
  console.log('Person rows:', await page.locator('table tbody tr').count());
  await shot('persons');
} finally {
  for (const { status, method, url } of apiLog) console.log('API', status, method, url);
  await close();
}
