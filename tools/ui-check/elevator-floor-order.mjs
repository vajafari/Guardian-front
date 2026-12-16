// The elevator edit form lists the floors by floor number (also after a floor is added in the middle). Nothing is saved.
// node tools/ui-check/elevator-floor-order.mjs   (env GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD)
import { readFileSync } from 'node:fs';
import { BASE_URL, openSession } from './session.mjs';

const fa = JSON.parse(readFileSync(new URL('../../src/i18n/locales/fa.json', import.meta.url), 'utf8'));
let failures = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failures += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`);
};
const latin = (text) => Number(text.replace(/[−‒–]/g, '-').replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[^\d-]/g, ''));
const ascending = (values) => values.every((v, i) => i === 0 || values[i - 1] <= v);

const { page, shot, close } = await openSession({ locale: 'fa-IR' });
try {
  const grid = page.waitForResponse((r) => r.url().includes('/Elevator/GridViewData'));
  await page.goto(`${BASE_URL}/elevators`, { waitUntil: 'commit' });
  await grid;
  await page.waitForTimeout(500);
  const rows = page.locator('table tbody tr');
  const count = await rows.count();
  for (let i = 0; i < count; i += 1) {
    const row = page.locator('table tbody tr').nth(i);
    const name = (await row.locator('td').first().innerText()).trim();
    const raw = page.waitForResponse((r) => r.url().includes('/api/core/Elevator/Search') && r.request().method() === 'POST');
    await row.locator('button').filter({ has: page.locator('svg') }).nth(0).click(); // edit button is the first action of the row
    const rawFloors = (await (await raw).json())[0]?.elevatorFloors ?? [];
    await page.getByRole('tab', { name: fa.elevators.floors.title }).click();
    await page.locator('table tbody tr').nth(2).waitFor();
    const numbers = (await page.locator('[role=dialog] table tbody tr, .dialog table tbody tr').evaluateAll((trs) => trs.map((tr) => tr.querySelectorAll('td')[1]?.textContent ?? ''))).map(latin);
    check(`${name}: edit form floors ordered by floor number`, numbers.length >= 10 && ascending(numbers), `${numbers.join(',')} | raw ${rawFloors.map((f) => f.actualFloorNumber).join(',')}`);
    if (i === 0) {
      // add a floor with a number in the middle: it lands in its place, not at the end
      await page.locator('#elevatorFloorTitle').fill('PW middle');
      await page.locator('#elevatorActualFloorNumber').fill('100');
      await page.locator('#elevatorHardwareFloorNumber').fill('100');
      await page.getByRole('button', { name: /افزودن/ }).last().click();
      await page.locator('#elevatorActualFloorNumber').fill('');
      const after = (await page.locator('[role=dialog] table tbody tr, .dialog table tbody tr').evaluateAll((trs) => trs.map((tr) => tr.querySelectorAll('td')[1]?.textContent ?? ''))).map(latin);
      check(`${name}: an added floor (100) goes to the end of the ordered list`, after.length === numbers.length + 1 && ascending(after) && after.at(-1) === 100, after.join(','));
      await page.locator('#elevatorFloorTitle').fill('PW basement');
      await page.locator('#elevatorActualFloorNumber').fill('-9');
      await page.locator('#elevatorHardwareFloorNumber').fill('99');
      await page.getByRole('button', { name: /افزودن/ }).last().click();
      const after2 = (await page.locator('[role=dialog] table tbody tr, .dialog table tbody tr').evaluateAll((trs) => trs.map((tr) => tr.querySelectorAll('td')[1]?.textContent ?? ''))).map(latin);
      check(`${name}: an added basement floor (-9) goes to the top`, ascending(after2) && after2[0] === -9, after2.join(','));
      await shot('elevator-floor-order');
    }
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
  }
} finally {
  await close();
}
console.log(failures ? `\n${failures} FAILED` : '\nall passed');
process.exitCode = failures ? 1 : 0;
