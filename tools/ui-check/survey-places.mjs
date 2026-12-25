// Live check of a survey for chosen places: one building, «فقط این واحدها», units and shops from the picker grids, save,
// and the chosen places come back after a reload. Creates a draft titled «PW مکان …»; delete it afterwards.
// Usage: GUARDIAN_UI_URL=... GUARDIAN_UI_USER=... GUARDIAN_UI_PASSWORD=... SURVEY_BUILDING=<building title> node tools/ui-check/survey-places.mjs
import { readFileSync } from 'node:fs';
import { BASE_URL, openSession } from './session.mjs';

const fa = JSON.parse(readFileSync(new URL('../../src/i18n/locales/fa.json', import.meta.url), 'utf8'));
const s = fa.surveys;
const buildingTitle = process.env.SURVEY_BUILDING;
const title = `PW مکان ${Date.now().toString(36).toUpperCase()}`;

let passed = 0;
let failed = 0;
function check(name, ok, detail = '') {
  if (ok) passed += 1; else failed += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${!ok && detail ? ` — ${detail}` : ''}`);
}

const { page, shot, apiLog, close } = await openSession();
page.setDefaultTimeout(20000);
const settle = async () => {
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.waitForFunction(() => !document.querySelector('.animate-spin'), null, { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(400);
};

async function pick(fieldId, count) {
  await page.locator(`#${fieldId}`).click();
  const dialog = page.locator('[role=dialog]');
  await dialog.locator('tbody tr').first().waitFor();
  await settle();
  const rows = await dialog.locator('tbody tr').allInnerTexts();
  const boxes = dialog.locator('tbody input[type=checkbox]');
  for (let index = 0; index < count; index += 1) await boxes.nth(index).check();
  await shot(`survey-pl-${fieldId}`);
  await dialog.getByRole('button', { name: fa.common.confirmTitle }).click();
  await dialog.waitFor({ state: 'detached' }).catch(() => {});
  return rows;
}

try {
  await page.goto(`${BASE_URL}/surveys/new`, { waitUntil: 'commit' });
  await page.locator('#surveyTitle').waitFor();
  await settle();
  await page.fill('#surveyTitle', title);

  // two buildings and «only these units»: the pickers wait for one building
  await page.locator('#surveyBuildings').click();
  for (const box of await page.locator('[role=listbox] input[type=checkbox]').all()) if (!(await box.isChecked())) await box.check();
  await page.keyboard.press('Escape');
  await page.locator('label', { hasText: s.form.audienceModes.places }).click();
  check('places: more than one building asks for one', (await page.locator('main').innerText()).includes(s.errors['places-need-one-building']));

  await page.locator('#surveyBuildings').click();
  for (const label of await page.locator('[role=listbox] label').all()) {
    const box = label.locator('input');
    const wanted = (await label.innerText()).trim() === buildingTitle;
    if ((await box.isChecked()) !== wanted) await box.click();
  }
  await page.keyboard.press('Escape');
  check('places: one building shows the two pickers', await page.locator('#surveyUnits').count() === 1 && await page.locator('#surveyShops').count() === 1);

  const unitRows = await pick('surveyUnits', 2);
  check('places: the unit picker lists units', unitRows.length > 0);
  const shopRows = await pick('surveyShops', 1);
  check('places: the shop picker lists shops only', shopRows.length > 0 && shopRows.every((row) => row.includes(fa.buildingSpaces.spaceTypes['3'])), shopRows.slice(0, 3).join(' | '));

  await page.locator('div.rounded-xl.bg-gray-50 button', { hasText: s.form.questionTypes['1'] }).click();
  await page.locator('section[aria-labelledby=surveyQuestionsTitle] input[id$="-title"]').first().fill('موافق رنگ جدید نما هستید؟');
  await page.getByRole('button', { name: s.form.save, exact: true }).click();
  await page.waitForURL(/\/surveys\/[0-9a-f-]{36}\/edit$/);
  await page.locator('#surveyTitle').waitFor();
  await settle();
  await shot('survey-pl-saved');
  check('places: after the save the «only these units» mode is kept', await page.locator('input[name=surveyAudienceMode]').nth(1).isChecked());
  const chips = await page.locator('#surveyUnits').locator('..').locator('..').innerText();
  check('places: units field shows 2 chosen', /2|۲/.test(chips), chips.slice(0, 120));
  const shops = await page.locator('#surveyShops').locator('..').locator('..').innerText();
  check('places: shops field shows 1 chosen', /1|۱/.test(shops), shops.slice(0, 120));
} catch (error) {
  failed += 1;
  console.log('FAIL (exception)', error.message.split('\n')[0]);
  await shot('survey-pl-99-error').catch(() => {});
} finally {
  for (const entry of apiLog.filter(({ status }) => status >= 400)) console.log('API', entry.status, entry.method, entry.url);
  console.log(`\n${passed} passed, ${failed} failed`);
  await close();
}
