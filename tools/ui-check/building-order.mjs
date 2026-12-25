// Buildings are listed alphabetically, floors by floor number, units by number: tree, building/floor detail pages, space form.
// node tools/ui-check/building-order.mjs   (env GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD)
import { BASE_URL, openSession } from './session.mjs';

let failures = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failures += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`);
};
const latin = (text) => Number(text.replace(/[\u2212\u2012\u2013\u200e\u200f]/g, (c) => (/[\u2212\u2012\u2013]/.test(c) ? '-' : '')).replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[^\d-]/g, ''));
const isAscending = (values) => values.every((value, index) => index === 0 || values[index - 1] <= value);

const { page, shot, close } = await openSession({ locale: 'fa-IR' });
try {
  // ---------- buildings page tree ----------
  const searchResponse = page.waitForResponse((response) => response.url().includes('/Building/Search'));
  await page.goto(`${BASE_URL}/buildings`, { waitUntil: 'commit' });
  const rawBuildings = await (await searchResponse).json();
  const expectedTitles = [...rawBuildings].sort((a, b) => a.title.localeCompare(b.title, 'fa', { numeric: true, sensitivity: 'base' })).map((b) => b.title);
  await page.getByRole('button', { name: 'باز کردن همه', exact: true }).waitFor();
  await page.getByRole('button', { name: 'باز کردن همه', exact: true }).click();
  await page.waitForFunction(() => document.querySelectorAll('button[aria-controls^="building-tree-floor-"]').length > 20, null, { timeout: 30000 });
  await page.waitForTimeout(800);

  const buildingToggles = page.locator('button[aria-controls^="building-tree-"]:not([aria-controls^="building-tree-floor-"]):not([aria-controls^="building-tree-unit-"])');
  const titles = await buildingToggles.evaluateAll((nodes) => nodes.map((node) => node.querySelector('span[class*="font-semibold"]')?.textContent?.trim()));
  console.log('buildings shown:', titles.join(' | '), '| raw order:', rawBuildings.map((b) => b.title).join(' | '));
  check('buildings alphabetical', JSON.stringify(titles) === JSON.stringify(expectedTitles));

  const buildingItems = page.locator('main > div ul > li.py-2, main ul > li.py-2');
  const count = await buildingItems.count();
  for (let i = 0; i < count; i += 1) {
    const item = buildingItems.nth(i);
    const name = titles[i];
    const floorToggles = item.locator('button[aria-controls^="building-tree-floor-"]');
    const floorTexts = await floorToggles.evaluateAll((nodes) => nodes.map((node) => node.querySelector('span[class*="tabular-nums"]')?.textContent ?? ''));
    const floorNumbers = floorTexts.map(latin);
    check(`${name}: floors ordered by floor number`, floorNumbers.length > 0 && isAscending(floorNumbers), floorNumbers.join(','));
    const floorLists = item.locator('div[id^="building-tree-floor-"]');
    let allUnitsOrdered = true;
    let unitTotal = 0;
    for (let f = 0; f < await floorLists.count(); f += 1) {
      const unitTexts = await floorLists.nth(f).locator('button.min-h-8').evaluateAll((nodes) => nodes.map((node) => node.querySelector('span')?.textContent ?? ''));
      const numbers = unitTexts.map(latin);
      unitTotal += numbers.length;
      if (!isAscending(numbers)) allUnitsOrdered = false;
    }
    check(`${name}: units ordered by number on every floor`, allUnitsOrdered && unitTotal > 0, `${unitTotal} units`);
  }
  await shot('building-order-tree');

  // ---------- detail pages ----------
  const buildingId = rawBuildings[0].id;
  await page.goto(`${BASE_URL}/buildings/${buildingId}`, { waitUntil: 'commit' });
  await page.locator('table tbody tr').nth(2).waitFor();
  await page.locator('table tbody tr').nth(5).waitFor();
  const floorNumbersDetail = (await page.locator('table tbody tr').evaluateAll((rows) => rows.map((row) => row.querySelectorAll('td')[1]?.textContent ?? ''))).map(latin);
  check('building detail page: floors ordered by floor number', floorNumbersDetail.length >= 10 && isAscending(floorNumbersDetail), floorNumbersDetail.join(','));
  await shot('building-order-detail');

  await page.locator('table tbody tr').nth(6).click();
  await page.waitForURL('**/floors/**');
  await page.waitForTimeout(1500);
  await page.locator('table tbody tr').nth(5).waitFor();
  const unitNumbers = (await page.locator('table tbody tr').evaluateAll((rows) => rows.map((row) => row.querySelector('td')?.textContent ?? ''))).map(latin);
  check('floor detail page: units ordered by number', unitNumbers.length >= 10 && isAscending(unitNumbers), unitNumbers.join(','));
  await shot('building-order-floor');
} finally {
  await close();
}
console.log(failures ? `\n${failures} FAILED` : '\nall passed');
process.exitCode = failures ? 1 : 0;
