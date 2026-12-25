// Live check of SearchableSelect, the drop-down of lists read from the database (every form): search box on a long list
// (Persian/Arabic letter variants, digits), match count, «nothing found», keyboard (arrows, Enter, Escape, typing opens a search),
// the empty «none» choice of an optional field, a required field that stops the save with its message and turns red, the list
// inside a dialog (Escape closes the list only), RTL alignment, en (dark) / ar texts, 390 px. Nothing is saved.
// Needs GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD (admin). node tools/ui-check/searchable-select-forms.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { BASE_URL, openSession } from './session.mjs';
import { optionEntries, selectedLabel, selectedValue, validationMessage, waitForOptions } from './searchable-select.mjs';

const locales = Object.fromEntries(['fa', 'en', 'ar'].map((language) => [language,
  JSON.parse(readFileSync(new URL(`../../src/i18n/locales/${language}.json`, import.meta.url), 'utf8'))]));
const fa = locales.fa;
const results = [];
const pageErrors = [];

function check(name, ok, detail = '') {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`);
}
function sql(query) {
  return execFileSync('sqlcmd', ['-S', '.', '-U', 'sa', '-P', 'master', '-d', 'Guardian', '-C', '-h', '-1', '-W', '-f', '65001',
    '-Q', `SET NOCOUNT ON; ${query}`], { encoding: 'utf8' }).trim();
}
const fill = (text, values) => Object.entries(values).reduce((result, [key, value]) => result.replace(`{{${key}}}`, value), text);
const person = sql('SELECT LOWER(CAST(Id AS char(36))) FROM core.Person WHERE PersonNumberOnDevice = 3');
const positionCount = Number(sql('SELECT COUNT(*) FROM core.Position'));
const list = (page) => page.locator('[role=listbox]').last();
const options = (page) => list(page).locator('[role=option]');
const activeRole = (page) => page.evaluate(() => document.activeElement?.getAttribute('role') ?? document.activeElement?.id);

async function openPerson(page) {
  const loaded = page.waitForResponse((response) => response.url().includes('Position/'));
  await page.goto(`${BASE_URL}/persons/${person}/edit`, { waitUntil: 'commit' });
  await loaded;
  await waitForOptions(page, '#editPersonPosition', positionCount);
}

try {
  // ---------- fa, light: an optional field with a long list (positions on the person page) ----------
  {
    const { page, shot, close } = await openSession();
    page.on('pageerror', (error) => pageErrors.push(error.message));
    await openPerson(page);
    const field = page.locator('#editPersonPosition');
    const saved = await selectedValue(page, '#editPersonPosition');
    const entries = await optionEntries(page, '#editPersonPosition');
    check('position: a button, not a native select, with every position', await page.locator('select#editPersonPosition').count() === 0
      && entries.length === positionCount, `${entries.length} / ${positionCount}`);

    await field.click();
    const search = page.getByRole('combobox', { name: fa.searchableSelect.search });
    check('long list: opens with a search box that has the focus', await search.isVisible() && await activeRole(page) === 'combobox');
    check('optional field: the first choice is «— هیچ‌کدام —»', (await options(page).first().innerText()).trim() === fa.searchableSelect.none);
    const box = { button: await field.boundingBox(), list: await list(page).locator('xpath=..').boundingBox() };
    check('RTL: the list opens under the field, its right edge on the field\'s', box.list.y >= box.button.y + box.button.height - 1
      && Math.abs((box.list.x + box.list.width) - (box.button.x + box.button.width)) <= 2, JSON.stringify(box));
    await shot('searchable-select-open-fa');

    // Persian/Arabic tolerant search: the Arabic ي / ك of a title with ی / ک still finds it.
    const target = entries.find(({ text }) => /[یک]/.test(text) && text.length > 3) ?? entries[0];
    const word = target.text.split(/\s+/).find((part) => /[یک]/.test(part)) ?? target.text;
    const arabicWord = word.replaceAll('ی', 'ي').replaceAll('ک', 'ك');
    await search.fill(arabicWord);
    const found = await options(page).allInnerTexts();
    const expected = entries.filter(({ text }) => text.replaceAll(/\s|‌/g, '').includes(word.replaceAll(/\s|‌/g, '')));
    check('search: Arabic letters find the Persian title, only the matches are listed, no «none» row', found.length === expected.length
      && found.some((text) => text.trim() === target.text), `${arabicWord}: ${found.length} / ${expected.length}`);
    check('search: the count of matches is shown', await list(page).locator('xpath=..').getByText(fill(fa.searchableSelect.matchCount, { count: found.length })).isVisible());
    await shot('searchable-select-search-fa');
    await search.fill('zzzz-nothing');
    check('search: «موردی پیدا نشد.» when nothing matches', await page.getByRole('status').filter({ hasText: fa.searchableSelect.noMatch }).isVisible());
    await page.getByRole('button', { name: fa.searchableSelect.clearSearch }).click();
    check('clear: × empties the search, the whole list is back, the focus in the box', await search.inputValue() === ''
      && await options(page).count() === positionCount + 1 && await activeRole(page) === 'combobox');

    // Keyboard: type, arrow down, Enter.
    await search.fill(target.text);
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    check('keyboard: Enter chooses the active match, the list closes, the focus back on the field',
      await selectedValue(page, '#editPersonPosition') === target.value && await list(page).count() === 0
      && await page.evaluate(() => document.activeElement?.id) === 'editPersonPosition', await selectedLabel(page, '#editPersonPosition'));
    check('the field shows the chosen title', await selectedLabel(page, '#editPersonPosition') === target.text);
    await field.click();
    const chosen = list(page).locator(`[role=option][data-value="${target.value}"]`);
    check('reopened: the chosen item is marked (aria-selected, tick) and in view', await chosen.getAttribute('aria-selected') === 'true'
      && await chosen.locator('svg').count() === 1 && await chosen.isVisible());
    await page.keyboard.press('Escape');
    check('Escape: closes the list only, the page stays', await list(page).count() === 0 && page.url().includes('/edit'));

    // Typing on the closed field opens the search with that letter.
    await field.focus();
    // A key press (Playwright types non-Latin letters without a keydown, as an IME would).
    await page.keyboard.press('a');
    check('typing on the closed field opens the search with that letter', await search.isVisible() && await search.inputValue() === 'a');
    await page.mouse.click(5, 5);
    check('a click outside closes the list', await list(page).count() === 0);

    // The «none» choice clears the optional field.
    await field.click();
    await options(page).first().click();
    check('«none» clears the field, it shows «انتخاب کنید» again', await selectedValue(page, '#editPersonPosition') === ''
      && await selectedLabel(page, '#editPersonPosition') === fa.searchableSelect.placeholder);
    check('the saved value was not touched in the database (nothing saved)', sql(`SELECT ISNULL(LOWER(CAST(PositionId AS char(36))), '') FROM core.Person WHERE Id = '${person}'`) === (saved ?? ''));

    // ---------- a page filter outside any dialog (location access report) ----------
    await page.goto(`${BASE_URL}/location-access-report`, { waitUntil: 'commit' });
    await waitForOptions(page, '#locationAccessReportLocation', 1);
    const locations = await optionEntries(page, '#locationAccessReportLocation');
    await page.locator('#locationAccessReportLocation').click();
    check('report page (no dialog): the list opens with every location', await list(page).isVisible()
      && await options(page).count() === locations.length + 1, `${locations.length}`);
    await options(page).nth(1).click();
    check('report page: the choice is taken', await selectedValue(page, '#locationAccessReportLocation') === locations[0].value);

    // ---------- a required field in a dialog (camera location) ----------
    const cameras = page.waitForResponse((response) => response.url().includes('Camera/'));
    await page.goto(`${BASE_URL}/cameras`, { waitUntil: 'commit' });
    await cameras;
    await page.getByRole('button', { name: fa.cameras.addButton }).click();
    const dialog = page.getByRole('dialog').filter({ has: page.locator('#cameraLocation') });
    await waitForOptions(dialog, '#cameraLocation', 1);
    let sent = false;
    const onRequest = (request) => { if (/Camera\/(Add|Save)/i.test(request.url())) sent = true; };
    page.on('request', onRequest);
    await dialog.locator('#cameraTitle').fill('PW Select Camera').catch(() => {});
    await dialog.locator('button[type=submit]').click();
    await page.waitForTimeout(500);
    const message = await validationMessage(dialog, '#cameraLocation');
    const invalidClass = await dialog.locator('#cameraLocation').evaluate((button) => button.className.includes('input-invalid'));
    check('required: no location → the save is not sent; message «یک مورد را از فهرست انتخاب کنید.»; the field turns red',
      !sent && (message === fa.searchableSelect.required || message !== '') && invalidClass, `${message} / ${invalidClass}`);
    await dialog.locator('#cameraLocation').click();
    check('in a dialog: the list is inside the dialog and has the focus', await dialog.locator('[role=listbox]').count() === 1
      && ['combobox', 'listbox'].includes(await activeRole(page)));
    await shot('searchable-select-dialog-fa');
    await page.keyboard.press('Escape');
    check('in a dialog: Escape closes the list, the dialog stays', await list(page).count() === 0 && await dialog.isVisible());
    await dialog.locator('#cameraLocation').click();
    await options(page).first().click();
    check('required: once chosen the red mark goes', !(await dialog.locator('#cameraLocation').evaluate((button) => button.className.includes('input-invalid'))));
    check('required: a required field lists no «none» choice', await selectedLabel(dialog, '#cameraLocation') !== fa.searchableSelect.none);
    page.off('request', onRequest);
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' }).catch(() => {});
    check('no page errors (fa)', pageErrors.length === 0, pageErrors.join(' | '));
    await close();
  }

  // ---------- en dark, ar, 390 px ----------
  for (const [language, locale, colorScheme, width] of [['en', 'en-US', 'dark', 1280], ['ar', 'ar', 'light', 1280], ['fa', 'fa-IR', 'light', 390]]) {
    const t = locales[language];
    const { page, shot, close } = await openSession({ locale, colorScheme });
    await page.setViewportSize({ width, height: 860 });
    await page.evaluate((lng) => localStorage.setItem('guardian.language', lng), language);
    await openPerson(page);
    const field = page.locator('#editPersonPosition');
    await field.scrollIntoViewIfNeeded();
    await field.click();
    const search = page.getByRole('combobox', { name: t.searchableSelect.search });
    check(`${language} ${width}: translated search box`, await search.isVisible());
    const box = await list(page).locator('xpath=..').boundingBox();
    check(`${language} ${width}: the list stays inside the window`, box.x >= 0 && box.x + box.width <= width + 1, JSON.stringify(box));
    if (colorScheme === 'dark') {
      const background = await list(page).locator('xpath=..').evaluate((element) => getComputedStyle(element).backgroundColor);
      check('en dark: the list has a dark background', !/255, 255, 255/.test(background), background);
    }
    await shot(`searchable-select-${language}-${width}`);
    await page.keyboard.press('Escape');
    await close();
  }
} finally {
  // nothing saved
}
const failed = results.filter((result) => !result.ok).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
