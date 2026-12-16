// The space form's building / floor / owner-unit drop-downs follow the same order (alphabetical, floor number, unit number).
// node tools/ui-check/building-order-space-form.mjs
import { readFileSync } from 'node:fs';
import { BASE_URL, openSession } from './session.mjs';

const fa = JSON.parse(readFileSync(new URL('../../src/i18n/locales/fa.json', import.meta.url), 'utf8'));

const { page, close } = await openSession({ locale: 'fa-IR' });
let failed = false;
try {
  const grid = page.waitForResponse((response) => response.url().includes('/BuildingSpace/GridView'));
  await page.goto(`${BASE_URL}/building-spaces`, { waitUntil: 'commit' });
  await grid;
  await page.locator('main button.bg-primary, main button[class*="primary"]').first().click();
  // building, floor and owner unit are on the placement tab
  await page.getByRole('tab', { name: fa.buildingSpaces.formSections.placement, exact: true }).click();
  await page.waitForSelector('#spaceBuilding option:nth-child(3)', { state: 'attached' });
  const options = (selector) => page.locator(`${selector} option`).evaluateAll((nodes) => nodes.filter((n) => n.value).map((n) => n.textContent.trim()));
  const buildings = await options('#spaceBuilding');
  console.log('buildings:', buildings.join(' | '));
  const sortedBuildings = [...buildings].sort((a, b) => a.localeCompare(b, 'fa', { numeric: true }));
  if (JSON.stringify(buildings) !== JSON.stringify(sortedBuildings)) failed = true;
  await page.selectOption('#spaceBuilding', { index: 2 });
  await page.waitForSelector('#spaceFloor option:nth-child(5)', { state: 'attached' });
  await page.waitForTimeout(500);
  const floors = await options('#spaceFloor');
  console.log('floors:', floors.join(' | '));
  const units = await options('#spaceOwnerUnit');
  console.log('units (first 15):', units.slice(0, 15).join(' | '), `(${units.length})`);
  const numbers = units.map((text) => Number(text.replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[^\d]/g, '')));
  const ascending = numbers.every((v, i) => i === 0 || numbers[i - 1] <= v);
  console.log('units ascending:', ascending);
  if (!ascending) failed = true;
} finally {
  await close();
}
process.exitCode = failed ? 1 : 0;
