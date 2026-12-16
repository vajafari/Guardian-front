// Live check of the person page's «اطلاعات تماس» tab and the notes box: contact details sit in their own second tab, the
// personal tab keeps identity on one side and registration with the notes under it on the other; a contact field is saved
// from its tab and shown again after a reload; an invalid email saved from another tab opens the contact tab; the new-person
// page has the same tabs; en (dark), ar and a narrow window.
// Test data: the person with device number 3 keeps its contact fields (they are put back at the end).
// Needs GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD (admin). node tools/ui-check/person-contact-tab.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { BASE_URL, openSession } from './session.mjs';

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
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const PERSON = sql('SELECT LOWER(CAST(Id AS char(36))) FROM core.Person WHERE PersonNumberOnDevice = 3');
const original = sql(`SELECT CONCAT(ISNULL(FixedTel, '<null>'), '|', ISNULL(Email, '<null>')) FROM core.Person WHERE Id = '${PERSON}'`);
const restore = () => {
  const [fixedTel, email] = original.split('|');
  const value = (text) => (text === '<null>' ? 'NULL' : `N'${text.replace(/'/g, "''")}'`);
  sql(`UPDATE core.Person SET FixedTel = ${value(fixedTel)}, Email = ${value(email)} WHERE Id = '${PERSON}'`);
};

const TAB_ORDER = ['personal', 'contact', 'device', 'locations', 'cars', 'tags', 'contracts', 'elevatorFloors'];
const tabNames = async (page) => (await page.getByRole('tab').allTextContents()).map((text) => text.replace(/\s*•$/, '').trim());
const legendsOf = (page, tab) => page.locator(`#personForm-panel-${tab} fieldset > legend`).allInnerTexts();
async function openEdit(page) {
  await page.goto(`${BASE_URL}/persons/${PERSON}/edit`, { waitUntil: 'commit' });
  await page.getByRole('tablist').waitFor({ timeout: 20000 });
  await page.locator('#editPersonFirstName').waitFor();
  await page.waitForFunction(() => document.getElementById('editPersonFirstName')?.value !== '', null, { timeout: 20000 });
}
async function closeDeviceResults(page, t = fa) {
  const dialog = page.getByRole('dialog').filter({ hasText: t.deviceResults.title });
  try {
    await dialog.waitFor({ timeout: 4000 });
  } catch {
    return;
  }
  await dialog.getByRole('button', { name: t.deviceResults.close }).click();
}
/** Where the notes box stands against the registration box: right under it, in the same column. */
const notesPlacement = (page, t) => page.evaluate((titles) => {
  const box = (title) => [...document.querySelectorAll('#personForm-panel-personal fieldset')]
    .find((fieldset) => fieldset.querySelector(':scope > legend')?.textContent.trim() === title)?.getBoundingClientRect();
  const identity = box(titles.identity);
  const registration = box(titles.registration);
  const notes = box(titles.notes);
  return {
    under: notes.top >= registration.bottom - 1,
    sameColumn: Math.abs(notes.left - registration.left) < 2 && Math.abs(notes.width - registration.width) < 2,
    besideIdentity: Math.abs(registration.top - identity.top) < 2 && Math.abs(registration.left - identity.left) > 50,
  };
}, t.persons.formSections);

try {
  // ---------- admin, fa, light ----------
  {
    const { page, apiLog, shot, close } = await openSession();
    page.on('pageerror', (error) => pageErrors.push(error.message));
    await openEdit(page);
    check('tabs: «اطلاعات تماس» is the second tab', same(await tabNames(page), TAB_ORDER.map((tab) => fa.persons.tabs[tab])), (await tabNames(page)).join(' | '));
    check('personal tab: identity, registration, notes (no contact box)', same(await legendsOf(page, 'personal'),
      [fa.persons.formSections.identity, fa.persons.formSections.registration, fa.persons.formSections.notes]));
    const placement = await notesPlacement(page, fa);
    check('personal tab: notes right under registration, in its column, beside identity', placement.under && placement.sameColumn && placement.besideIdentity, JSON.stringify(placement));
    await shot('person-contact-personal-fa');

    await page.getByRole('tab', { name: fa.persons.tabs.contact, exact: true }).click();
    const contact = page.locator('#personForm-panel-contact');
    check('contact tab: the contact box with its five fields', same(await legendsOf(page, 'contact'), [fa.persons.formSections.contact])
      && await contact.locator('#editPersonCellPhone, #editPersonFixedTel, #editPersonEmail, #editPersonEmergencyContacts, #editPersonAddress').count() === 5);
    check('contact tab: the saved values are loaded', await contact.locator('#editPersonFixedTel').inputValue() === (original.split('|')[0] === '<null>' ? '' : original.split('|')[0]));
    check('contact tab: no sideways overflow', await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
    await shot('person-contact-tab-fa');

    // Save from the contact tab.
    await contact.locator('#editPersonFixedTel').fill('02199887766');
    const saveStart = apiLog.length;
    await page.getByRole('button', { name: fa.persons.save }).click();
    await page.waitForURL('**/persons', { timeout: 30000 });
    await closeDeviceResults(page);
    check('save: Person/Update 200', apiLog.slice(saveStart).some((row) => row.url.includes('Person/Update') && row.status === 200));
    check('save: DB has the new fixed phone', sql(`SELECT FixedTel FROM core.Person WHERE Id = '${PERSON}'`) === '02199887766');
    await openEdit(page);
    await page.getByRole('tab', { name: fa.persons.tabs.contact, exact: true }).click();
    check('reload: the contact tab shows the saved phone', await page.locator('#editPersonFixedTel').inputValue() === '02199887766');

    // An invalid email saved from another tab opens the contact tab and sends nothing.
    await page.locator('#editPersonEmail').fill('not-an-email');
    await page.getByRole('tab', { name: fa.persons.tabs.personal, exact: true }).click();
    const blockedStart = apiLog.length;
    await page.getByRole('button', { name: fa.persons.save }).click();
    await page.waitForTimeout(600);
    check('invalid email saved from the personal tab: the contact tab opens on it', await page.getByRole('tab', { selected: true }).innerText() === fa.persons.tabs.contact
      && await page.evaluate(() => document.activeElement?.id) === 'editPersonEmail');
    check('…and nothing is sent', !apiLog.slice(blockedStart).some((row) => row.url.includes('Person/Update')));

    // A required field left empty on the personal tab, saved from the contact tab, opens the personal tab.
    await page.locator('#editPersonEmail').fill('');
    await page.getByRole('tab', { name: fa.persons.tabs.personal, exact: true }).click();
    await page.locator('#editPersonFirstName').fill('');
    await page.getByRole('tab', { name: fa.persons.tabs.contact, exact: true }).click();
    await page.getByRole('button', { name: fa.persons.save }).click();
    await page.waitForTimeout(600);
    check('empty first name saved from the contact tab: the personal tab opens', await page.getByRole('tab', { selected: true }).innerText() === fa.persons.tabs.personal);

    // The new-person page has the same tabs.
    await page.goto(`${BASE_URL}/persons/new`, { waitUntil: 'commit' });
    await page.getByRole('tablist').waitFor({ timeout: 20000 });
    check('new person: same tabs, contact second', same(await tabNames(page), TAB_ORDER.map((tab) => fa.persons.tabs[tab])));
    await page.getByRole('tab', { name: fa.persons.tabs.contact, exact: true }).click();
    check('new person: contact fields usable before the first save', await page.locator('#editPersonCellPhone').isEditable());
    await close();
  }

  // ---------- en (dark), ar, narrow ----------
  for (const [language, locale, colorScheme] of [['en', 'en-US', 'dark'], ['ar', 'ar-SA', 'light']]) {
    const t = locales[language];
    const { page, shot, close } = await openSession({ locale, colorScheme });
    page.on('pageerror', (error) => pageErrors.push(error.message));
    await page.evaluate((lng) => localStorage.setItem('guardian.language', lng), language);
    await openEdit(page);
    check(`${language}: tab names translated, contact second`, same(await tabNames(page), TAB_ORDER.map((tab) => t.persons.tabs[tab])), (await tabNames(page)).join(' | '));
    const placement = await notesPlacement(page, t);
    check(`${language}: notes under registration`, placement.under && placement.sameColumn, JSON.stringify(placement));
    await shot(`person-contact-personal-${language}`);
    await page.getByRole('tab', { name: t.persons.tabs.contact, exact: true }).click();
    check(`${language}: contact box titled`, same(await legendsOf(page, 'contact'), [t.persons.formSections.contact]));
    await shot(`person-contact-tab-${language}`);
    await close();
  }
  {
    const { page, shot, close } = await openSession();
    await page.setViewportSize({ width: 390, height: 800 });
    await openEdit(page);
    const narrow = await page.evaluate((titles) => {
      const box = (title) => [...document.querySelectorAll('#personForm-panel-personal fieldset')]
        .find((fieldset) => fieldset.querySelector(':scope > legend')?.textContent.trim() === title).getBoundingClientRect();
      return { stacked: box(titles.identity).bottom <= box(titles.registration).top + 1 && box(titles.registration).bottom <= box(titles.notes).top + 1,
        fits: document.documentElement.scrollWidth <= window.innerWidth + 1 };
    }, fa.persons.formSections);
    check('390 px: identity, registration, notes stacked in that order, no sideways scroll', narrow.stacked && narrow.fits, JSON.stringify(narrow));
    await shot('person-contact-narrow');
    await close();
  }
} finally {
  restore();
}

check('restore: contact fields put back', sql(`SELECT CONCAT(ISNULL(FixedTel, '<null>'), '|', ISNULL(Email, '<null>')) FROM core.Person WHERE Id = '${PERSON}'`) === original);
check('no page errors', pageErrors.length === 0, pageErrors.slice(0, 3).join(' | '));
const failed = results.filter((result) => !result.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exitCode = failed.length ? 1 : 0;
