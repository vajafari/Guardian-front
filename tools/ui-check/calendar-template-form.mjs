// Live check of the calendar template form and the calendar form (rows of intervals / days) and of the control heights:
// - the intervals table scrolls on its own inside the dialog (the title, the fields above it, «افزودن بازه» and «ذخیره»
//   stay in view, the header row of the table stays on top), the dialog never grows past the screen, adding a row scrolls to it;
// - deleting intervals (any row, down to none → the «at least one interval» message in the pinned alert, nothing is sent);
// - a space template (audience / purpose columns), an existing template with many rows (the pool's), the calendar form's days;
// - fa light 1366×650, en dark, ar and a 390 px phone;
// - every drop-down (database list, multi list, native list) has the height of the text boxes of its form, even in the
//   small form of the car dialog; the compact selects (date picker month / year, plate parts) keep their own height.
// Nothing is saved: the dialogs are closed with Escape. Needs GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD.
// node tools/ui-check/calendar-template-form.mjs
import { readFileSync } from 'node:fs';
import { BASE_URL, openSession } from './session.mjs';
import { chooseOption } from './searchable-select.mjs';

const locales = Object.fromEntries(['fa', 'en', 'ar'].map((language) => [language,
  JSON.parse(readFileSync(new URL(`../../src/i18n/locales/${language}.json`, import.meta.url), 'utf8'))]));
let failures = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failures += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`);
};
const box = (locator) => locator.evaluate((element) => {
  const rect = element.getBoundingClientRect();
  return { top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right, height: rect.height, width: rect.width };
});
const inViewport = async (page, locator) => {
  const rect = await box(locator);
  const { innerWidth, innerHeight } = await page.evaluate(() => ({ innerWidth: window.innerWidth, innerHeight: window.innerHeight }));
  return rect.top >= -0.5 && rect.bottom <= innerHeight + 0.5 && rect.left >= -0.5 && rect.right <= innerWidth + 0.5;
};
const height = async (locator) => (await box(locator)).height;

/** The scrolling part of the intervals: the container that holds the table. */
const scroller = (dialog) => dialog.locator('div.overflow-auto').filter({ has: dialog.page().locator('table') }).first();
const scrollInfo = (locator) => locator.evaluate((element) => ({ scrollHeight: element.scrollHeight, clientHeight: element.clientHeight, scrollTop: element.scrollTop }));

/** What must hold for a dialog whose rows scroll on their own. */
async function checkFrame(page, dialog, tag, { addButton, saveLabel, title, firstField, rowsCount }) {
  const content = page.locator('.dialog-content').last();
  const frame = await box(content);
  const viewport = await page.evaluate(() => ({ height: window.innerHeight, scrollY: window.scrollY }));
  check(`${tag}: the dialog stays inside the screen`, frame.top >= -0.5 && frame.bottom <= viewport.height + 0.5, `${Math.round(frame.top)}–${Math.round(frame.bottom)} of ${viewport.height}`);
  const dialogScroll = await content.evaluate((element) => ({ scrollHeight: element.scrollHeight, clientHeight: element.clientHeight }));
  check(`${tag}: the dialog itself does not scroll`, dialogScroll.scrollHeight <= dialogScroll.clientHeight + 1, JSON.stringify(dialogScroll));
  const formBody = await dialog.locator('.form-container').first().evaluate((element) => ({ scrollHeight: element.scrollHeight, clientHeight: element.clientHeight, overflowY: getComputedStyle(element).overflowY }));
  check(`${tag}: the form body does not scroll, only the rows do`, formBody.overflowY !== 'auto' && formBody.overflowY !== 'scroll' && formBody.scrollHeight <= formBody.clientHeight + 1, JSON.stringify(formBody));
  const rows = await scrollInfo(scroller(dialog));
  check(`${tag}: ${rowsCount} rows are taller than their area, so that area scrolls`, rows.scrollHeight > rows.clientHeight + 4, JSON.stringify(rows));
  check(`${tag}: the page behind does not scroll`, viewport.scrollY === 0);
  for (const [name, locator] of [['the title', title], ['the first field', firstField], ['the add button', addButton], ['the save button', saveLabel]]) {
    check(`${tag}: ${name} is in view while the rows are scrolled`, await locator.isVisible() && await inViewport(page, locator), JSON.stringify(await box(locator)));
  }
}

async function scrollBehaviour(page, dialog, tag, addButton, rowLocator) {
  const area = scroller(dialog);
  // the last row added is in view (the area scrolled down to it)
  await addButton.click();
  await page.waitForTimeout(250);
  const areaBox = await box(area);
  const lastBox = await box(rowLocator.last());
  check(`${tag}: a row just added is scrolled into view`, lastBox.bottom <= areaBox.bottom + 1 && lastBox.top >= areaBox.top - 1, `${Math.round(lastBox.top)}–${Math.round(lastBox.bottom)} in ${Math.round(areaBox.top)}–${Math.round(areaBox.bottom)}`);
  // the header row stays at the top of the area while the rows move under it
  await area.evaluate((element) => { element.scrollTop = 140; });
  await page.waitForTimeout(150);
  const head = await box(dialog.locator('thead th').first());
  const areaNow = await box(area);
  check(`${tag}: the table header stays at the top while scrolling`, Math.abs(head.top - areaNow.top) < 2, `${Math.round(head.top)} / ${Math.round(areaNow.top)}`);
  const scrolled = (await scrollInfo(area)).scrollTop;
  check(`${tag}: the rows scrolled`, scrolled > 0, String(scrolled));
}

/** The close button of the dialog (Escape does nothing once the focused delete button of a row has removed itself). */
async function closeDialog(page, dialog) {
  await dialog.locator('button.close-button').click();
  await dialog.waitFor({ state: 'hidden' });
}

async function openTemplateAdd(page, texts) {
  const loaded = page.waitForResponse((response) => response.url().includes('/CalendarTemplate/GridViewData'));
  await page.goto(`${BASE_URL}/calendar-templates`, { waitUntil: 'commit' });
  await loaded;
  await page.locator('tr.grid-view-row').first().waitFor();
  await page.getByRole('button', { name: texts.calendarTemplates.addButton, exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('heading', { name: texts.calendarTemplates.addTitle }).waitFor();
  await page.waitForTimeout(500);
  return dialog;
}

// ---------- fa, light, 1366×650: the template form ----------
{
  const t = locales.fa;
  const { page, shot, close, apiLog } = await openSession({ colorScheme: 'light' });
  const tag = 'fa/template';
  try {
    await page.setViewportSize({ width: 1366, height: 650 });
    const saveRequests = [];
    page.on('request', (request) => { if (request.url().includes('/CalendarTemplate/Save') && request.method() === 'POST') saveRequests.push(request.url()); });
    let dialog = await openTemplateAdd(page, t);
    const addRow = dialog.getByRole('button', { name: t.calendarTemplates.addRow, exact: true });
    const save = dialog.getByRole('button', { name: t.calendarTemplates.save, exact: true });
    const rowsOf = () => dialog.locator('tbody tr');
    check(`${tag}: a new template starts with one interval`, await rowsOf().count() === 1);

    // heights: every control of the form's first row has the height of the text boxes
    const numberHeight = await height(dialog.locator('#calendarTemplateNumber'));
    const usageHeight = await height(dialog.locator('#calendarTemplateUsage'));
    check(`${tag}: the usage drop-down is as tall as the text boxes`, Math.abs(numberHeight - usageHeight) < 0.5, `${numberHeight} / ${usageHeight}`);

    for (let index = 0; index < 20; index += 1) await addRow.click();
    await page.waitForTimeout(300);
    check(`${tag}: twenty intervals added`, await rowsOf().count() === 21);
    const title = dialog.getByRole('heading', { name: t.calendarTemplates.addTitle });
    await checkFrame(page, dialog, tag, { addButton: addRow, saveLabel: save, title, firstField: dialog.locator('#calendarTemplateNumber'), rowsCount: 21 });
    await scrollBehaviour(page, dialog, tag, addRow, rowsOf());
    await shot('calendar-template-scroll-fa');

    // delete a row in the middle: the others stay, the rows keep scrolling
    const before = await rowsOf().count();
    await rowsOf().nth(3).locator('button').last().click();
    await page.waitForTimeout(200);
    check(`${tag}: deleting an interval removes only that row`, await rowsOf().count() === before - 1);
    check(`${tag}: no error is shown after deleting`, await dialog.locator('.alert').count() === 0);

    // delete down to one row, then the last one: the save is refused with the message, nothing is sent
    while (await rowsOf().count() > 1) await rowsOf().first().locator('button').last().click();
    await rowsOf().first().locator('button').last().click();
    await page.waitForTimeout(200);
    check(`${tag}: every interval can be deleted`, await rowsOf().count() === 0);
    await dialog.locator('#calendarTemplateTitle').fill('PW scroll check');
    await dialog.locator('#calendarTemplateNumber').fill('9199');
    await save.click();
    await page.waitForTimeout(500);
    const alertText = (await dialog.locator('.alert').allInnerTexts()).join(' ');
    check(`${tag}: no interval left → «${t.calendarTemplates.errors['details-required']}» in the pinned alert`, alertText.includes(t.calendarTemplates.errors['details-required']), alertText);
    check(`${tag}: nothing was sent to the server`, saveRequests.length === 0);
    check(`${tag}: the alert is in view and the save button too`, await inViewport(page, dialog.locator('.alert').first()) && await inViewport(page, save));
    await shot('calendar-template-no-rows-fa');

    // a space template: audience / purpose columns, rows scroll the same way, heights of the row's controls match
    await addRow.click();
    await chooseOption(dialog, '#calendarTemplateUsage', { label: t.calendarTemplates.usages[2] });
    await page.waitForTimeout(300);
    for (let index = 0; index < 15; index += 1) await addRow.click();
    await page.waitForTimeout(300);
    check(`${tag}: a space template has the audience and purpose columns`, await dialog.locator('thead th').count() === 6, String(await dialog.locator('thead th').count()));
    await checkFrame(page, dialog, `${tag}/space`, { addButton: addRow, saveLabel: save, title, firstField: dialog.locator('#calendarTemplateNumber'), rowsCount: 16 });
    const rowControls = await rowsOf().first().evaluate((row) => [...row.querySelectorAll('input, button.input')].map((element) => element.getBoundingClientRect().height).filter((value) => value > 4));
    check(`${tag}/space: in a row the time boxes and the two drop-downs have one height`, rowControls.length >= 5 && rowControls.every((value) => Math.abs(value - rowControls[0]) < 0.5), rowControls.join(' / '));
    await closeDialog(page, dialog);

    // an existing template with many rows (the pool's): opens scrolled to the top, rows scroll, nothing is saved
    const loaded = page.waitForResponse((response) => response.url().includes('/CalendarTemplate/GetById/'));
    await page.locator('tr.grid-view-row').filter({ has: page.locator('td', { hasText: /^3$/u }) }).first().locator('button').first().click();
    await loaded;
    dialog = page.getByRole('dialog');
    await dialog.getByRole('heading', { name: new RegExp(`^${t.calendarTemplates.editTitle}`, 'u') }).waitFor();
    await page.waitForTimeout(600);
    const existingRows = await rowsOf().count();
    check(`${tag}/edit: an existing template opens with its intervals`, existingRows >= 7, String(existingRows));
    await checkFrame(page, dialog, `${tag}/edit`, {
      addButton: addRow, saveLabel: save, title: dialog.getByRole('heading').first(), firstField: dialog.locator('#calendarTemplateNumber'), rowsCount: existingRows,
    });
    await rowsOf().first().locator('button').last().click();
    await page.waitForTimeout(200);
    check(`${tag}/edit: deleting one of its intervals leaves the others`, await rowsOf().count() === existingRows - 1);
    await closeDialog(page, dialog);
    check(`${tag}: no Save call went out in the whole run`, saveRequests.length === 0 && !apiLog.some((entry) => entry.status >= 400 && /CalendarTemplate/u.test(entry.url)));
  } finally {
    await close();
  }
}

// ---------- fa: the calendar form (days) ----------
{
  const t = locales.fa;
  const { page, shot, close } = await openSession({ colorScheme: 'light' });
  const tag = 'fa/calendar';
  try {
    await page.setViewportSize({ width: 1366, height: 650 });
    const loaded = page.waitForResponse((response) => response.url().includes('/Calendar/GridViewData'));
    await page.goto(`${BASE_URL}/calendars`, { waitUntil: 'commit' });
    await loaded;
    await page.locator('tr.grid-view-row').first().waitFor();
    await page.getByRole('button', { name: t.calendars.addButton, exact: true }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('heading', { name: t.calendars.addTitle }).waitFor();
    await page.waitForTimeout(600);
    const addRow = dialog.getByRole('button', { name: t.calendars.addRow, exact: true });
    const save = dialog.getByRole('button', { name: t.calendars.save, exact: true });
    const rowsOf = () => dialog.locator('tbody tr');
    for (let index = 0; index < 20; index += 1) await addRow.click();
    await page.waitForTimeout(300);
    check(`${tag}: twenty-one days listed`, await rowsOf().count() === 21);
    await checkFrame(page, dialog, tag, {
      addButton: addRow, saveLabel: save, title: dialog.getByRole('heading', { name: t.calendars.addTitle }), firstField: dialog.locator('#calendarNumber'), rowsCount: 21,
    });
    await scrollBehaviour(page, dialog, tag, addRow, rowsOf());
    await rowsOf().nth(2).locator('button').last().click();
    await page.waitForTimeout(200);
    check(`${tag}: deleting a day removes only that row`, await rowsOf().count() === 21);
    const numberHeight = await height(dialog.locator('#calendarNumber'));
    for (const id of ['#calendarType', '#calendarBuildingSpace']) {
      const selectHeight = await height(dialog.locator(id));
      check(`${tag}: ${id} is as tall as the text boxes`, Math.abs(numberHeight - selectHeight) < 0.5, `${numberHeight} / ${selectHeight}`);
    }
    await shot('calendar-days-scroll-fa');
    // the compact month / year drop-downs of the date picker keep their own small height
    await rowsOf().first().locator('button.date-input-button').click();
    const picker = page.locator('.date-picker');
    await picker.waitFor();
    const compact = await picker.locator('button.input').evaluateAll((buttons) => buttons.map((button) => button.getBoundingClientRect().height));
    check(`${tag}: the date picker's month and year drop-downs keep their compact height (32 px)`, compact.length === 2 && compact.every((value) => Math.abs(value - 32) < 0.5), compact.join(' / '));
    await page.keyboard.press('Escape');
    await picker.waitFor({ state: 'hidden' });
    await closeDialog(page, dialog);
  } finally {
    await close();
  }
}

// ---------- en dark / ar / 390 px: the template form fits and scrolls ----------
for (const [language, scheme, locale, size] of [['en', 'dark', 'en-US', { width: 1366, height: 650 }], ['ar', 'light', 'ar-SA', { width: 1366, height: 650 }],
  ['fa', 'light', 'fa-IR', { width: 390, height: 780 }]]) {
  const t = locales[language];
  const { page, shot, close } = await openSession({ colorScheme: scheme, locale });
  const tag = `${language}/${scheme}/${size.width}`;
  try {
    await page.addInitScript((lng) => localStorage.setItem('guardian.language', lng), language);
    await page.setViewportSize(size);
    const dialog = await openTemplateAdd(page, t);
    const addRow = dialog.getByRole('button', { name: t.calendarTemplates.addRow, exact: true });
    const save = dialog.getByRole('button', { name: t.calendarTemplates.save, exact: true });
    for (let index = 0; index < 14; index += 1) await addRow.click();
    await page.waitForTimeout(300);
    await checkFrame(page, dialog, tag, {
      addButton: addRow, saveLabel: save, title: dialog.getByRole('heading', { name: t.calendarTemplates.addTitle }), firstField: dialog.locator('#calendarTemplateNumber'), rowsCount: 15,
    });
    const sideways = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
    check(`${tag}: the page has no sideways scroll`, sideways);
    await shot(`calendar-template-scroll-${language}-${scheme}-${size.width}`);
    await closeDialog(page, dialog);
  } finally {
    await close();
  }
}

// ---------- heights of the drop-downs against the text boxes elsewhere ----------
{
  const t = locales.fa;
  const { page, shot, close } = await openSession({ colorScheme: 'light' });
  try {
    // native list + database list in a toolbar (reservations page)
    await page.goto(`${BASE_URL}/reservations`, { waitUntil: 'commit' });
    await page.locator('select.input').first().waitFor();
    await page.waitForTimeout(800);
    const native = await height(page.locator('select.input').first());
    const searchable = await height(page.locator('button.input[aria-haspopup="listbox"]').first());
    check('reservations toolbar: the native list is as tall as the database list', Math.abs(native - searchable) < 0.5, `${native} / ${searchable}`);
    await shot('heights-reservations-toolbar');

    // the car form is a small form (h-10 text boxes): the type and plate-type drop-downs match them, the plate parts keep their own
    await page.goto(`${BASE_URL}/cars`, { waitUntil: 'commit' });
    await page.getByRole('button', { name: t.cars.addButton, exact: true }).click();
    const dialog = page.getByRole('dialog');
    await dialog.locator('#carType').waitFor();
    await page.waitForTimeout(600);
    const typeHeight = await height(dialog.locator('#carType'));
    const textBox = await height(dialog.locator('#carTitle'));
    check('car form: the car type drop-down is as tall as the form\'s text boxes', Math.abs(typeHeight - textBox) < 0.5, `${typeHeight} / ${textBox}`);
    const plateTypeHeight = await height(dialog.locator('#carPlateType'));
    check('car form: the plate type drop-down is as tall as the text boxes', Math.abs(plateTypeHeight - textBox) < 0.5, `${plateTypeHeight} / ${textBox}`);
    await shot('heights-car-form');
    await page.keyboard.press('Escape');
  } finally {
    await close();
  }
}

console.log(failures === 0 ? '\nAll checks passed.' : `\n${failures} check(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
