// Close-up screenshots of the elevator-floors tab of the unit form (add and edit), fa light, en dark and ar, for layout review.
// Uses the test data of unit-elevator-floors.mjs (floor "PW EF Floor", unit 9101) — run that script first.
// node tools/ui-check/unit-elevator-floors-shot.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { BASE_URL, openSession } from './session.mjs';

const locales = Object.fromEntries(['fa', 'en', 'ar'].map((language) => [language,
  JSON.parse(readFileSync(new URL(`../../src/i18n/locales/${language}.json`, import.meta.url), 'utf8'))]));
const floorId = execFileSync('sqlcmd', ['-S', '.', '-U', 'sa', '-P', 'master', '-d', 'Guardian', '-C', '-h', '-1', '-W',
  '-Q', "SET NOCOUNT ON; SELECT CAST(Id AS char(36)) FROM core.BuildingFloor WHERE Title = 'PW EF Floor'"], { encoding: 'utf8' }).trim();

for (const [language, locale, colorScheme] of [['fa', 'fa-IR', 'light'], ['en', 'en-US', 'dark'], ['ar', 'ar-SA', 'light']]) {
  const t = locales[language];
  const { page, close } = await openSession({ locale, colorScheme });
  const loaded = page.waitForResponse((r) => r.url().includes(`/BuildingFloor/GetById/${floorId}`));
  await page.goto(`${BASE_URL}/floors/${floorId}`, { waitUntil: 'commit' });
  await loaded;
  for (const mode of ['add', 'edit']) {
    if (mode === 'add') await page.getByRole('button', { name: t.buildingUnits.addButton }).click();
    else await page.locator('tr', { hasText: '9101' }).getByRole('button').nth(1).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('tab', { name: t.buildingUnits.formSections.elevatorFloors }).click();
    await dialog.locator('#unitElevatorFloors input[type=checkbox]').first().waitFor();
    await page.waitForTimeout(300);
    await dialog.screenshot({ path: fileURLToPath(new URL(`./out/unit-ef-${mode}-${language}-dialog.png`, import.meta.url)) });
    await dialog.getByRole('button', { name: t.common.cancel }).click();
    await dialog.waitFor({ state: 'hidden' });
  }
  await close();
}
console.log('done');
