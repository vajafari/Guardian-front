// Edit headings with the object name: building / floor / unit dialogs of the buildings tree, and the location edit page. Nothing is saved.
// node tools/ui-check/edit-title-names-buildings.mjs
import { readFileSync } from 'node:fs';
import { BASE_URL, openSession } from './session.mjs';

const t = JSON.parse(readFileSync(new URL('../../src/i18n/locales/fa.json', import.meta.url), 'utf8'));
let failures = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failures += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`);
};
const { page, shot, close } = await openSession({ locale: 'fa-IR' });
const dialogHeading = () => page.locator('[role=dialog] h4, .ReactModal__Content h4').first().textContent({ timeout: 4000 });
try {
  const grid = page.waitForResponse((r) => r.url().includes('/Building/Search'));
  await page.goto(`${BASE_URL}/buildings`, { waitUntil: 'commit' });
  await grid;
  await page.getByRole('button', { name: t.buildings.tree.expandAll, exact: true }).click();
  await page.waitForTimeout(2500);

  await page.getByRole('button', { name: t.buildings.editTitle, exact: true }).first().click();
  check('building dialog', (await dialogHeading()).trim() === `${t.buildings.editTitle} - بلوک A`, await dialogHeading());
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);

  const floorLabel = t.buildings.tree.editFloor.replace('{{title}}', 'طبقه 3');
  await page.getByRole('button', { name: floorLabel, exact: true }).first().click();
  const floorHeading = (await dialogHeading()).trim();
  check('floor dialog', floorHeading === `${t.buildingFloors.editTitle} - طبقه 3`, floorHeading);
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);

  const unitButton = page.locator('button[aria-label^="' + t.buildings.tree.editUnit.split('{{')[0] + '"]').first();
  const unitLabel = await unitButton.getAttribute('aria-label');
  await unitButton.click();
  await page.waitForTimeout(800);
  const unitHeading = (await dialogHeading()).trim();
  check('unit dialog', /^ویرایش واحد - \S+/.test(unitHeading) && unitHeading.startsWith(t.buildingUnits.editTitle + ' - '), `${unitHeading} (${unitLabel})`);
  await shot('edit-title-unit');
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);

  // location edit page
  await page.goto(`${BASE_URL}/locations`, { waitUntil: 'commit' });
  const editButton = page.getByRole('button', { name: /^ویرایش منطقه/ }).first();
  await editButton.waitFor();
  const label = await editButton.getAttribute('aria-label');
  await editButton.click();
  await page.waitForURL('**/edit');
  await page.waitForTimeout(1000);
  const h1 = (await page.locator('h1').first().textContent()).trim();
  check('location edit page', h1.startsWith(`${t.locations.editTitle} - `) && h1.length > t.locations.editTitle.length + 3, `${h1} (${label})`);
  await shot('edit-title-location');
} finally {
  await close();
}
console.log(failures ? `\n${failures} FAILED` : '\nall passed');
process.exitCode = failures ? 1 : 0;
