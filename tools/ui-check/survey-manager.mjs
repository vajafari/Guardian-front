// Live check of the manager's survey pages against a test backend: grid, new survey with every question type, the checks of
// the form, preview, save, save and publish, copy, delete, close, participants (both tabs, answer sheet) and statistics
// (KPIs, daily chart and its table, text answers). Creates surveys titled «PW …»; delete them afterwards.
// Usage: GUARDIAN_UI_URL=https://localhost:5174 GUARDIAN_UI_USER=... GUARDIAN_UI_PASSWORD=... \
//        SURVEY_WITH_ANSWERS=<id of a closed named survey with participants and text questions> node tools/ui-check/survey-manager.mjs
import { readFileSync } from 'node:fs';
import { BASE_URL, openSession } from './session.mjs';

const fa = JSON.parse(readFileSync(new URL('../../src/i18n/locales/fa.json', import.meta.url), 'utf8'));
const s = fa.surveys;
const answeredSurveyId = process.env.SURVEY_WITH_ANSWERS;
const stamp = Date.now().toString(36).toUpperCase();
const title = `PW نظرسنجی ${stamp}`;

let passed = 0;
let failed = 0;
function check(name, ok, detail = '') {
  if (ok) passed += 1; else failed += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${!ok && detail ? ` — ${detail}` : ''}`);
}

const { page, shot, apiLog, close } = await openSession();
page.setDefaultTimeout(20000);
const pageErrors = [];
page.on('pageerror', (error) => pageErrors.push(error.message));

async function settle() {
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.waitForTimeout(400);
}
const row = (text) => page.locator('tbody tr', { hasText: text });
const alertText = async () => (await page.locator('[role=alert], .alert').allInnerTexts()).join(' | ');

try {
  // --- grid
  await page.goto(`${BASE_URL}/surveys`, { waitUntil: 'commit' });
  await page.locator('tbody tr').first().waitFor();
  await settle();
  check('grid: rows load', await page.locator('tbody tr').count() > 1);
  check('grid: export buttons present', await page.getByRole('button', { name: 'CSV' }).count() > 0);
  await shot('survey-m-01-grid');

  // --- new survey: the form's own checks
  await page.getByRole('button', { name: s.addButton }).click();
  await page.waitForURL('**/surveys/new');
  await page.locator('#surveyTitle').waitFor();
  await page.getByRole('button', { name: s.form.save, exact: true }).click();
  check('new: empty title is refused in the browser', (await alertText()).includes(s.form.titleRequired), await alertText());

  await page.fill('#surveyTitle', title);
  await page.fill('#surveyDescription', 'برای آزمایش فرم طراحی. لطفاً به همهٔ پرسش‌ها پاسخ دهید.');
  check('new: description counter counts', (await page.locator('#surveyDescription + p, #surveyDescription ~ p').first().innerText()).includes('/'));
  const buildingsButton = page.locator('#surveyBuildings');
  if (Number(await buildingsButton.getAttribute('data-selected-count')) === 0) {
    await buildingsButton.click();
    await page.locator('[role=listbox] label').first().click();
    await page.keyboard.press('Escape');
  }
  check('new: a building is chosen', Number(await buildingsButton.getAttribute('data-selected-count')) >= 1);


  // --- questions of every type
  for (const type of [1, 2, 3, 4, 5]) {
    await page.locator('div.rounded-xl.bg-gray-50 button', { hasText: s.form.questionTypes[type] }).click();
  }
  const cards = page.locator('section[aria-labelledby=surveyQuestionsTitle] fieldset.rounded-xl');
  check('questions: five cards added', await cards.count() === 5, String(await cards.count()));
  const questionTitles = ['از امنیت ساختمان راضی هستید؟', 'نظافت راه‌پله‌ها چطور است؟', 'کدام امکانات را بیشتر لازم دارید؟', 'به مدیریت ساختمان چه امتیازی می‌دهید؟', 'پیشنهاد شما برای بهتر شدن ساختمان چیست؟'];
  for (const [index, text] of questionTitles.entries()) {
    await cards.nth(index).locator('input[id$="-title"]').fill(text);
  }
  // an empty option is refused under its card
  await page.getByRole('button', { name: s.form.save, exact: true }).click();
  check('questions: empty options are refused', (await cards.nth(1).locator('[role=alert]').count()) === 1 && (await alertText()).includes(s.form.questionsHaveErrors), await alertText());
  await shot('survey-m-02-question-errors');

  const single = cards.nth(1).locator('ul input');
  await single.nth(0).fill('خوب');
  await single.nth(1).fill('خوب');
  await page.getByRole('button', { name: s.form.save, exact: true }).click();
  check('questions: duplicate options are refused', (await cards.nth(1).locator('[role=alert]').innerText()).length > 0);
  await single.nth(1).fill('متوسط');
  await cards.nth(1).getByRole('button', { name: s.form.addOption }).click();
  await single.nth(2).fill('بد');

  const multi = cards.nth(2).locator('ul input');
  await multi.nth(0).fill('پارکینگ مهمان');
  await multi.nth(1).fill('باشگاه ورزشی');
  await cards.nth(2).getByRole('button', { name: s.form.addOption }).click();
  await multi.nth(2).fill('فضای سبز');
  await cards.nth(2).locator('input[id$="-min"]').fill('3');
  await cards.nth(2).locator('input[id$="-max"]').fill('2');
  await page.getByRole('button', { name: s.form.save, exact: true }).click();
  check('questions: min above max is refused', (await cards.nth(2).locator('[role=alert]').count()) === 1);
  await cards.nth(2).locator('input[id$="-min"]').fill('1');
  await cards.nth(4).locator('label', { hasText: s.form.required }).click();

  // move the rating question up one place and back
  await cards.nth(3).getByRole('button', { name: s.form.moveUp }).click();
  check('questions: move up swaps the cards', (await cards.nth(2).locator('input[id$="-title"]').inputValue()) === questionTitles[3]);
  await cards.nth(2).getByRole('button', { name: s.form.moveDown }).click();
  check('questions: move down brings it back', (await cards.nth(3).locator('input[id$="-title"]').inputValue()) === questionTitles[3]);

  // --- preview
  await page.getByRole('button', { name: s.form.preview }).click();
  const dialog = page.locator('[role=dialog]');
  await dialog.waitFor();
  check('preview: every question is shown', (await dialog.innerText()).includes(questionTitles[4]) && (await dialog.innerText()).includes('فضای سبز'));
  await page.waitForTimeout(300);
  await shot('survey-m-03-preview');
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'detached' }).catch(() => {});

  // --- save (a new survey moves to its own address)
  await page.getByRole('button', { name: s.form.save, exact: true }).click();
  await page.waitForURL(/\/surveys\/[0-9a-f-]{36}\/edit$/);
  const surveyId = page.url().split('/').at(-2);
  await page.locator('#surveyTitle').waitFor();
  await settle();
  check('save: notice after the first save', (await alertText()).includes(s.feedback.saved), await alertText());
  check('save: the questions came back in order', (await cards.nth(3).locator('input[id$="-title"]').inputValue()) === questionTitles[3]);
  check('save: three options of the single-choice question', await cards.nth(1).locator('ul input').count() === 3);
  check('save: the text question is optional', !(await cards.nth(4).locator('input[type=checkbox]').isChecked()));
  await shot('survey-m-04-saved');

  // --- save and publish
  await page.getByRole('button', { name: s.form.saveAndPublish }).click();
  await page.getByRole('button', { name: s.confirms.publishButton }).click();
  await page.waitForFunction((text) => document.body.innerText.includes(text), s.feedback.savedAndPublished);
  await settle();
  check('publish: badge shows the running state', (await page.locator('h1').locator('..').innerText()).includes(s.states['3']));
  check('publish: no publish button on a published survey', await page.getByRole('button', { name: s.form.saveAndPublish }).count() === 0);
  await shot('survey-m-05-published');

  // --- grid: copy, delete the copy, close
  await page.goto(`${BASE_URL}/surveys`, { waitUntil: 'commit' });
  const titleFilter = page.locator('thead input').first();
  await titleFilter.waitFor();
  await titleFilter.fill(stamp);
  await titleFilter.press('Enter');
  await row(title).first().waitFor();
  await settle();
  check('grid: the new survey is found', await row(title).count() === 1);
  await row(title).getByRole('button', { name: s.actions.copy }).click();
  await page.waitForURL(/\/surveys\/[0-9a-f-]{36}\/edit$/);
  await page.locator('#surveyTitle').waitFor();
  await settle();
  const copyId = page.url().split('/').at(-2);
  check('copy: opens the copy as a draft', copyId !== surveyId && (await page.getByRole('button', { name: s.form.saveAndPublish }).count()) === 1);
  check('copy: notice names the source', (await alertText()).includes(title), await alertText());
  check('copy: questions copied', await cards.count() === 5);

  await page.goto(`${BASE_URL}/surveys`, { waitUntil: 'commit' });
  await titleFilter.waitFor();
  await titleFilter.fill(stamp);
  await titleFilter.press('Enter');
  await page.waitForFunction(() => document.querySelectorAll('tbody tr').length >= 2);
  await settle();
  check('grid: original and copy listed', await row(stamp).count() === 2, String(await row(stamp).count()));
  const copyRow = page.locator('tbody tr', { has: page.getByRole('button', { name: s.actions.publish }) }).filter({ hasText: stamp });
  await copyRow.getByRole('button', { name: s.actions.delete }).click();
  await page.locator('[role=dialog]').getByRole('button', { name: s.confirms.deleteButton }).click();
  await page.waitForFunction(() => document.querySelectorAll('tbody tr').length === 1);
  check('delete: the copy is gone', await row(stamp).count() === 1);

  await row(stamp).getByRole('button', { name: s.actions.close }).click();
  await shot('survey-m-06-close-confirm');
  await page.locator('[role=dialog]').getByRole('button', { name: s.confirms.closeButton }).click();
  await page.waitForFunction((text) => [...document.querySelectorAll('tbody tr')].some((tr) => tr.innerText.includes(text)), s.closedEarly);
  await settle();
  check('close: badge says closed early', (await row(stamp).innerText()).includes(s.closedEarly), await row(stamp).innerText());
  check('close: no close button any more', await row(stamp).getByRole('button', { name: s.actions.close }).count() === 0);
  await shot('survey-m-07-closed');

  // --- edit of a closed survey: the end day is locked
  await row(stamp).getByRole('button', { name: s.actions.edit }).click();
  await page.locator('#surveyTitle').waitFor();
  await settle();
  check('closed: end day locked with a hint', await page.locator('#surveyEndDate').isDisabled().catch(async () => (await page.locator('#surveyEndDate input, input#surveyEndDate').first().isDisabled())) && (await page.locator('body').innerText()).includes(s.form.closedEndHint));

  if (answeredSurveyId) {
    // --- participants
    await page.goto(`${BASE_URL}/surveys/${answeredSurveyId}/participants`, { waitUntil: 'commit' });
    await page.locator('tbody tr').first().waitFor();
    await settle();
    check('participants: rows of the answered tab', await page.locator('tbody tr').count() >= 1);
    await shot('survey-m-08-participants');
    await page.locator('tbody tr').first().getByRole('button').first().click();
    const sheet = page.locator('[role=dialog]');
    await sheet.waitFor();
    await page.waitForTimeout(500);
    check('participants: the answer sheet opens read-only', (await sheet.locator('input:enabled, textarea:enabled').count()) === 0);
    await shot('survey-m-09-answer-sheet');
    await page.keyboard.press('Escape');
    await page.getByRole('tab', { name: new RegExp(s.participants.tabs.notAnswered) }).click();
    await settle();
    await shot('survey-m-10-not-answered');
    check('participants: not-answered tab shows its grid', await page.locator('[role=tabpanel]:not([hidden]) table').count() === 1);
    const [download] = await Promise.all([
      page.waitForEvent('download', { timeout: 20000 }),
      page.getByRole('button', { name: s.participants.exportAnswers }).click(),
    ]);
    check('participants: Excel of all answers downloads', download.suggestedFilename().endsWith('.xlsx'), download.suggestedFilename());

    // --- statistics
    await page.goto(`${BASE_URL}/surveys/${answeredSurveyId}/statistics`, { waitUntil: 'commit' });
    await page.locator('svg').first().waitFor();
    await settle();
    await shot('survey-m-11-statistics');
    const body = await page.locator('main, body').first().innerText();
    check('statistics: KPI tiles', body.includes(s.statistics.participation) && body.includes(s.statistics.eligible));
    const chart = page.locator('svg[viewBox="0 0 1000 200"]');
    check('statistics: daily chart drawn', await chart.count() === 1);
    if (await chart.count()) {
      const box = await chart.boundingBox();
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.waitForTimeout(200);
      check('statistics: hover shows a tooltip', (await page.locator('body').innerText()).includes(s.statistics.tooltipTotal.split(':')[0]));
      await page.getByRole('button', { name: s.statistics.showTable }).click();
      check('statistics: table view of the chart', await page.locator('table').count() >= 1);
    }
    await page.getByRole('button', { name: s.statistics.showTextAnswers }).first().click();
    const textDialog = page.locator('[role=dialog]');
    await textDialog.waitFor();
    await textDialog.locator('tbody tr').first().waitFor().catch(() => {});
    await page.waitForTimeout(500);
    check('statistics: text answers grid has rows', await textDialog.locator('tbody tr').count() >= 1);
    await shot('survey-m-12-text-answers');
    await page.keyboard.press('Escape');
    const placeKind = page.locator('#surveyStatisticsPlaceKind');
    if (await placeKind.count()) {
      await placeKind.selectOption('2');
      await settle();
      await shot('survey-m-13-statistics-shops');
      check('statistics: place kind filter answers', !(await page.locator('body').innerText()).includes(s.errors.unknown));
    }
  }
} catch (error) {
  failed += 1;
  console.log('FAIL (exception)', error.message.split('\n')[0]);
  await shot('survey-m-99-error').catch(() => {});
} finally {
  for (const entry of apiLog.filter(({ status }) => status >= 400)) console.log('API', entry.status, entry.method, entry.url);
  if (pageErrors.length) console.log('PAGE ERRORS', pageErrors);
  console.log(`\n${passed} passed, ${failed} failed`);
  await close();
}
