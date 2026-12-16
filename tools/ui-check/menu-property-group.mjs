// Locations, elevators and cabinet rooms sit under the "Property" side-menu group (not "Hardware & access"), next to
// the units page; contractors sit under the renamed "Personnel and contractors" group (not under "Property").
// node tools/ui-check/menu-property-group.mjs   (env GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD)
import { readFileSync } from 'node:fs';
import { BASE_URL, openSession } from './session.mjs';

const locales = Object.fromEntries(['fa', 'en', 'ar'].map((language) => [language,
  JSON.parse(readFileSync(new URL(`../../src/i18n/locales/${language}.json`, import.meta.url), 'utf8'))]));
let failures = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failures += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`);
};

for (const [language, scheme] of [['fa', 'light'], ['en', 'dark'], ['ar', 'light']]) {
  const t = locales[language].menu;
  const { page, shot, close } = await openSession({ locale: language === 'fa' ? 'fa-IR' : language === 'ar' ? 'ar-SA' : 'en-US', colorScheme: scheme });
  const tag = `${language}/${scheme}`;
  try {
    await page.addInitScript((lng) => localStorage.setItem('guardian.language', lng), language);
    await page.goto(`${BASE_URL}/dashboard`, { waitUntil: 'commit' });
    const groupOf = (title) => page.locator('.menu-collapse').filter({ has: page.getByText(title, { exact: true }) }).first();
    const property = groupOf(t.propertyGroup);
    await property.waitFor();
    await property.getByText(t.propertyGroup, { exact: true }).first().click();
    await page.waitForTimeout(500);
    const itemTexts = async (group) => (await group.locator('.menu-item').allInnerTexts()).map((text) => text.replace(/\s+/g, ' ').trim());

    const expected = ['buildings', 'buildingUnits', 'buildingSpaces', 'locations', 'elevators', 'cabinetRooms', 'contracts'].map((key) => t[key]);
    const propertyItems = await itemTexts(property);
    check(`${tag}: property group lists its items in the intended order`, JSON.stringify(propertyItems) === JSON.stringify(expected), propertyItems.join(' | '));
    check(`${tag}: all property items visible`, await property.locator('.menu-item:visible').count() === expected.length);
    check(`${tag}: contractors left the property group`, !propertyItems.includes(t.contractors));

    // The personnel group is named after both of its main pages and now also holds the contractors page.
    const personnel = groupOf(t.personnelGroup);
    await personnel.waitFor();
    await personnel.getByText(t.personnelGroup, { exact: true }).first().click();
    await page.waitForTimeout(500);
    const expectedPersonnel = ['persons', 'contractors', 'fieldOfStudies', 'positions'].map((key) => t[key]);
    const personnelItems = await itemTexts(personnel);
    check(`${tag}: personnel group "${t.personnelGroup}" lists persons, contractors, fields of study, positions`,
      JSON.stringify(personnelItems) === JSON.stringify(expectedPersonnel), personnelItems.join(' | '));
    check(`${tag}: the group title is no longer just the persons item's name`, t.personnelGroup !== t.persons, t.personnelGroup);

    const hardware = groupOf(t.hardwareGroup);
    await hardware.getByText(t.hardwareGroup, { exact: true }).first().click();
    await page.waitForTimeout(400);
    const hardwareItems = await itemTexts(hardware);
    const moved = [t.locations, t.elevators, t.cabinetRooms];
    check(`${tag}: hardware group no longer has the moved items`, moved.every((label) => !hardwareItems.includes(label)) && hardwareItems.includes(t.devices) && hardwareItems.includes(t.accessLevels), hardwareItems.join(' | '));
    await shot(`menu-property-group-${language}-${scheme}`);

    // Clicking a moved item opens its page and keeps the property group open with that item highlighted.
    await property.locator('.menu-item', { hasText: t.locations }).first().click();
    await page.waitForURL('**/locations');
    await page.waitForTimeout(500);
    check(`${tag}: locations item opens /locations`, page.url().endsWith('/locations'));
    await page.reload({ waitUntil: 'commit' });
    await page.locator('.menu-collapse').first().waitFor();
    await page.waitForTimeout(800);
    const openLocations = page.locator('.menu-collapse').filter({ has: page.getByText(t.propertyGroup, { exact: true }) }).locator('.menu-item:visible', { hasText: t.locations });
    check(`${tag}: after a reload on /locations the property group is open on its own`, await openLocations.count() === 1);

    // The new units item opens the units page.
    await page.locator('.menu-collapse').filter({ has: page.getByText(t.propertyGroup, { exact: true }) })
      .locator('.menu-item', { hasText: t.buildingUnits }).first().click();
    await page.waitForURL('**/building-units');
    await page.waitForTimeout(500);
    check(`${tag}: units item opens /building-units`, page.url().endsWith('/building-units'));
    await page.reload({ waitUntil: 'commit' });
    await page.locator('.menu-collapse').first().waitFor();
    await page.waitForTimeout(800);
    const openUnits = page.locator('.menu-collapse').filter({ has: page.getByText(t.propertyGroup, { exact: true }) }).locator('.menu-item:visible', { hasText: t.buildingUnits });
    check(`${tag}: after a reload on /building-units the property group is open on its own`, await openUnits.count() === 1);

    // The contractors item (moved) opens its page and the personnel group opens on its own after a reload.
    // On /building-units only the property group is open, so the personnel group is opened first.
    const personnelAgain = page.locator('.menu-collapse').filter({ has: page.getByText(t.personnelGroup, { exact: true }) });
    await personnelAgain.getByText(t.personnelGroup, { exact: true }).first().click();
    await page.waitForTimeout(500);
    await personnelAgain.locator('.menu-item', { hasText: t.contractors }).first().click();
    await page.waitForURL('**/contractors');
    await page.waitForTimeout(500);
    check(`${tag}: contractors item opens /contractors`, page.url().endsWith('/contractors'));
    await page.reload({ waitUntil: 'commit' });
    await page.locator('.menu-collapse').first().waitFor();
    await page.waitForTimeout(800);
    const openContractors = page.locator('.menu-collapse').filter({ has: page.getByText(t.personnelGroup, { exact: true }) }).locator('.menu-item:visible', { hasText: t.contractors });
    check(`${tag}: after a reload on /contractors the personnel group is open on its own`, await openContractors.count() === 1);
    await shot(`menu-personnel-group-${language}-${scheme}`);
  } finally {
    await close();
  }
}
console.log(failures ? `\n${failures} FAILED` : '\nall passed');
process.exitCode = failures ? 1 : 0;
