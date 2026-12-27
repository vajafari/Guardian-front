// Live check of the finance forms beyond the Persian light desktop view of fin-forms.mjs: the same sections in English (dark) and
// Arabic, in dark mode and on a narrow screen (the sections stack, nothing sticks out, the save button stays reachable), and for
// users who may only view or may not open the finance pages at all.
//   node tools/ui-check/fin-forms-languages.mjs [languages narrow permissions]
// Needs: dev server, backend, GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD (admin); the permissions part also GUARDIAN_UI_TEST_PASSWORD (it
// creates the groups «PW Fin View» / «PW Fin Edit» / «PW Fin None» and the users pw_fin_view / pw_fin_edit / pw_fin_none itself).
import { BASE_URL, openSession } from './session.mjs';
import { ADD_DIALOGS, api, check, dialogOf, locales, login, readFrame, readSections, sql, summary, text } from './fin-forms-helpers.mjs';

const parts = process.argv.slice(2);
const wanted = (name) => parts.length === 0 || parts.includes(name);
const TEST_PASSWORD = process.env.GUARDIAN_UI_TEST_PASSWORD;

const stringsOf = (node) => (typeof node === 'string' ? [node] : node && typeof node === 'object' ? Object.values(node).flatMap(stringsOf) : []);
/** Every text of a module of the locale, plus the shared party and common texts: what a form of that module may show. */
const knownTexts = (language, key) => new Set([locales[language][key], locales[language].party, locales[language].common].flatMap(stringsOf));
/** A raw i18n key shown in place of a text (`receipts.formSections.document`). */
const looksLikeKey = (value) => /^[A-Za-z][A-Za-z0-9_-]*(\.[A-Za-z0-9_-]+)+$/.test(value);

async function openAdd(page, language, { key, path, first }) {
  await page.goto(`${BASE_URL}${path}`, { waitUntil: 'commit' });
  const button = page.getByRole('button', { name: text(language, `${key}.addButton`), exact: true });
  await button.waitFor({ timeout: 20000 });
  await button.click();
  await dialogOf(page).locator(first).waitFor({ timeout: 15000 });
  await page.waitForTimeout(500);
}
async function closeDialog(page) {
  const dialog = page.locator('.dialog-content').last();
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'detached', timeout: 5000 }).catch(() => {});
}

/** Opens every finance add dialog in the session's language and checks its texts and its layout. */
async function inspectDialogs(page, shot, language, tag, { narrow }) {
  const page_ = await page.evaluate(() => ({ dir: document.documentElement.dir, lang: document.documentElement.lang, dark: document.documentElement.classList.contains('dark') }));
  check(`${tag}: the page is ${language === 'en' ? 'left-to-right' : 'right-to-left'} in ${language}`, page_.lang === language && page_.dir === (language === 'en' ? 'ltr' : 'rtl'), JSON.stringify(page_));
  for (const entry of ADD_DIALOGS) {
    const { key } = entry;
    try {
      await openAdd(page, language, entry);
    } catch (error) {
      check(`${tag} ${key}: the add dialog opens`, false, error.message.split('\n')[0]);
      await shot(`fin-forms-${tag.replace('/', '-')}-error-${key}`).catch(() => {});
      continue;
    }
    const frame = await readFrame(page);
    const found = await readSections(dialogOf(page));
    const known = knownTexts(language, key);
    const legends = found.sections.map((section) => section.legend);
    const labels = found.sections.flatMap((section) => [...section.labels, ...section.headers, ...section.tiles]);
    check(`${tag} ${key}: the heading is «${text(language, `${key}.addTitle`)}»`, frame.title === text(language, `${key}.addTitle`), frame.title);
    const untranslated = [...legends, ...labels].filter((value) => !known.has(value) || looksLikeKey(value));
    check(`${tag} ${key}: ${found.sections.length} section titles, fields, table headers and tiles are all translated`, found.sections.length > 0 && legends.every(Boolean) && untranslated.length === 0,
      untranslated.length ? untranslated.join(' | ') : legends.join(' | '));
    check(`${tag} ${key}: no field outside a section`, found.loose.length === 0, found.loose.join(' | '));
    check(`${tag} ${key}: the save button is inside the viewport, under the scroll region`, frame.submit.bottom <= frame.innerHeight && frame.submit.top >= 0 && frame.submit.top >= frame.scroller.bottom - 1,
      `button ${frame.submit.top}…${frame.submit.bottom} of ${frame.innerHeight}, region ends ${frame.scroller.bottom}`);
    check(`${tag} ${key}: no horizontal scroll`, !frame.overflowX && !frame.scrollerOverflowX);
    check(`${tag} ${key}: the dialog is inside the viewport`, frame.dialog.left >= 0 && frame.dialog.right <= frame.innerWidth && frame.dialog.top >= 0 && frame.dialog.bottom <= frame.innerHeight,
      `${frame.dialog.left}…${frame.dialog.right} × ${frame.dialog.top}…${frame.dialog.bottom} of ${frame.innerWidth}×${frame.innerHeight}`);
    if (narrow) {
      const lefts = [...new Set(found.sections.map((section) => section.box.left))];
      check(`${tag} ${key}: the sections stack in one column`, lefts.length === 1, lefts.join(', '));
      check(`${tag} ${key}: every section stays inside the dialog`, found.sections.every((section) => section.box.left >= frame.dialog.left && section.box.right <= frame.dialog.right + 1));
    }
    await shot(`fin-forms-${tag.replace('/', '-')}-${key}`);
    await closeDialog(page);
  }
}

/** The finance setup page (sections on the page itself, not in a dialog) in the session's language. */
async function inspectFinSetup(page, shot, language, tag) {
  await page.goto(`${BASE_URL}/fin-setup`, { waitUntil: 'commit' });
  await page.locator('#finSetupTitle').waitFor({ timeout: 20000 });
  const found = await readSections(page.locator('main form').first());
  const expected = [
    ['finSetup.sections.accountingEntity', ['finSetup.fields.title', 'finSetup.fields.buildings']],
    ['finSetup.sections.fiscalYear', ['finSetup.fields.fiscalYearTitle', 'finSetup.fields.fiscalYearStartDate', 'finSetup.fields.fiscalYearEndDate']],
    ['finSetup.sections.bankAccount', ['finSetup.fields.bankAccountTitle', 'finSetup.fields.bankName', 'finSetup.fields.accountNumber', 'finSetup.fields.sheba']],
    ['finSetup.sections.chargePlan', ['finSetup.fields.dueDay', 'finSetup.fields.graceDays', 'finSetup.fields.lateFeeMode', 'finSetup.fields.monthlyChargeAmount', 'finSetup.fields.monthlyReserveAmount']],
  ];
  check(`${tag} finSetup: the section titles`, JSON.stringify(found.sections.map((section) => section.legend)) === JSON.stringify(expected.map(([legend]) => text(language, legend))),
    found.sections.map((section) => section.legend).join(' | '));
  for (const [index, [legend, labels]] of expected.entries()) {
    check(`${tag} finSetup: «${text(language, legend)}» fields`, JSON.stringify(found.sections[index]?.labels) === JSON.stringify(labels.map((path) => text(language, path))), found.sections[index]?.labels.join(' | '));
  }
  check(`${tag} finSetup: no field outside a section, no horizontal scroll`, found.loose.length === 0
    && await page.evaluate(() => { const main = document.querySelector('main'); return main.scrollWidth - main.clientWidth <= 1; }));
  await shot(`fin-forms-${tag.replace('/', '-')}-finSetup`);
}

async function inSession(options, run) {
  const { page, shot, close } = await openSession(options);
  try {
    if (options.language) await page.addInitScript((lng) => localStorage.setItem('guardian.language', lng), options.language);
    if (options.viewport) await page.setViewportSize(options.viewport);
    await run(page, shot);
  } finally {
    await close();
  }
}

// ---------- English (dark) and Arabic (light) at 1366×650 ----------
if (wanted('languages')) {
  for (const [language, locale, colorScheme] of [['en', 'en-US', 'dark'], ['ar', 'ar-SA', 'light']]) {
    console.log(`\n=== ${language}/${colorScheme}`);
    await inSession({ locale, colorScheme, language, viewport: { width: 1366, height: 650 } }, async (page, shot) => {
      await page.goto(`${BASE_URL}/dashboard`, { waitUntil: 'commit' });
      await page.waitForTimeout(800);
      const dark = await page.evaluate(() => document.documentElement.classList.contains('dark'));
      check(`${language}/${colorScheme}: the theme is ${colorScheme}`, dark === (colorScheme === 'dark'), String(dark));
      await inspectDialogs(page, shot, language, `${language}/${colorScheme}`, { narrow: false });
      await inspectFinSetup(page, shot, language, `${language}/${colorScheme}`);
    });
  }
}

// ---------- a narrow screen: Persian light and dark at 390×740 ----------
if (wanted('narrow')) {
  for (const colorScheme of ['light', 'dark']) {
    console.log(`\n=== fa/${colorScheme} 390 px`);
    await inSession({ locale: 'fa-IR', colorScheme, language: 'fa', viewport: { width: 390, height: 740 } }, async (page, shot) => {
      await page.goto(`${BASE_URL}/dashboard`, { waitUntil: 'commit' });
      await page.waitForTimeout(800);
      await inspectDialogs(page, shot, 'fa', `fa-${colorScheme}-390`, { narrow: true });
      await inspectFinSetup(page, shot, 'fa', `fa-${colorScheme}-390`);
    });
  }
}

// ---------- users who may only view, may edit, or have no finance menu ----------
// the pages' menus plus the lists their dialogs read: the chart of accounts / funds (8001) and the parties (8003)
const FIN_CODES = [8000, 8001, 8002, 8003, 8006, 8007, 8008, 8009];
const FIN_USERS = {
  pw_fin_view: ['PW Fin View', FIN_CODES.map((code) => [code, 1])],
  pw_fin_edit: ['PW Fin Edit', FIN_CODES.map((code) => [code, 2])],
  pw_fin_none: ['PW Fin None', [[6, 1]]],
};

async function ensureFinUsers(token) {
  const groups = await api('/api/core/UserGroup/GetAll', token);
  const locations = await api('/api/core/Location/GetAll', token);
  const personId = sql(`SELECT TOP 1 LOWER(CONVERT(varchar(36), Id)) FROM core.Person WHERE IsActive = 1 AND FirstName <> 'PW' ORDER BY PersonNumberOnDevice`);
  for (const [username, [title, menus]] of Object.entries(FIN_USERS)) {
    const existing = groups.find((group) => group.title === title);
    let groupId = existing?.id ?? crypto.randomUUID();
    const saved = await api(existing ? '/api/core/UserGroup/Save' : '/api/core/UserGroup/Add', token, {
      id: groupId, title, accessType: 3, maxConcurrentSessions: 5, cidrPrefix: null, cidrPrefixLength: null,
      userGroupBuildings: [], userGroupPersons: [], userGroupContractors: [], userGroupAccesses: [],
      userGroupLocations: locations.map(({ id: locationId }) => ({ userGroupId: groupId, locationId })),
      userGroupMenus: menus.map(([menuCode, accessType]) => ({ userGroupId: groupId, menuCode, accessType })),
    });
    if (!existing) groupId = saved; // the server gives a new group its own id and answers it
    // a group that was only just added is not always known to the user service yet: try again a few times (1015 = the user exists)
    for (let attempt = 1; attempt <= 6; attempt += 1) {
      try {
        await api('/api/core/Account/Save/0', token, {
          id: '00000000-0000-0000-0000-000000000000', userGroupId: groupId, username, password: TEST_PASSWORD, isSystemAdmin: false, isActive: true, expireDate: null, personId,
        });
        break;
      } catch (error) {
        if (String(error.message).includes('"errorCodes":[1015]')) break;
        if (attempt === 6) console.log('note: user', username, 'not created:', String(error.message).slice(0, 200));
        else await new Promise((resolve) => setTimeout(resolve, 2000));
      }
    }
  }
  sql(`UPDATE core.Users SET PasswordChangeDate = GETDATE() WHERE UserName LIKE 'pw[_]fin[_]%'`);
}

if (wanted('permissions')) {
  if (!TEST_PASSWORD) {
    console.log('SKIP  permission users (GUARDIAN_UI_TEST_PASSWORD not set)');
  } else {
    await ensureFinUsers(await login());
    const waitForPage = async (page) => {
      await page.locator('main table, main h1').first().waitFor({ timeout: 20000 });
      await page.waitForTimeout(900);
    };
    const addButtonOf = (page, key) => page.getByRole('button', { name: text('fa', `${key}.addButton`), exact: true });

    console.log('\n=== pw_fin_view (view-only)');
    await inSession({ user: 'pw_fin_view', password: TEST_PASSWORD, locale: 'fa-IR', viewport: { width: 1366, height: 650 } }, async (page, shot) => {
      for (const { key, path } of ADD_DIALOGS) {
        await page.goto(`${BASE_URL}${path}`, { waitUntil: 'commit' });
        await waitForPage(page);
        const rows = await page.locator('main table tbody tr').count();
        check(`view-only ${key}: the page opens (no «no access» card)`, await page.getByText(text('fa', 'noAccess.title'), { exact: true }).count() === 0 && await page.locator('main table').count() > 0);
        check(`view-only ${key}: the add button is hidden`, await addButtonOf(page, key).count() === 0);
        const actionButtons = await page.locator('main table tbody tr td:last-child button').count();
        check(`view-only ${key}: no edit / delete / cancel button on the ${rows} rows`, actionButtons === 0, String(actionButtons));
      }
      await shot('fin-forms-permissions-view-receipts');
    });

    console.log('\n=== pw_fin_edit (edit)');
    await inSession({ user: 'pw_fin_edit', password: TEST_PASSWORD, locale: 'fa-IR', viewport: { width: 1366, height: 650 } }, async (page, shot) => {
      for (const entry of ADD_DIALOGS.filter(({ key }) => ['cashAccounts', 'cheques', 'receipts', 'chargeIssues', 'buildingDeposits', 'payrolls'].includes(key))) {
        await openAdd(page, 'fa', entry);
        const frame = await readFrame(page);
        const found = await readSections(dialogOf(page));
        check(`edit user ${entry.key}: the add dialog opens with its sections and the save button`, found.sections.length > 0 && frame.submit.bottom <= frame.innerHeight && frame.title === text('fa', `${entry.key}.addTitle`),
          `${found.sections.length} sections, button ends ${frame.submit.bottom}`);
        await closeDialog(page);
      }
      await shot('fin-forms-permissions-edit');
    });

    console.log('\n=== pw_fin_none (no finance menu)');
    await inSession({ user: 'pw_fin_none', password: TEST_PASSWORD, locale: 'fa-IR', viewport: { width: 1366, height: 650 } }, async (page, shot) => {
      for (const { key, path } of ADD_DIALOGS) {
        await page.goto(`${BASE_URL}${path}`, { waitUntil: 'commit' });
        await waitForPage(page);
        check(`no menu ${key}: the «no access» card shows and there is no add button`, await page.getByText(text('fa', 'noAccess.title'), { exact: true }).count() === 1 && await addButtonOf(page, key).count() === 0);
      }
      await shot('fin-forms-permissions-none');
    });
  }
}

summary();
