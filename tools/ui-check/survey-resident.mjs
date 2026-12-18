// Live check of the resident's survey pages against a test backend: the dashboard card, «نظرسنجی‌های من», answering a
// survey (the form's checks, the final confirm, the notice) and the result page. Answers the given survey for real.
// Usage: GUARDIAN_UI_URL=... GUARDIAN_UI_USER=<resident> GUARDIAN_UI_PASSWORD=... \
//        SURVEY_TO_ANSWER=<id of a running survey the resident has not answered> SURVEY_RESULT=<id of an answered survey with a visible result> \
//        node tools/ui-check/survey-resident.mjs
import { readFileSync } from 'node:fs';
import { BASE_URL, openSession } from './session.mjs';

const fa = JSON.parse(readFileSync(new URL('../../src/i18n/locales/fa.json', import.meta.url), 'utf8'));
const m = fa.mySurveys;
const toAnswer = process.env.SURVEY_TO_ANSWER;
const resultId = process.env.SURVEY_RESULT;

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
const settle = async () => {
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.waitForFunction(() => !document.querySelector('.animate-spin'), null, { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(300);
};

try {
  // --- dashboard card
  await page.goto(`${BASE_URL}/dashboard`, { waitUntil: 'commit' });
  const cardButton = page.getByRole('button', { name: fa.dashboard.surveyCardButton });
  await cardButton.waitFor();
  await settle();
  await shot('survey-r-01-dashboard');
  check('dashboard: the waiting surveys card is shown', await cardButton.isVisible());
  await cardButton.click();
  await page.waitForURL('**/my-surveys');

  // --- my surveys
  await page.getByRole('heading', { name: m.title }).waitFor();
  await settle();
  await shot('survey-r-02-my-surveys');
  const cards = page.locator('main li, main article');
  check('my surveys: cards listed', await cards.count() > 0, String(await cards.count()));
  check('my surveys: the waiting line is shown', (await page.locator('main').innerText()).includes(m.waiting.split('{{')[1]?.split('}}')[1]?.trim() ?? ''));

  // --- answer
  const answerButtons = page.getByRole('button', { name: m.answer });
  let opened = false;
  for (let index = 0; index < await answerButtons.count(); index += 1) {
    await answerButtons.nth(index).click();
    await page.waitForURL(/\/my-surveys\/[0-9a-f-]{36}\/[0-9a-f-]{36}$/);
    if (page.url().includes(toAnswer)) { opened = true; break; }
    await page.goBack();
    await settle();
  }
  check('answer: the chosen survey opens', opened, page.url());
  await settle();
  await shot('survey-r-03-answer-empty');

  await page.getByRole('button', { name: m.form.submit }).click();
  await page.waitForTimeout(500);
  const errors = page.locator('[id^="mySurvey-"][id$="-error"]');
  check('answer: required questions are marked', await errors.count() > 0, String(await errors.count()));
  check('answer: the page scrolls to the first question with an error', await page.evaluate(() => {
    const first = document.querySelector('[id^="mySurvey-"][id$="-error"]')?.closest('li');
    if (!first) return false;
    const box = first.getBoundingClientRect();
    return box.top >= -5 && box.top < window.innerHeight;
  }));
  await shot('survey-r-04-answer-errors');

  const questions = page.locator('li[id^="mySurvey-"][id$="-card"]');
  for (let index = 0; index < await questions.count(); index += 1) {
    const question = questions.nth(index);
    const radios = question.locator('input[type=radio]');
    const boxes = question.locator('input[type=checkbox]');
    const text = question.locator('textarea');
    if (await text.count()) {
      await text.fill(`پاسخ آزمایشی ${index + 1}: نور راهرو کم است.`);
    } else if (await boxes.count()) {
      await question.locator('label:has(input[type=checkbox])').first().click();
    } else if (await radios.count() === 5) {
      await question.locator('label').nth(3).click();
    } else if (await radios.count()) {
      await question.locator('label').first().click();
    }
  }
  await page.waitForTimeout(300);
  check('answer: errors clear once answered', await errors.count() === 0, String(await errors.count()));
  check('answer: the summary error goes with them', !(await page.locator('main').innerText()).includes(m.form.fixErrors));
  await shot('survey-r-05-answer-filled');

  await page.getByRole('button', { name: m.form.submit }).click();
  const confirm = page.locator('[role=dialog]');
  await confirm.waitFor();
  check('answer: a final confirm asks first', (await confirm.innerText()).includes(m.form.confirmTitle));
  await confirm.getByRole('button', { name: m.form.confirmButton }).click();
  await page.waitForURL('**/my-surveys');
  await settle();
  check('answer: notice after sending', (await page.locator('main').innerText()).includes(m.form.sent.split('«')[0].trim()));
  await shot('survey-r-06-sent');

  // the same address again: the survey is answered now
  const answeredCard = page.locator('main li, main article').filter({ hasText: m.answeredByMe.split('{{')[0].trim() });
  check('my surveys: the answered card says who answered', await answeredCard.count() > 0);

  // --- result
  if (resultId) {
    await page.goto(`${BASE_URL}/my-surveys/${resultId}/result`, { waitUntil: 'commit' });
    await settle();
    await shot('survey-r-07-result');
    const body = await page.locator('main').innerText();
    check('result: statistics shown to the resident', body.includes(fa.surveys.statistics.participation));
    check('result: text answers stay hidden', body.includes(m.textAnswersHidden) && !body.includes(fa.surveys.statistics.showTextAnswers));
  }
} catch (error) {
  failed += 1;
  console.log('FAIL (exception)', error.message.split('\n')[0]);
  await shot('survey-r-99-error').catch(() => {});
} finally {
  for (const entry of apiLog.filter(({ status }) => status >= 400)) console.log('API', entry.status, entry.method, entry.url);
  if (pageErrors.length) console.log('PAGE ERRORS', pageErrors);
  console.log(`\n${passed} passed, ${failed} failed`);
  await close();
}
