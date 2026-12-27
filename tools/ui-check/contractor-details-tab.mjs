// Live check of the contractor form's «مشخصات» tab: four titled sections — the contractor (title on its own row, type, economic
// code, subject, «فعال») with the cooperation period (start, end) under it, beside contact (phone, address) with the notes under it;
// the whole tab without a scroll bar on a laptop screen (1366×650) in a 1120 px dialog; stacked on a narrow screen; en (dark) and ar
// titles. Nothing is saved.
// Needs GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD (admin). node tools/ui-check/contractor-details-tab.mjs
import { readFileSync } from 'node:fs';
import { BASE_URL, openSession } from './session.mjs';

const locales = Object.fromEntries(['fa', 'en', 'ar'].map((language) => [language,
  JSON.parse(readFileSync(new URL(`../../src/i18n/locales/${language}.json`, import.meta.url), 'utf8'))]));
const results = [];
const pageErrors = [];
function check(name, ok, detail = '') {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`);
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** Section of each field (its legend) and the boxes of the sections. */
const layout = (dialog) => dialog.evaluate((element) => {
  const panel = element.querySelector('[role=tabpanel]:not([hidden])');
  const sections = [...panel.querySelectorAll('fieldset')].map((fieldset) => {
    const box = fieldset.getBoundingClientRect();
    return { legend: fieldset.querySelector('legend').textContent.trim(), x: Math.round(box.x), y: Math.round(box.y), width: Math.round(box.width),
      fields: [...fieldset.querySelectorAll('input:not([type=checkbox]), select, textarea, button[aria-haspopup="listbox"]')].map((field) => field.id).filter(Boolean) };
  });
  const tile = panel.querySelector('label:has(input[type=checkbox])').getBoundingClientRect();
  const subject = panel.querySelector('#contractorSubject').getBoundingClientRect();
  const title = panel.querySelector('#contractorTitle').getBoundingClientRect();
  const type = panel.querySelector('#contractorType').getBoundingClientRect();
  const scroller = [panel, ...panel.querySelectorAll('*')].find((node) => node.scrollHeight > node.clientHeight + 1 && getComputedStyle(node).overflowY !== 'visible'
    && node.tagName !== 'TEXTAREA');
  return { sections, tileBesideSubject: Math.abs(tile.bottom - subject.bottom) <= 2 && Math.abs(tile.height - subject.height) <= 2,
    titleOwnRow: title.width > type.width * 1.8, dialogWidth: Math.round(element.getBoundingClientRect().width),
    panelWidth: Math.round(panel.getBoundingClientRect().width), fits: panel.scrollWidth <= panel.clientWidth + 1, scrolls: Boolean(scroller) };
});

for (const [language, locale, colorScheme, width, height] of [['fa', 'fa-IR', 'light', 1366, 650], ['en', 'en-US', 'dark', 1280, 720], ['ar', 'ar', 'light', 1280, 720], ['fa', 'fa-IR', 'light', 390, 844]]) {
  const t = locales[language];
  const s = t.contractors.formSections;
  const { page, shot, close } = await openSession({ locale, colorScheme });
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await page.setViewportSize({ width, height });
  await page.evaluate((lng) => localStorage.setItem('guardian.language', lng), language);
  const loaded = page.waitForResponse((response) => response.url().includes('Contractor/GridView'));
  await page.goto(`${BASE_URL}/contractors`, { waitUntil: 'commit' });
  await loaded;
  if (width < 500) {
    const toggle = page.locator('button[aria-controls="dashboard-side-menu"][aria-expanded="true"]');
    if (await toggle.count()) await toggle.click();
  }
  await page.getByRole('button', { name: t.contractors.addButton }).click();
  const dialog = page.getByRole('dialog').filter({ has: page.locator('#contractorTitle') });
  await dialog.locator('#contractorTitle').waitFor();
  const box = await layout(dialog);
  const tag = `${language} ${width}`;
  check(`${tag}: four sections in order — contractor, period, contact, notes`, same(box.sections.map((section) => section.legend), [s.identity, s.term, s.contact, s.notes]),
    box.sections.map((section) => section.legend).join(' | '));
  if (language === 'fa' && width > 1000) {
    const fields = Object.fromEntries(box.sections.map((section) => [section.legend, section.fields]));
    check('fields grouped: title/type/economic code/subject; phone/address; start/end; description',
      same(fields[s.identity], ['contractorTitle', 'contractorType', 'contractorEconomicCode', 'contractorSubject'])
      && same(fields[s.contact], ['contractorPhone', 'contractorAddress'])
      && same(fields[s.term].filter((id) => id.endsWith('Date')), ['contractorStartDate', 'contractorEndDate'])
      && same(fields[s.notes], ['contractorDescription']), JSON.stringify(fields));
    check('«فعال» is in the contractor section, beside the subject, as high as a field', box.tileBesideSubject
      && await dialog.locator('fieldset').first().locator('input[type=checkbox]').count() === 1);
    check('the title takes its own row', box.titleOwnRow);
    check('laptop 1366×650: the dialog is 1120 wide and the tab needs no scroll bar', box.dialogWidth >= 1100 && !box.scrolls, `${box.dialogWidth}`);
  }
  const [identity, term, contact, notes] = box.sections;
  if (width > 1000) {
    check(`${tag}: contractor + period in one column, contact + notes beside them`, identity.y === contact.y && identity.x !== contact.x
      && term.x === identity.x && term.y > identity.y && notes.x === contact.x && notes.y > contact.y, JSON.stringify(box.sections.map(({ x, y }) => [x, y])));
    check(`${tag}: no scroll bar in the tab`, !box.scrolls);
  } else {
    check(`${tag}: the sections stacked, one under the other`, box.sections.every((section, index) => index === 0 || section.y > box.sections[index - 1].y));
  }
  check(`${tag}: no sideways overflow`, box.fits);
  await shot(`contractor-details-${language}-${width}`);
  await close();
}
check('no page errors', pageErrors.length === 0, pageErrors.join(' | '));
const failed = results.filter((result) => !result.ok).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
