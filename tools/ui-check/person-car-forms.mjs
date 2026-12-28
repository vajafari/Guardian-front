// Live check of what the access levels changed in two other forms: the person form gives no access itself (access is given by
// groups, contracts and temporary accesses), and the car form says how the car is recognised (tag, plate or both). Test data: a car
// «PW Forms …» of the first active person, made and deleted by the check; the person is not saved (the check answers the save itself).
// Needs GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD (admin), GUARDIAN_API_URL and GUARDIAN_UI_URL.
// node tools/ui-check/person-car-forms.mjs
import { BASE_URL, openSession } from './session.mjs';
import { createResults, filterGrid, gridRow, locales, openTab, signIn } from './access-world.mjs';
import { choosePeople } from './person-picker-helpers.mjs';
import { chooseOption, optionValues, selectedValue, waitForOptions } from './searchable-select.mjs';

const { check, section, finish } = createResults();
const api = await signIn();
const t = locales.fa;
const PREFIX = 'PW Forms';
const rows = async (path) => (await api(`${path}?C=&S=&P=1&I=100000`)).rows;
const cars = async () => (await rows('/api/core/Car/GridViewData')).filter((row) => row.Title?.startsWith(PREFIX));
async function cleanup() {
  for (const car of await cars()) await api(`/api/core/Car/Delete/${car.Id}`, {});
}
await cleanup();
const person = (await api('/api/core/Person/SearchSummaryByFullName/10/1?q=')).find((row) => row.firstName && row.lastName);
person.first = person.firstName;
person.last = person.lastName;

/** Runs `submit`, answers the save itself with an empty list and returns the body it was sent (undefined without a save). */
async function answerSave(page, url, submit) {
  let body;
  await page.route(url, (route) => {
    body = route.request().postDataJSON();
    return route.fulfill({
      status: 200, contentType: 'application/json', body: '[]',
      headers: { 'access-control-allow-origin': new URL(BASE_URL).origin, 'access-control-allow-credentials': 'true' },
    });
  });
  await submit();
  await page.waitForTimeout(700);
  await page.unroute(url);
  return body;
}

try {
  const { page, shot, close } = await openSession();
  page.setDefaultTimeout(8000);
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));

  await section('person form', async () => {
    await page.goto(`${BASE_URL}/persons/${person.id}/edit`, { waitUntil: 'commit' });
    await page.getByRole('tab').first().waitFor();
    const tabs = (await page.getByRole('tab').allInnerTexts()).map((text) => text.trim());
    check('person: no tab that gives access', !tabs.some((text) => /گروه|سطح|مناطق|منطقه/.test(text)), tabs.join(' | '));
    await page.waitForFunction(() => [...document.querySelectorAll('form input')].some((input) => input.value !== ''));
    await shot('person-form-tabs');
    const body = await answerSave(page, '**/Person/Update', () => page.locator('button[type=submit]').first().click());
    check('person: the save sends no access', body !== undefined && !Object.keys(body).some((key) => /location|accessGroup|accessLevel/i.test(key)), JSON.stringify(Object.keys(body ?? {})));
  });

  await section('car form', async () => {
    const f = t.cars;
    await page.goto(`${BASE_URL}/cars`, { waitUntil: 'commit' });
    await page.locator('.grid-view-headings').first().waitFor();
    await page.getByRole('button', { name: f.addButton }).click();
    const dialog = page.getByRole('dialog', { name: f.addTitle });
    await dialog.locator('#carTitle').fill(`${PREFIX} خودرو`);
    await choosePeople(page, t, dialog.locator('#carPerson'), f.fields.person, [person]);
    await dialog.locator('#carPlateString').fill('12');
    await chooseOption(dialog, '#carPlateString-1', { value: 'ب' });
    await dialog.locator('#carPlateString-2').fill(String(111 + Math.floor(Math.random() * 800)).replace(/0/g, '1'));
    await dialog.locator('#carPlateString-3').fill('99');
    await openTab(dialog, f.formSections.traffic);
    await waitForOptions(dialog, '#carVerificationStyle', 3);
    check('car: recognised by tag or plate by default', await selectedValue(dialog, '#carVerificationStyle') === '3');
    check('car: the three ways', (await optionValues(dialog, '#carVerificationStyle')).sort().join() === '1,2,3');
    await dialog.locator('#carTagNumber').fill(`PWTAG${Date.now()}`);
    await chooseOption(dialog, '#carVerificationStyle', { value: '1' });
    await shot('car-form-verification-style');
    const answered = page.waitForResponse((response) => response.url().includes('/Car/AddPersonCar/'));
    await dialog.locator('button[type=submit]').click();
    const response = await answered;
    await dialog.waitFor({ state: 'detached' });
    const car = (await cars())[0];
    check('car: saved with its way', response.status() === 200 && car?.VerificationStyle === 1, `${response.status()} ${JSON.stringify(car)}`);

    await filterGrid(page, t, f.fields.title, PREFIX, 'Car/GridView');
    await gridRow(page, `${PREFIX} خودرو`).getByRole('button', { name: f.editTitle }).click();
    const edit = page.getByRole('dialog', { name: new RegExp(`^${f.editTitle}`) });
    await openTab(edit, f.formSections.traffic);
    check('car: the saved way is shown again', await selectedValue(edit, '#carVerificationStyle') === '1');
    await chooseOption(edit, '#carVerificationStyle', { value: '2' });
    const updated = page.waitForResponse((r) => r.url().includes('/Car/UpdatePersonCar/'));
    await edit.locator('button[type=submit]').click();
    check('car: changed', (await updated).status() === 200 && (await cars())[0].VerificationStyle === 2);
  });
  check('no page error', pageErrors.length === 0, pageErrors.join(' | '));
  await close();
} finally {
  await cleanup();
}
finish();
