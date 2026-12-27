// Live check of the finance forms' sections: every form of the fin module has its fields in titled sections
// (document → party → domain parts), a pinned title and save button with the sections scrolling between them
// (the save button must stay reachable on a 1366×650 laptop screen), the same texts in fa / en / ar, and still saves.
// Stages (run all, or name some): finSetup cashAccounts serviceBillingTypes cheques cashTransfers fundTransfers
//   unidentifiedDeposits receipts partyPayments expenseInvoices serviceBillings chargePlans chargeIssues lateFeeRuns
//   chequeFates payrolls forgivenesses buildingDeposits periodOrder layouts
// Test data: building «PW Fin Building» (floor, units 9411 / 9412, space PW-F1) and, made by the FinSetup stage through the
// UI, the accounting entity «PW Fin Entity» with its fiscal year, bank account «PW Fin Bank», charge plan and billing types;
// the other stages add their own «PW …» documents. Nothing is deleted at the end (finance documents are posted, not deleted).
// Needs: dev server, backend, GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD (admin).
//   node tools/ui-check/fin-forms.mjs [stage ...]
import { BASE_URL, openSession } from './session.mjs';
import { chooseOption, optionTexts, selectedLabel, selectedValue, waitForOptions } from './searchable-select.mjs';
import { ADD_DIALOGS, api, check, dialogOf, ensureFinBuilding, idOf, login, readFrame, readSections, sql, summary, text } from './fin-forms-helpers.mjs';

const stages = process.argv.slice(2);
const wanted = (name) => stages.length === 0 || stages.includes(name);

const token = await login();
await ensureFinBuilding(token);
const { page, shot, close } = await openSession({ locale: 'fa-IR' });
await page.setViewportSize({ width: 1366, height: 650 });

// ---------- helpers ----------
/** The expected sections as texts of a language: [{ legend: path, labels: [paths], headers?: [paths], tiles?: [paths] }]. */
function expectedTexts(language, expected) {
  return expected.map((section) => ({
    legend: text(language, section.legend),
    labels: (section.labels ?? []).map((path) => text(language, path)),
    headers: (section.headers ?? []).map((path) => text(language, path)),
    tiles: (section.tiles ?? []).map((path) => text(language, path)),
  }));
}

/** Sections of the container in order, each with its legend and its fields; no field outside a section. */
function expectSections(name, found, expected, language = 'fa') {
  const want = expectedTexts(language, expected);
  const legends = found.sections.map((section) => section.legend);
  check(`${name}: sections in order`, JSON.stringify(legends) === JSON.stringify(want.map((section) => section.legend)),
    `${legends.join(' | ')}${JSON.stringify(legends) === JSON.stringify(want.map((s) => s.legend)) ? '' : `  ≠  ${want.map((s) => s.legend).join(' | ')}`}`);
  for (const [index, section] of want.entries()) {
    const got = found.sections[index];
    if (!got) continue;
    check(`${name}: «${section.legend}» fields`, JSON.stringify(got.labels) === JSON.stringify(section.labels),
      JSON.stringify(got.labels) === JSON.stringify(section.labels) ? section.labels.join(' | ') : `${got.labels.join(' | ')}  ≠  ${section.labels.join(' | ')}`);
    if (section.headers.length) {
      check(`${name}: «${section.legend}» table headers`, section.headers.every((header) => got.headers.includes(header)), got.headers.join(' | '));
    }
    if (section.tiles.length) {
      check(`${name}: «${section.legend}» check tiles`, JSON.stringify(got.tiles) === JSON.stringify(section.tiles), got.tiles.join(' | '));
    }
  }
  check(`${name}: no field outside a section`, found.loose.length === 0, found.loose.join(' | '));
}

/** The pinned frame at 1366×650: title at the top, the save button inside the viewport, the sections scroll between them. */
async function expectFrame(name, { scrolls } = {}) {
  const frame = await readFrame(page);
  check(`${name}: dialog inside the viewport`, frame.dialog.top >= 0 && frame.dialog.bottom <= frame.innerHeight, `${frame.dialog.top}…${frame.dialog.bottom} of ${frame.innerHeight}`);
  check(`${name}: title visible at the top`, frame.titleBox.top >= frame.dialog.top && frame.titleBox.bottom <= frame.dialog.top + 80, `${frame.titleBox.top}…${frame.titleBox.bottom}`);
  check(`${name}: save button inside the viewport`, frame.submit.bottom <= frame.innerHeight && frame.submit.top >= 0, `button ${frame.submit.top}…${frame.submit.bottom} of ${frame.innerHeight}`);
  check(`${name}: save button below the scroll region`, frame.submit.top >= frame.scroller.bottom - 1, `region ends ${frame.scroller.bottom}, button starts ${frame.submit.top}`);
  check(`${name}: no horizontal scroll`, !frame.overflowX && !frame.scrollerOverflowX);
  if (scrolls !== undefined) {
    const isScrolling = frame.scrollHeight > frame.clientHeight + 1;
    check(`${name}: sections ${scrolls ? 'scroll' : 'fit without a scroll bar'}`, isScrolling === scrolls, `content ${frame.scrollHeight} in ${frame.clientHeight}`);
  }
  if (frame.scrollHeight > frame.clientHeight + 1) {
    await dialogOf(page).locator('.form-container').evaluate((element) => { element.scrollTop = element.scrollHeight; });
    const after = await readFrame(page);
    const sections = (await readSections(dialogOf(page))).sections;
    const last = sections.at(-1);
    check(`${name}: scrolled to the end, the last section is in view and the save button stays`,
      last.box.bottom <= after.scroller.bottom + 2 && after.submit.bottom <= after.innerHeight, `last section ends ${last.box.bottom}, region ends ${after.scroller.bottom}`);
    await dialogOf(page).locator('.form-container').evaluate((element) => { element.scrollTop = 0; });
  }
  return frame;
}

const finGoto = async (path, ready) => {
  await page.goto(`${BASE_URL}${path}`, { waitUntil: 'commit' });
  await page.locator(ready).first().waitFor({ timeout: 20000 });
};

/** Opens the add dialog of a fin list page. */
async function openAdd(path, buttonText, firstField) {
  await page.goto(`${BASE_URL}${path}`, { waitUntil: 'commit' });
  const button = page.getByRole('button', { name: buttonText, exact: true });
  await button.waitFor({ timeout: 20000 });
  await button.click();
  await dialogOf(page).locator(firstField).waitFor({ timeout: 15000 });
  await page.waitForTimeout(400);
}
async function closeDialog() {
  const dialog = page.locator('.dialog-content').last();
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'detached', timeout: 1500 }).catch(() => {});
  if (await dialog.count() === 0) return;
  // Escape goes through the dialog's own key handler, so it does nothing once the focus has left the dialog (a clicked «تغییر»
  // button is gone from the page and the focus falls to <body>): the close button still works
  console.log('  (Escape did not close the dialog: its close button was used)');
  await dialog.locator('button.close-button').first().click({ timeout: 5000 }).catch(() => {});
  await dialog.waitFor({ state: 'detached', timeout: 5000 }).catch(() => {});
}

/** The grid row (table row) that holds a text. */
const rowOf = (rowText) => page.locator('table tbody tr', { hasText: rowText }).first();
/** Clicks the first action (the pencil) of a grid row and waits for the dialog. */
async function editRow(rowText, firstField) {
  const row = rowOf(rowText);
  await row.waitFor({ timeout: 20000 });
  await row.locator('td').last().locator('button').first().click();
  await dialogOf(page).locator(firstField).waitFor({ timeout: 15000 });
  await page.waitForTimeout(400);
}
const sqlCount = (query) => Number(sql(query));
/** Waits for the save request of a dialog, clicks the save button, and returns the response. */
async function saveDialog(urlPart) {
  const saved = page.waitForResponse((response) => response.url().includes(urlPart) && response.request().method() !== 'GET', { timeout: 15000 });
  await dialogOf(page).locator('button[type=submit]').click();
  return saved;
}

/** The section (fieldset) of a dialog by its legend text. */
const sectionOf = (dialog, legendText) => dialog.locator('fieldset').filter({ has: page.locator('legend', { hasText: legendText }) });

/**
 * A service bill made through the API (a fixture): the receipts stage settles every open receivable of the party, so the stages
 * that need an open receivable (forgivenesses) get a fresh one. The bill copies party, type, fund and unit of «PW service billing 1».
 */
async function ensureServiceBilling(marker, amount) {
  if (sqlCount(`SELECT COUNT(*) FROM fin.ServiceBilling WHERE Description = N'${marker}'`) > 0) return;
  const first = (column) => idOf(`SELECT CAST(${column} AS char(36)) FROM fin.ServiceBilling WHERE Description = N'PW service billing 1'`);
  await api('/api/fin/ServiceBilling/Add', token, {
    accountingEntityId: first('AccountingEntityId'), documentDate: new Date().toISOString().slice(0, 10), serviceBillingTypeId: first('ServiceBillingTypeId'),
    partyId: first('PartyId'), amount, buildingUnitId: first('BuildingUnitId'), buildingSpaceId: null, title: marker, dueDate: null,
    fundId: first('FundId'), costCategoryId: null, description: marker,
  });
  console.log(`  (fixture: the bill «${marker}» of ${amount} was made through the API)`);
}

/** Digits of any script as Latin digits (a date field shows Persian digits in fa). */
const latin = (value) => value.replace(/[۰-۹]/g, (digit) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit))).replace(/[٠-٩]/g, (digit) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)));
/** An amount box shows its digits grouped by thousands ("60,000"): the plain number it holds. */
const plainMoney = (value) => latin(value).replace(/[,٬]/g, '');
const groupedMoney = (amount) => Number(amount).toLocaleString('en-US');

/** Clicks the save button and checks that no write request goes out (a required field stopped it) and the dialog stays open. */
async function expectNoSave(name, urlPart) {
  let requested = false;
  const spy = (request) => { if (request.url().includes(urlPart) && request.method() !== 'GET') requested = true; };
  page.on('request', spy);
  await dialogOf(page).locator('button[type=submit]').click();
  await page.waitForTimeout(500);
  page.off('request', spy);
  check(`${name}: an empty form is not sent`, !requested && await dialogOf(page).isVisible());
}

/**
 * The edit dialog of a page that reads the whole record by id (cash account, billing type, cheque): while the record loads every
 * section is disabled; a failed read names the error in the pinned alert and the save stays off; a good read fills the fields.
 */
async function expectEditLoading(name, { listPath, rowText, firstField, getByIdPart, updatePart, errorPath, filled }) {
  const openEdit = async () => {
    await page.goto(`${BASE_URL}${listPath}`, { waitUntil: 'commit' });
    await rowOf(rowText).waitFor({ timeout: 20000 });
    await rowOf(rowText).locator('td').last().locator('button').first().click();
    await dialogOf(page).locator(firstField).waitFor({ timeout: 15000 });
  };
  const pattern = `**${getByIdPart}**`;

  // a slow read: the sections stay disabled until it has answered, then the record fills them
  await page.route(pattern, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    await route.continue();
  });
  await openEdit();
  const during = await dialogOf(page).evaluate((dialog) => ({ sections: dialog.querySelectorAll('fieldset').length, disabled: dialog.querySelectorAll('fieldset:disabled').length }));
  check(`${name}: while the record loads every section is disabled`, during.sections > 0 && during.disabled === during.sections, `${during.disabled} of ${during.sections}`);
  await page.waitForFunction(() => {
    const dialogs = document.querySelectorAll('.dialog-content');
    const dialog = dialogs[dialogs.length - 1];
    return Boolean(dialog) && dialog.querySelectorAll('fieldset:disabled').length === 0;
  }, null, { timeout: 10000 });
  check(`${name}: after the read the sections are enabled`, await dialogOf(page).locator('fieldset:disabled').count() === 0);
  await filled();
  await page.unroute(pattern);
  await closeDialog();

  // a failed read: the pinned alert names the error and the save sends nothing
  await page.route(pattern, (route) => route.fulfill({ status: 500, contentType: 'application/json', body: '{}' }));
  await openEdit();
  const message = dialogOf(page).getByText(text('fa', errorPath), { exact: true });
  await message.waitFor({ timeout: 8000 });
  check(`${name}: a failed read shows «${text('fa', errorPath)}»`, true);
  const alertBox = await message.boundingBox();
  const frame = await readFrame(page);
  check(`${name}: the alert is pinned above the sections`, alertBox !== null && alertBox.y + alertBox.height <= frame.scroller.top + 2, `alert ends ${alertBox && Math.round(alertBox.y + alertBox.height)}, sections start ${frame.scroller.top}`);
  let requested = false;
  const spy = (request) => { if (request.url().includes(updatePart) && request.method() !== 'GET') requested = true; };
  page.on('request', spy);
  await dialogOf(page).locator('button[type=submit]').click();
  await page.waitForTimeout(600);
  page.off('request', spy);
  check(`${name}: after a failed read the save sends nothing`, !requested && await dialogOf(page).isVisible());
  await page.unroute(pattern);
  await closeDialog();
}

/**
 * The add dialog of a finance document: its heading, sections and frame in fa, an empty form is not sent and — unless the marked
 * document exists already — a real save, confirmed in the DB. `fill` fills the dialog; `exists` / `saved` are SQL counts.
 */
async function documentStage(key, { path, first, sections, addUrl, exists, fill, saved, scrolls = false, before, width }) {
  await openAdd(path, text('fa', `${key}.addButton`), first);
  const dialog = dialogOf(page);
  check(`${key} add: heading`, (await readFrame(page)).title === text('fa', `${key}.addTitle`));
  expectSections(`${key} add`, await readSections(dialog), sections);
  const frame = await expectFrame(`${key} add`, { scrolls: scrolls === 'any' ? undefined : scrolls });
  if (width !== undefined) check(`${key} add: dialog width`, frame.dialog.width === width, `${frame.dialog.width}`);
  await shot(`fin-forms-${key}-add`);
  await expectNoSave(`${key} add`, addUrl);
  if (before) await before(dialog);
  if (!exists) {
    await closeDialog();
    return;
  }
  if (sqlCount(exists) > 0) {
    await closeDialog();
    console.log(`  (${key}: the marked document exists already, the save is not repeated)`);
    return;
  }
  await fill(dialog);
  const response = await saveDialog(addUrl);
  let detail = String(response.status());
  if (!response.ok()) detail += ` — ${await dialog.locator('.alert').first().innerText().catch(() => '(no alert)')}`;
  check(`${key} add: saved`, response.ok(), detail);
  if (!response.ok()) {
    await closeDialog();
    return;
  }
  await dialog.waitFor({ state: 'detached', timeout: 10000 });
  check(`${key} add: the document is in the DB`, sqlCount(saved) === 1);
}

async function stage(name, run) {
  if (!wanted(name)) return;
  console.log(`\n=== ${name}`);
  try {
    await run();
  } catch (error) {
    check(`${name}: finished without an exception`, false, error.message.split('\n')[0]);
    await shot(`fin-forms-error-${name}`).catch(() => {});
    await page.keyboard.press('Escape').catch(() => {});
  }
}

const ENTITY_TITLE = 'PW Fin Entity';
const entityId = () => idOf(`SELECT CAST(Id AS char(36)) FROM fin.AccountingEntity WHERE Title = N'${ENTITY_TITLE}'`);

// ---------- finSetup: the quick-setup page (sections on the page, not in a dialog) ----------
await stage('finSetup', async () => {
  await finGoto('/fin-setup', '#finSetupTitle');
  const card = page.locator('main form').first();
  const expected = [
    { legend: 'finSetup.sections.accountingEntity', labels: ['finSetup.fields.title', 'finSetup.fields.buildings'] },
    { legend: 'finSetup.sections.fiscalYear', labels: ['finSetup.fields.fiscalYearTitle', 'finSetup.fields.fiscalYearStartDate', 'finSetup.fields.fiscalYearEndDate'] },
    { legend: 'finSetup.sections.bankAccount', labels: ['finSetup.fields.bankAccountTitle', 'finSetup.fields.bankName', 'finSetup.fields.accountNumber', 'finSetup.fields.sheba'] },
    { legend: 'finSetup.sections.chargePlan', labels: ['finSetup.fields.dueDay', 'finSetup.fields.graceDays', 'finSetup.fields.lateFeeMode', 'finSetup.fields.monthlyChargeAmount', 'finSetup.fields.monthlyReserveAmount'] },
  ];
  expectSections('finSetup (fa)', await readSections(card), expected);
  await shot('fin-forms-finsetup-fa');

  // two columns inside a section on a wide page, one column on a narrow screen
  const first = (await readSections(card)).sections[0];
  const layout = await card.locator('fieldset').first().evaluate((fieldset) => {
    const items = [...fieldset.querySelectorAll('.form-item')].map((item) => item.getBoundingClientRect());
    return { sameRow: items.length >= 2 && Math.abs(items[0].top - items[1].top) < 4 };
  });
  check('finSetup: the two fields of the first section sit side by side', layout.sameRow, JSON.stringify(first.box));

  // late-fee rate appears only when a late-fee mode other than «none» is chosen (a new field joins its section)
  check('finSetup: no late-fee rate while the mode is «none»', await page.locator('#finSetupLateFeeRate').count() === 0);
  await chooseOption(page, '#finSetupLateFeeMode', { index: 1 });
  await page.locator('#finSetupLateFeeRate').waitFor();
  check('finSetup: the late-fee mode is chosen', await selectedValue(page, '#finSetupLateFeeMode') === '1');
  const withRate = (await readSections(card)).sections[3];
  check('finSetup: the late-fee rate joins the «charge plan» section',
    withRate.labels.includes(text('fa', 'finSetup.fields.lateFeeRate')), withRate.labels.join(' | '));

  if (entityId()) {
    console.log(`  (the entity «${ENTITY_TITLE}» exists already: the save is exercised as the «building already has an entity» refusal)`);
  }

  // fill in and save
  await page.fill('#finSetupTitle', ENTITY_TITLE);
  await page.locator('#finSetupBuildings').click();
  await page.getByRole('listbox').last().locator('label', { hasText: 'PW Fin Building' }).click();
  await page.keyboard.press('Escape');
  await page.fill('#finSetupFiscalYearTitle', 'PW FY 1405');
  await page.fill('#finSetupFiscalYearStartDate', '1405/01/01');
  await page.fill('#finSetupFiscalYearEndDate', '1405/12/29');
  await page.fill('#finSetupBankAccountTitle', 'PW Fin Bank');
  await page.fill('#finSetupBankName', 'PW Bank');
  await page.fill('#finSetupAccountNumber', '123456');
  await page.fill('#finSetupSheba', 'IR000000000000000000000000');
  await page.fill('#finSetupDueDay', '10');
  await page.fill('#finSetupGraceDays', '5');
  await page.fill('#finSetupLateFeeRate', '2');
  await page.fill('#finSetupMonthlyChargeAmount', '1000000');
  await page.fill('#finSetupMonthlyReserveAmount', '100000');
  await shot('fin-forms-finsetup-filled');
  const hadEntity = Boolean(entityId());
  const saved = page.waitForResponse((response) => response.url().includes('/FinSetup/QuickSetup'));
  await card.locator('button[type=submit]').click();
  const response = await saved;
  if (hadEntity) {
    check('finSetup: saving again for a building that has an entity is refused with the message', response.status() >= 400
      && await page.getByText(text('fa', 'finSetup.errors.building-already-has-accounting-entity')).first().isVisible());
  } else {
    check('finSetup: QuickSetup saved', response.ok(), String(response.status()));
    await page.getByText(text('fa', 'finSetup.success.title')).first().waitFor({ timeout: 10000 });
    check('finSetup: the success card is shown', true);
  }
  check('finSetup: the accounting entity is in the DB', Boolean(entityId()));
  check('finSetup: it has a fiscal year, a bank cash account and a charge plan',
    sql(`SELECT (SELECT COUNT(*) FROM fin.FiscalYear WHERE AccountingEntityId = '${entityId()}') + (SELECT COUNT(*) FROM fin.CashAccount WHERE AccountingEntityId = '${entityId()}') + (SELECT COUNT(*) FROM fin.ChargePlan WHERE AccountingEntityId = '${entityId()}')`) >= 3);
});

// ---------- cashAccounts: page dialog (add: bank / cash box; edit) ----------
await stage('cashAccounts', async () => {
  const identity = {
    legend: 'cashAccounts.formSections.identity',
    labels: ['cashAccounts.fields.accountingEntity', 'cashAccounts.fields.cashAccountType', 'cashAccounts.fields.title', 'cashAccounts.fields.description'],
    tiles: ['cashAccounts.fields.isActive'],
  };
  const bank = { legend: 'cashAccounts.formSections.bank', labels: ['cashAccounts.fields.bankName', 'cashAccounts.fields.branchName', 'cashAccounts.fields.accountNumber', 'cashAccounts.fields.cardNumber', 'cashAccounts.fields.sheba'] };
  const custodian = { legend: 'cashAccounts.formSections.custodian', labels: ['party.fieldLabel'] };
  await openAdd('/fin/cash-accounts', text('fa', 'cashAccounts.addButton'), '#cashAccountAccountingEntity');
  const dialog = dialogOf(page);
  check('cashAccounts add: heading', (await readFrame(page)).title === text('fa', 'cashAccounts.addTitle'));
  expectSections('cashAccounts add (bank)', await readSections(dialog), [identity, bank]);
  await expectFrame('cashAccounts add', { scrolls: false });
  await shot('fin-forms-cashaccount-add-bank');
  // the active tile is ticked by default
  check('cashAccounts add: «active» is ticked by default', await dialog.locator('label.cursor-pointer input[type=checkbox]').isChecked());
  // required fields stop the save (no request)
  let requested = false;
  const spy = (request) => { if (request.url().includes('/CashAccount/Add')) requested = true; };
  page.on('request', spy);
  await dialog.locator('button[type=submit]').click();
  await page.waitForTimeout(500);
  page.off('request', spy);
  check('cashAccounts add: an empty form is not sent', !requested && await dialog.isVisible());

  // a cash box: the custodian section takes the place of the bank section
  await chooseOption(dialog, '#cashAccountType', { value: '2' });
  await dialog.locator('#partyPickerExisting').waitFor();
  expectSections('cashAccounts add (cash box)', await readSections(dialog), [identity, custodian]);
  await shot('fin-forms-cashaccount-add-box');
  if (sqlCount(`SELECT COUNT(*) FROM fin.CashAccount WHERE Title = N'PW Fin Cash'`) === 0) {
    await chooseOption(dialog, '#cashAccountAccountingEntity', { label: ENTITY_TITLE });
    await dialog.locator('#cashAccountTitle').fill('PW Fin Cash');
    await chooseOption(dialog, '#partyPickerExisting', { index: 0 });
    const response = await saveDialog('/CashAccount/Add');
    check('cashAccounts add: the cash box is saved', response.ok(), String(response.status()));
    await dialog.waitFor({ state: 'detached' });
    check('cashAccounts add: it is in the DB with its custodian',
      sqlCount(`SELECT COUNT(*) FROM fin.CashAccount WHERE Title = N'PW Fin Cash' AND CashAccountType = 2 AND CustodianPartyId IS NOT NULL`) === 1);
  } else {
    await closeDialog();
    console.log('  («PW Fin Cash» exists already: the add is not repeated)');
  }

  // edit the bank account made by FinSetup: everything saved before is shown and kept
  await page.goto(`${BASE_URL}/fin/cash-accounts`, { waitUntil: 'commit' });
  await editRow('PW Fin Bank', '#cashAccountTitle');
  const editFrame = await readFrame(page);
  check('cashAccounts edit: the heading names the account', editFrame.title.includes(text('fa', 'cashAccounts.editTitle')) && editFrame.title.includes('PW Fin Bank'), editFrame.title);
  expectSections('cashAccounts edit (bank)', await readSections(dialogOf(page)), [identity, bank]);
  check('cashAccounts edit: the title is filled in', await page.locator('#cashAccountTitle').inputValue() === 'PW Fin Bank');
  check('cashAccounts edit: the bank name is filled in', await page.locator('#cashAccountBankName').inputValue() === 'PW Bank', `«${await page.locator('#cashAccountBankName').inputValue()}»`);
  check('cashAccounts edit: the account number is filled in', await page.locator('#cashAccountNumber').inputValue() === '123456');
  check('cashAccounts edit: the Sheba is filled in', (await page.locator('#cashAccountSheba').inputValue()).startsWith('IR'));
  check('cashAccounts edit: the entity cannot be changed', await page.locator('#cashAccountAccountingEntity').isDisabled());
  await page.locator('#cashAccountDescription').fill('PW edited');
  const edited = await saveDialog('/CashAccount/Update');
  check('cashAccounts edit: saved', edited.ok(), String(edited.status()));
  await dialogOf(page).waitFor({ state: 'detached' });
  check('cashAccounts edit: the description is saved', sqlCount(`SELECT COUNT(*) FROM fin.CashAccount WHERE Title = N'PW Fin Bank' AND Description = N'PW edited'`) === 1);
  check('cashAccounts edit: the bank details are still there',
    sqlCount(`SELECT COUNT(*) FROM fin.CashAccount WHERE Title = N'PW Fin Bank' AND BankName = N'PW Bank' AND AccountNumber = N'123456' AND Sheba LIKE N'IR%'`) === 1);

  // edit the cash box: the custodian is shown with a button to change it
  await page.goto(`${BASE_URL}/fin/cash-accounts`, { waitUntil: 'commit' });
  await editRow('PW Fin Cash', '#cashAccountTitle');
  expectSections('cashAccounts edit (cash box)', await readSections(dialogOf(page)), [identity, { legend: 'cashAccounts.formSections.custodian', labels: ['cashAccounts.fields.custodian'] }]);
  check('cashAccounts edit: a button changes the custodian', await dialogOf(page).getByRole('button', { name: text('fa', 'cashAccounts.changeCustodian'), exact: true }).isVisible());
  await dialogOf(page).getByRole('button', { name: text('fa', 'cashAccounts.changeCustodian'), exact: true }).click();
  await dialogOf(page).locator('#partyPickerExisting').waitFor();
  check('cashAccounts edit: the button opens the party picker in the same section', (await readSections(dialogOf(page))).sections[1].labels.includes(text('fa', 'party.fieldLabel')));
  await closeDialog();

  // the edit dialog reads the whole record by id: disabled while loading, an error on a failed read
  await expectEditLoading('cashAccounts edit', {
    listPath: '/fin/cash-accounts', rowText: 'PW Fin Bank', firstField: '#cashAccountTitle',
    getByIdPart: '/CashAccount/GetById/', updatePart: '/CashAccount/Update', errorPath: 'cashAccounts.errors.load-failed',
    filled: async () => {
      check('cashAccounts edit (slow read): the bank name arrives with the record', await page.locator('#cashAccountBankName').inputValue() === 'PW Bank');
      check('cashAccounts edit (slow read): the description arrives with the record', await page.locator('#cashAccountDescription').inputValue() === 'PW edited');
    },
  });
});

// ---------- serviceBillingTypes: page dialog (add, edit by id) ----------
await stage('serviceBillingTypes', async () => {
  const identity = {
    legend: 'serviceBillingTypes.formSections.identity',
    labels: ['serviceBillingTypes.fields.accountingEntity', 'serviceBillingTypes.fields.title', 'serviceBillingTypes.fields.defaultAmount', 'serviceBillingTypes.fields.description'],
    tiles: ['serviceBillingTypes.fields.isActive'],
  };
  const accounting = { legend: 'serviceBillingTypes.formSections.accounting', labels: ['serviceBillingTypes.fields.fund', 'serviceBillingTypes.fields.costCategory'] };
  await openAdd('/fin/service-billing-types', text('fa', 'serviceBillingTypes.addButton'), '#serviceBillingTypeAccountingEntity');
  const dialog = dialogOf(page);
  check('serviceBillingTypes add: heading', (await readFrame(page)).title === text('fa', 'serviceBillingTypes.addTitle'));
  expectSections('serviceBillingTypes add', await readSections(dialog), [identity, accounting]);
  await expectFrame('serviceBillingTypes add', { scrolls: false });
  await shot('fin-forms-billingtype-add');
  check('serviceBillingTypes add: «active» is ticked by default', await dialog.locator('label.cursor-pointer input[type=checkbox]').isChecked());
  await expectNoSave('serviceBillingTypes add', '/ServiceBillingType/Add');

  if (sqlCount(`SELECT COUNT(*) FROM fin.ServiceBillingType WHERE Title = N'PW Billing Type A'`) === 0) {
    await chooseOption(dialog, '#serviceBillingTypeAccountingEntity', { label: ENTITY_TITLE });
    await dialog.locator('#serviceBillingTypeTitle').fill('PW Billing Type A');
    await dialog.locator('#serviceBillingTypeDefaultAmount').fill('50000');
    await dialog.locator('#serviceBillingTypeDescription').fill('PW type description');
    await waitForOptions(dialog, '#serviceBillingTypeFund');
    await chooseOption(dialog, '#serviceBillingTypeFund', { index: 0 });
    const response = await saveDialog('/ServiceBillingType/Add');
    check('serviceBillingTypes add: saved', response.ok(), String(response.status()));
    await dialog.waitFor({ state: 'detached' });
    check('serviceBillingTypes add: it is in the DB with its amount, description and fund',
      sqlCount(`SELECT COUNT(*) FROM fin.ServiceBillingType WHERE Title = N'PW Billing Type A' AND DefaultAmount = 50000 AND Description = N'PW type description' AND FundId IS NOT NULL AND IsActive = 1`) === 1);
  } else {
    await closeDialog();
    console.log('  («PW Billing Type A» exists already: the add is not repeated)');
  }

  // edit: everything saved is read back by id and kept (the amount alternates, so a re-run still changes it)
  const savedAmount = Number(sql(`SELECT DefaultAmount FROM fin.ServiceBillingType WHERE Title = N'PW Billing Type A'`));
  const nextAmount = savedAmount === 60000 ? 55000 : 60000;
  await page.goto(`${BASE_URL}/fin/service-billing-types`, { waitUntil: 'commit' });
  await editRow('PW Billing Type A', '#serviceBillingTypeTitle');
  await page.waitForFunction(() => document.querySelector('.dialog-content:last-of-type fieldset:disabled') === null, null, { timeout: 8000 });
  const editFrame = await readFrame(page);
  check('serviceBillingTypes edit: the heading names the type', editFrame.title.includes(text('fa', 'serviceBillingTypes.editTitle')) && editFrame.title.includes('PW Billing Type A'), editFrame.title);
  expectSections('serviceBillingTypes edit', await readSections(dialogOf(page)), [identity, accounting]);
  check('serviceBillingTypes edit: the entity cannot be changed', await page.locator('#serviceBillingTypeAccountingEntity').isDisabled());
  check('serviceBillingTypes edit: the saved amount is filled in', Number(plainMoney(await page.locator('#serviceBillingTypeDefaultAmount').inputValue())) === savedAmount, `${await page.locator('#serviceBillingTypeDefaultAmount').inputValue()} / ${savedAmount}`);
  check('serviceBillingTypes edit: the amount is grouped by thousands', await page.locator('#serviceBillingTypeDefaultAmount').inputValue() === groupedMoney(savedAmount), await page.locator('#serviceBillingTypeDefaultAmount').inputValue());
  check('serviceBillingTypes edit: the description is filled in (read by id)', await page.locator('#serviceBillingTypeDescription').inputValue() === 'PW type description');
  check('serviceBillingTypes edit: the fund is chosen', Boolean(await selectedValue(page, '#serviceBillingTypeFund')));
  await page.locator('#serviceBillingTypeDefaultAmount').fill(String(nextAmount));
  const edited = await saveDialog('/ServiceBillingType/Update');
  check('serviceBillingTypes edit: saved', edited.ok(), String(edited.status()));
  await dialogOf(page).waitFor({ state: 'detached' });
  check('serviceBillingTypes edit: the new amount is saved and the description is still there',
    sqlCount(`SELECT COUNT(*) FROM fin.ServiceBillingType WHERE Title = N'PW Billing Type A' AND DefaultAmount = ${nextAmount} AND Description = N'PW type description'`) === 1);

  await expectEditLoading('serviceBillingTypes edit', {
    listPath: '/fin/service-billing-types', rowText: 'PW Billing Type A', firstField: '#serviceBillingTypeTitle',
    getByIdPart: '/ServiceBillingType/GetById/', updatePart: '/ServiceBillingType/Update', errorPath: 'serviceBillingTypes.errors.load-failed',
    filled: async () => {
      check('serviceBillingTypes edit (slow read): the description arrives with the record', await page.locator('#serviceBillingTypeDescription').inputValue() === 'PW type description');
    },
  });
});

// ---------- cheques: page dialog (add received / issued, edit by id) ----------
await stage('cheques', async () => {
  const identityFields = (direction) => [
    'cheques.fields.accountingEntity', 'cheques.fields.chequeDirection', 'cheques.fields.chequeNumber', 'cheques.fields.sayadId', 'cheques.fields.bankName',
    ...(direction === 2 ? ['cheques.fields.cashAccount'] : []), 'cheques.fields.description',
  ];
  const sections = (direction) => [
    { legend: 'cheques.formSections.identity', labels: identityFields(direction) },
    { legend: direction === 1 ? 'cheques.formSections.partyReceived' : 'cheques.formSections.partyIssued', labels: ['party.fieldLabel'] },
    { legend: 'cheques.formSections.amount', labels: ['cheques.fields.issueDate', 'cheques.fields.dueDate', 'cheques.fields.amount'] },
  ];
  await openAdd('/fin/cheques', text('fa', 'cheques.addButton'), '#chequeAccountingEntity');
  const dialog = dialogOf(page);
  check('cheques add: heading', (await readFrame(page)).title === text('fa', 'cheques.addTitle'));
  expectSections('cheques add (received)', await readSections(dialog), sections(1));
  await expectFrame('cheques add (received)', { scrolls: false });
  await shot('fin-forms-cheque-add-received');
  await expectNoSave('cheques add', '/Cheque/Add');
  // an issued cheque: «paid to», and the bank account it is drawn on
  await chooseOption(dialog, '#chequeDirection', { value: '2' });
  await dialog.locator('#chequeCashAccount').waitFor();
  expectSections('cheques add (issued)', await readSections(dialog), sections(2));
  await expectFrame('cheques add (issued)', { scrolls: false });
  await shot('fin-forms-cheque-add-issued');
  await chooseOption(dialog, '#chequeDirection', { value: '1' });
  await page.waitForTimeout(200);

  if (sqlCount(`SELECT COUNT(*) FROM fin.Cheque WHERE ChequeNumber = N'PWCHQ-1'`) === 0) {
    await chooseOption(dialog, '#chequeAccountingEntity', { label: ENTITY_TITLE });
    await dialog.locator('#chequeNumber').fill('PWCHQ-1');
    await dialog.locator('#chequeSayadId').fill('1234567890123456');
    await dialog.locator('#chequeBankName').fill('PW Bank');
    await dialog.locator('#chequeDescription').fill('PW cheque description');
    await chooseOption(dialog, '#partyPickerExisting', { index: 0 });
    await dialog.locator('#chequeIssueDate').fill('1405/05/01');
    await dialog.locator('#chequeDueDate').fill('1405/06/01');
    await dialog.locator('#chequeAmount').fill('750000');
    const response = await saveDialog('/Cheque/Add');
    check('cheques add: the received cheque is saved', response.ok(), String(response.status()));
    await dialog.waitFor({ state: 'detached' });
    check('cheques add: it is in the DB with its Sayad id, bank, description and dates',
      sqlCount(`SELECT COUNT(*) FROM fin.Cheque WHERE ChequeNumber = N'PWCHQ-1' AND ChequeDirection = 1 AND SayadId = N'1234567890123456' AND BankName = N'PW Bank' AND Description = N'PW cheque description' AND IssueDate IS NOT NULL AND DueDate IS NOT NULL AND Amount = 750000`) === 1);
  } else {
    await closeDialog();
    console.log('  («PWCHQ-1» exists already: the add is not repeated)');
  }

  if (sqlCount(`SELECT COUNT(*) FROM fin.Cheque WHERE ChequeNumber = N'PWCHQ-2'`) === 0) {
    await openAdd('/fin/cheques', text('fa', 'cheques.addButton'), '#chequeAccountingEntity');
    await chooseOption(dialogOf(page), '#chequeAccountingEntity', { label: ENTITY_TITLE });
    await chooseOption(dialogOf(page), '#chequeDirection', { value: '2' });
    await waitForOptions(dialogOf(page), '#chequeCashAccount');
    await chooseOption(dialogOf(page), '#chequeCashAccount', { label: 'PW Fin Bank' });
    await dialogOf(page).locator('#chequeNumber').fill('PWCHQ-2');
    await chooseOption(dialogOf(page), '#partyPickerExisting', { index: 0 });
    await dialogOf(page).locator('#chequeDueDate').fill('1405/07/01');
    await dialogOf(page).locator('#chequeAmount').fill('250000');
    const response = await saveDialog('/Cheque/Add');
    check('cheques add: the issued cheque is saved', response.ok(), String(response.status()));
    await dialogOf(page).waitFor({ state: 'detached' });
    check('cheques add: it is an issued cheque drawn on the bank account',
      sqlCount(`SELECT COUNT(*) FROM fin.Cheque WHERE ChequeNumber = N'PWCHQ-2' AND ChequeDirection = 2 AND CashAccountId IS NOT NULL`) === 1);
  } else {
    console.log('  («PWCHQ-2» exists already: the add is not repeated)');
  }

  // edit the received cheque: everything saved before is read by id, shown and kept
  await page.goto(`${BASE_URL}/fin/cheques`, { waitUntil: 'commit' });
  await editRow('PWCHQ-1', '#chequeNumber');
  await page.waitForFunction(() => document.querySelector('.dialog-content:last-of-type fieldset:disabled') === null, null, { timeout: 8000 });
  const editFrame = await readFrame(page);
  check('cheques edit: the heading names the cheque', editFrame.title.includes(text('fa', 'cheques.editTitle')) && editFrame.title.includes('PWCHQ-1'), editFrame.title);
  const editSections = (await readSections(dialogOf(page))).sections;
  check('cheques edit: the three sections', editSections.map((section) => section.legend).join('|') === sections(1).map((section) => text('fa', section.legend)).join('|'), editSections.map((section) => section.legend).join(' | '));
  check('cheques edit: the entity and the direction cannot be changed', await page.locator('#chequeAccountingEntity').isDisabled() && await page.locator('#chequeDirection').isDisabled());
  check('cheques edit: the Sayad id is filled in (read by id)', await page.locator('#chequeSayadId').inputValue() === '1234567890123456');
  check('cheques edit: the bank name is filled in', await page.locator('#chequeBankName').inputValue() === 'PW Bank');
  check('cheques edit: the description is filled in (read by id)', await page.locator('#chequeDescription').inputValue() === 'PW cheque description');
  check('cheques edit: the issue date is filled in (read by id)', latin(await page.locator('#chequeIssueDate').inputValue()) === '1405/05/01', await page.locator('#chequeIssueDate').inputValue());
  check('cheques edit: the due date is filled in', latin(await page.locator('#chequeDueDate').inputValue()) === '1405/06/01', await page.locator('#chequeDueDate').inputValue());
  check('cheques edit: the party is shown with a button to change it',
    (await page.locator('#chequePartyDisplay').inputValue()).length > 0 && await dialogOf(page).getByRole('button', { name: text('fa', 'cheques.changeParty'), exact: true }).isVisible());
  await page.locator('#chequeAmount').fill('800000');
  const edited = await saveDialog('/Cheque/Update');
  check('cheques edit: saved', edited.ok(), String(edited.status()));
  await dialogOf(page).waitFor({ state: 'detached' });
  check('cheques edit: the amount is saved and the Sayad id, description and issue date are still there',
    sqlCount(`SELECT COUNT(*) FROM fin.Cheque WHERE ChequeNumber = N'PWCHQ-1' AND Amount = 800000 AND SayadId = N'1234567890123456' AND Description = N'PW cheque description' AND IssueDate IS NOT NULL`) === 1);

  await expectEditLoading('cheques edit', {
    listPath: '/fin/cheques', rowText: 'PWCHQ-1', firstField: '#chequeNumber',
    getByIdPart: '/Cheque/GetById/', updatePart: '/Cheque/Update', errorPath: 'cheques.errors.load-failed',
    filled: async () => {
      check('cheques edit (slow read): the Sayad id arrives with the record', await page.locator('#chequeSayadId').inputValue() === '1234567890123456');
    },
  });
});

// ---------- unidentifiedDeposits / cashTransfers / fundTransfers: the short document forms (640 wide, two sections) ----------
await stage('unidentifiedDeposits', async () => {
  await documentStage('unidentifiedDeposits', {
    path: '/fin/unidentified-deposits', first: '#unidentifiedDepositAccountingEntity', addUrl: '/UnidentifiedDeposit/Add', width: 640,
    sections: [
      { legend: 'unidentifiedDeposits.formSections.document', labels: ['unidentifiedDeposits.fields.accountingEntity', 'unidentifiedDeposits.fields.documentDate', 'unidentifiedDeposits.fields.description'] },
      { legend: 'unidentifiedDeposits.formSections.deposit', labels: ['unidentifiedDeposits.fields.cashAccount', 'unidentifiedDeposits.fields.amount', 'unidentifiedDeposits.fields.bankReference'] },
    ],
    before: async (dialog) => {
      check('unidentifiedDeposits add: the cash account waits for the entity', await dialog.locator('#unidentifiedDepositCashAccount').isDisabled());
      check('unidentifiedDeposits add: the date starts as today', (await dialog.locator('#unidentifiedDepositDocumentDate').inputValue()).length > 0);
    },
    exists: `SELECT COUNT(*) FROM fin.UnidentifiedDeposit WHERE BankReference = N'PW-REF-1'`,
    fill: async (dialog) => {
      await chooseOption(dialog, '#unidentifiedDepositAccountingEntity', { label: ENTITY_TITLE });
      await waitForOptions(dialog, '#unidentifiedDepositCashAccount');
      await chooseOption(dialog, '#unidentifiedDepositCashAccount', { label: 'PW Fin Bank' });
      await dialog.locator('#unidentifiedDepositAmount').fill('5000000');
      await dialog.locator('#unidentifiedDepositBankReference').fill('PW-REF-1');
      await dialog.locator('#unidentifiedDepositDescription').fill('PW unidentified deposit');
    },
    saved: `SELECT COUNT(*) FROM fin.UnidentifiedDeposit WHERE BankReference = N'PW-REF-1' AND Amount = 5000000 AND Description = N'PW unidentified deposit' AND CashAccountId IS NOT NULL`,
  });
});

await stage('cashTransfers', async () => {
  await documentStage('cashTransfers', {
    path: '/fin/cash-transfers', first: '#cashTransferAccountingEntity', addUrl: '/CashTransfer/Add', width: 640,
    sections: [
      { legend: 'cashTransfers.formSections.document', labels: ['cashTransfers.fields.accountingEntity', 'cashTransfers.fields.documentDate', 'cashTransfers.fields.description'] },
      { legend: 'cashTransfers.formSections.transfer', labels: ['cashTransfers.fields.source', 'cashTransfers.fields.destination', 'cashTransfers.fields.amount'] },
    ],
    before: async (dialog) => {
      check('cashTransfers add: the source waits for the entity and the destination for the source',
        await dialog.locator('#cashTransferSource').isDisabled() && await dialog.locator('#cashTransferDestination').isDisabled());
    },
    exists: `SELECT COUNT(*) FROM fin.CashTransfer WHERE Description = N'PW cash transfer 1'`,
    fill: async (dialog) => {
      await chooseOption(dialog, '#cashTransferAccountingEntity', { label: ENTITY_TITLE });
      await waitForOptions(dialog, '#cashTransferSource', 2);
      await chooseOption(dialog, '#cashTransferSource', { label: 'PW Fin Bank' });
      check('cashTransfers add: the destination lists every account but the source', !(await optionTexts(dialog, '#cashTransferDestination')).includes('PW Fin Bank'));
      await chooseOption(dialog, '#cashTransferDestination', { label: 'PW Fin Cash' });
      await dialog.locator('#cashTransferAmount').fill('1000');
      await dialog.locator('#cashTransferDescription').fill('PW cash transfer 1');
    },
    saved: `SELECT COUNT(*) FROM fin.CashTransfer WHERE Description = N'PW cash transfer 1' AND Amount = 1000 AND SourceCashAccountId <> DestinationCashAccountId`,
  });
});

await stage('fundTransfers', async () => {
  await documentStage('fundTransfers', {
    path: '/fin/fund-transfers', first: '#fundTransferAccountingEntity', addUrl: '/FundTransfer/Add', width: 640,
    sections: [
      { legend: 'fundTransfers.formSections.document', labels: ['fundTransfers.fields.accountingEntity', 'fundTransfers.fields.documentDate', 'fundTransfers.fields.description'] },
      { legend: 'fundTransfers.formSections.transfer', labels: ['fundTransfers.fields.source', 'fundTransfers.fields.target', 'fundTransfers.fields.amount'] },
    ],
    before: async (dialog) => {
      check('fundTransfers add: the target waits for the source', await dialog.locator('#fundTransferTarget').isDisabled());
    },
    exists: `SELECT COUNT(*) FROM fin.FundTransfer WHERE Description = N'PW fund transfer 1'`,
    fill: async (dialog) => {
      await chooseOption(dialog, '#fundTransferAccountingEntity', { label: ENTITY_TITLE });
      await waitForOptions(dialog, '#fundTransferSource', 2);
      await chooseOption(dialog, '#fundTransferSource', { index: 0 });
      const sourceLabel = await selectedLabel(dialog, '#fundTransferSource');
      check('fundTransfers add: the target lists every fund but the source', !(await optionTexts(dialog, '#fundTransferTarget')).includes(sourceLabel), sourceLabel);
      await chooseOption(dialog, '#fundTransferTarget', { index: 0 });
      await dialog.locator('#fundTransferAmount').fill('1000');
      await expectNoSave('fundTransfers add (no description)', '/FundTransfer/Add');
      await dialog.locator('#fundTransferDescription').fill('PW fund transfer 1');
    },
    saved: `SELECT COUNT(*) FROM fin.FundTransfer WHERE Description = N'PW fund transfer 1' AND Amount = 1000 AND SourceFundId <> TargetFundId`,
  });
});

// ---------- serviceBillings: a service bill to a unit / a space (makes the receivables the later stages work on) ----------
await stage('serviceBillings', async () => {
  const sectionsFor = (targetField) => [
    { legend: 'serviceBillings.formSections.document', labels: ['serviceBillings.fields.accountingEntity', 'serviceBillings.fields.documentDate', 'serviceBillings.fields.description'] },
    { legend: 'serviceBillings.formSections.party', labels: ['party.fieldLabel'] },
    { legend: 'serviceBillings.formSections.accounting', labels: ['serviceBillings.fields.fund', 'serviceBillings.fields.costCategory'] },
    { legend: 'serviceBillings.formSections.target', labels: ['serviceBillings.fields.building', 'serviceBillings.fields.targetType', targetField] },
    { legend: 'serviceBillings.formSections.service', labels: ['serviceBillings.fields.serviceBillingType', 'serviceBillings.fields.title', 'serviceBillings.fields.amount', 'serviceBillings.fields.dueDate'] },
  ];
  const fillCommon = async (dialog, marker, amount) => {
    await chooseOption(dialog, '#serviceBillingAccountingEntity', { label: ENTITY_TITLE });
    await waitForOptions(dialog, '#serviceBillingBuilding');
    await chooseOption(dialog, '#serviceBillingBuilding', { label: 'PW Fin Building' });
    await waitForOptions(dialog, '#serviceBillingType');
    await chooseOption(dialog, '#serviceBillingType', { label: 'PW Billing Type A' });
    check(`serviceBillings add (${marker}): choosing the type fills the title and the amount`,
      await dialog.locator('#serviceBillingTitle').inputValue() === 'PW Billing Type A' && Number(plainMoney(await dialog.locator('#serviceBillingAmount').inputValue())) > 0,
      `${await dialog.locator('#serviceBillingTitle').inputValue()} / ${await dialog.locator('#serviceBillingAmount').inputValue()}`);
    check(`serviceBillings add (${marker}): choosing the type fills the fund`, Boolean(await selectedValue(dialog, '#serviceBillingFund')));
    await dialog.locator('#serviceBillingAmount').fill(String(amount));
    await chooseOption(dialog, '#partyPickerExisting', { index: 0 });
    await dialog.locator('#serviceBillingDescription').fill(marker);
  };

  await documentStage('serviceBillings', {
    path: '/fin/service-billings', first: '#serviceBillingAccountingEntity', addUrl: '/ServiceBilling/Add', width: 1000, scrolls: 'any',
    sections: sectionsFor('serviceBillings.fields.buildingUnit'),
    before: async (dialog) => {
      check('serviceBillings add: the building and the type wait for the entity',
        await dialog.locator('#serviceBillingBuilding').isDisabled() && await dialog.locator('#serviceBillingType').isDisabled());
      // the target is a space instead of a unit: the last field of the section changes
      await dialog.locator('label', { hasText: text('fa', 'serviceBillings.targetTypes.space') }).click();
      expectSections('serviceBillings add (space)', await readSections(dialog), sectionsFor('serviceBillings.fields.buildingSpace'));
      await dialog.locator('label', { hasText: text('fa', 'serviceBillings.targetTypes.unit') }).click();
      expectSections('serviceBillings add (unit again)', await readSections(dialog), sectionsFor('serviceBillings.fields.buildingUnit'));
    },
    exists: `SELECT COUNT(*) FROM fin.ServiceBilling WHERE Description = N'PW service billing 1'`,
    fill: async (dialog) => {
      await fillCommon(dialog, 'PW service billing 1', 2000000);
      await waitForOptions(dialog, '#serviceBillingUnit');
      await chooseOption(dialog, '#serviceBillingUnit', { label: '9411' });
    },
    saved: `SELECT COUNT(*) FROM fin.ServiceBilling WHERE Description = N'PW service billing 1' AND Amount = 2000000 AND BuildingUnitId IS NOT NULL AND BuildingSpaceId IS NULL AND PartyId IS NOT NULL AND Title = N'PW Billing Type A'`,
  });

  // a bill to a space
  if (sqlCount(`SELECT COUNT(*) FROM fin.ServiceBilling WHERE Description = N'PW service billing 2'`) === 0) {
    await openAdd('/fin/service-billings', text('fa', 'serviceBillings.addButton'), '#serviceBillingAccountingEntity');
    const dialog = dialogOf(page);
    await fillCommon(dialog, 'PW service billing 2', 300000);
    await dialog.locator('label', { hasText: text('fa', 'serviceBillings.targetTypes.space') }).click();
    await waitForOptions(dialog, '#serviceBillingSpace');
    await chooseOption(dialog, '#serviceBillingSpace', { label: 'PW-F1' });
    const response = await saveDialog('/ServiceBilling/Add');
    check('serviceBillings add (space): saved', response.ok(), String(response.status()));
    await dialog.waitFor({ state: 'detached', timeout: 10000 });
    check('serviceBillings add (space): the bill is for the space, not for a unit',
      sqlCount(`SELECT COUNT(*) FROM fin.ServiceBilling WHERE Description = N'PW service billing 2' AND BuildingSpaceId IS NOT NULL AND BuildingUnitId IS NULL`) === 1);
  } else {
    console.log('  («PW service billing 2» exists already: the add is not repeated)');
  }
  check('serviceBillings: the party has open receivables from both bills',
    sqlCount(`SELECT COUNT(*) FROM fin.Receivable WHERE SourceDocumentId IN (SELECT Id FROM fin.ServiceBilling WHERE Description LIKE N'PW service billing %')`) >= 2);
});

// ---------- receipts: kinds, payment methods, cheque lines, allocation ----------
await stage('receipts', async () => {
  const documentSection = { legend: 'receipts.formSections.document', labels: ['receipts.fields.accountingEntity', 'receipts.fields.documentDate', 'receipts.fields.receiptKind', 'receipts.fields.description'] };
  const partySection = { legend: 'receipts.formSections.party', labels: ['party.fieldLabel'] };
  const paymentSection = (...labels) => ({ legend: 'receipts.formSections.payment', labels });
  const allKinds = text('fa', 'receipts.receiptKinds.2');
  const fillCommon = async (dialog, marker, amount, { cashAccount } = {}) => {
    await chooseOption(dialog, '#receiptAccountingEntity', { label: ENTITY_TITLE });
    await chooseOption(dialog, '#partyPickerExisting', { index: 0 });
    await dialog.locator('#receiptDescription').fill(marker);
    await dialog.locator('#receiptAmount').fill(String(amount));
    if (cashAccount) {
      await waitForOptions(dialog, '#receiptCashAccount');
      await chooseOption(dialog, '#receiptCashAccount', { label: cashAccount });
    }
  };

  await documentStage('receipts', {
    path: '/fin/receipts', first: '#receiptAccountingEntity', addUrl: '/Receipt/Add', width: 1000,
    sections: [documentSection, partySection, paymentSection('receipts.fields.paymentMethod', 'receipts.fields.amount', 'receipts.fields.cashAccount')],
    before: async (dialog) => {
      check('receipts add: the cash account waits for the entity', await dialog.locator('#receiptCashAccount').isDisabled());
      // identify a deposit: the payment section is replaced by the deposit section
      await dialog.locator('label', { hasText: allKinds }).click();
      expectSections('receipts add (identify a deposit)', await readSections(dialog), [documentSection, partySection,
        { legend: 'receipts.formSections.deposit', labels: ['receipts.depositPicker.label', 'receipts.fields.amount'] }]);
      await dialog.locator('label', { hasText: text('fa', 'receipts.receiptKinds.1') }).click();
      // a received cheque: the cheque lines section opens below and the cash account goes
      await chooseOption(dialog, '#receiptPaymentMethod', { value: '4' });
      const chequeSections = (await readSections(dialog)).sections;
      check('receipts add (cheque): sections are document, party, payment and the cheque lines',
        chequeSections.map((section) => section.legend).join('|') === [documentSection, partySection, paymentSection(), { legend: 'receipts.chequeLines.title' }].map((section) => text('fa', section.legend)).join('|'),
        chequeSections.map((section) => section.legend).join(' | '));
      check('receipts add (cheque): the payment section has no cash account', JSON.stringify(chequeSections[2].labels) === JSON.stringify([text('fa', 'receipts.fields.paymentMethod'), text('fa', 'receipts.fields.amount')]), chequeSections[2].labels.join(' | '));
      const wantHeaders = ['cheques.fields.chequeNumber', 'cheques.fields.sayadId', 'cheques.fields.bankName', 'cheques.fields.dueDate', 'cheques.fields.amount'].map((path) => text('fa', path));
      check('receipts add (cheque): the cheque table headers', wantHeaders.every((header) => chequeSections[3].headers.includes(header)), chequeSections[3].headers.join(' | '));
      await dialog.getByRole('button', { name: text('fa', 'receipts.chequeLines.addLine'), exact: true }).click();
      check('receipts add (cheque): a line is added', await dialog.locator('fieldset table tbody tr').count() === 2);
      await dialog.locator('fieldset table tbody tr').last().locator('button').last().click();
      check('receipts add (cheque): a line is taken out', await dialog.locator('fieldset table tbody tr').count() === 1);
      await chooseOption(dialog, '#receiptPaymentMethod', { value: '3' });
      // a party chosen: the allocation section appears; automatic allocation can be turned off to allocate by hand
      await chooseOption(dialog, '#partyPickerExisting', { index: 0 });
      await sectionOf(dialog, text('fa', 'receipts.formSections.allocation')).waitFor({ timeout: 5000 });
      const withParty = (await readSections(dialog)).sections;
      check('receipts add (party chosen): the allocation section follows the payment section with its tile',
        withParty.at(-1).legend === text('fa', 'receipts.formSections.allocation') && withParty.at(-1).tiles.includes(text('fa', 'receipts.allocation.autoAllocate')), withParty.map((section) => section.legend).join(' | '));
      await dialog.locator('label.cursor-pointer', { hasText: text('fa', 'receipts.allocation.autoAllocate') }).click();
      await chooseOption(dialog, '#receiptAccountingEntity', { label: ENTITY_TITLE });
      await chooseOption(dialog, '#partyPickerExisting', { index: 0 });
      await page.waitForTimeout(800);
      const manual = (await readSections(dialog)).sections.at(-1);
      const hasReceivables = sqlCount(`SELECT COUNT(*) FROM fin.Receivable WHERE Status = 1`) > 0;
      check('receipts add (manual allocation): the open receivables table (or the empty note) is in the allocation section',
        hasReceivables ? manual.headers.includes(text('fa', 'receipts.allocation.openAmount')) : true, manual.headers.join(' | '));
      await shot('fin-forms-receipts-manual-allocation');
      await dialog.locator('label.cursor-pointer', { hasText: text('fa', 'receipts.allocation.autoAllocate') }).click();
    },
    exists: `SELECT COUNT(*) FROM fin.Receipt WHERE Description = N'PW receipt 1'`,
    fill: async (dialog) => fillCommon(dialog, 'PW receipt 1', 500000, { cashAccount: 'PW Fin Bank' }),
    saved: `SELECT COUNT(*) FROM fin.Receipt WHERE Description = N'PW receipt 1' AND Amount = 500000 AND PaymentMethod = 3 AND PartyId IS NOT NULL AND CashAccountId IS NOT NULL`,
  });

  // by hand: the first open receivable gets a part of the receipt
  if (sqlCount(`SELECT COUNT(*) FROM fin.Receipt WHERE Description = N'PW receipt 2'`) === 0) {
    await openAdd('/fin/receipts', text('fa', 'receipts.addButton'), '#receiptAccountingEntity');
    const dialog = dialogOf(page);
    await fillCommon(dialog, 'PW receipt 2', 200000);
    await chooseOption(dialog, '#receiptPaymentMethod', { value: '1' });
    await waitForOptions(dialog, '#receiptCashAccount');
    await chooseOption(dialog, '#receiptCashAccount', { label: 'PW Fin Cash' });
    await dialog.locator('label.cursor-pointer', { hasText: text('fa', 'receipts.allocation.autoAllocate') }).click();
    await dialog.locator('fieldset table tbody tr').first().waitFor({ timeout: 8000 });
    await dialog.locator('fieldset table tbody tr').first().locator('input').fill('200000');
    check('receipts add (by hand): the allocated total is shown', await dialog.getByText(text('fa', 'receipts.allocation.allocatedTotal').replace('{{total}}', '200,000'), { exact: false }).count() > 0
      || await dialog.locator('fieldset').last().innerText().then((value) => /200[,٬]?000|۲۰۰[,٬]?۰۰۰/.test(value)));
    const response = await saveDialog('/Receipt/Add');
    check('receipts add (by hand): saved', response.ok(), String(response.status()));
    await dialog.waitFor({ state: 'detached', timeout: 10000 });
    check('receipts add (by hand): the part is settled against the receivable',
      sqlCount(`SELECT COUNT(*) FROM fin.ReceivableSettlement s JOIN fin.Receipt r ON r.Id = s.SourceDocumentId WHERE r.Description = N'PW receipt 2' AND s.Amount = 200000`) === 1);
  } else {
    console.log('  («PW receipt 2» exists already: the add is not repeated)');
  }

  // a received cheque: the cheque lines become cheques
  if (sqlCount(`SELECT COUNT(*) FROM fin.Receipt WHERE Description = N'PW receipt 3'`) === 0) {
    await openAdd('/fin/receipts', text('fa', 'receipts.addButton'), '#receiptAccountingEntity');
    const dialog = dialogOf(page);
    await fillCommon(dialog, 'PW receipt 3', 100000);
    await chooseOption(dialog, '#receiptPaymentMethod', { value: '4' });
    const row = dialog.locator('fieldset table tbody tr').first();
    await row.locator('input').nth(0).fill('PWRC-CHQ-1');
    await row.locator('input').nth(1).fill('6543210987654321');
    await row.locator('input').nth(2).fill('PW Bank');
    await row.locator('input').nth(3).fill('1405/08/01');
    await row.locator('input').nth(4).fill('100000');
    const response = await saveDialog('/Receipt/Add');
    check('receipts add (cheque): saved', response.ok(), `${response.status()}${response.ok() ? '' : ` — ${await dialog.locator('.alert').first().innerText().catch(() => '')}`}`);
    await dialog.waitFor({ state: 'detached', timeout: 10000 }).catch(() => {});
    check('receipts add (cheque): the cheque line is a received cheque in the DB',
      sqlCount(`SELECT COUNT(*) FROM fin.Cheque WHERE ChequeNumber = N'PWRC-CHQ-1' AND ChequeDirection = 1 AND SayadId = N'6543210987654321' AND Amount = 100000`) === 1);
    if (await dialogOf(page).count()) await closeDialog();
  } else {
    console.log('  («PW receipt 3» exists already: the add is not repeated)');
  }

  // identify an unidentified deposit: the deposit is chosen instead of an amount and a cash account
  if (sqlCount(`SELECT COUNT(*) FROM fin.Receipt WHERE Description = N'PW receipt 4'`) === 0) {
    await openAdd('/fin/receipts', text('fa', 'receipts.addButton'), '#receiptAccountingEntity');
    const dialog = dialogOf(page);
    await chooseOption(dialog, '#receiptAccountingEntity', { label: ENTITY_TITLE });
    await chooseOption(dialog, '#partyPickerExisting', { index: 0 });
    await dialog.locator('label', { hasText: allKinds }).click();
    const picker = dialog.locator('#receiptUnidentifiedDeposit');
    if (await picker.count() === 0 && await dialog.locator('#receiptUnidentifiedDeposit').waitFor({ timeout: 5000 }).then(() => false, () => true)) {
      console.log('  (no unidentified deposit is available: the identification save is skipped)');
      await closeDialog();
    } else {
      await chooseOption(dialog, '#receiptUnidentifiedDeposit', { index: 0 });
      check('receipts add (identify): the amount follows the chosen deposit', (await dialog.locator('#receiptAmount').inputValue()).length > 0 && await dialog.locator('#receiptAmount').isDisabled());
      await dialog.locator('#receiptDescription').fill('PW receipt 4');
      await shot('fin-forms-receipts-identify');
      const response = await saveDialog('/Receipt/Add');
      check('receipts add (identify): saved', response.ok(), `${response.status()}${response.ok() ? '' : ` — ${await dialog.locator('.alert').first().innerText().catch(() => '')}`}`);
      await dialog.waitFor({ state: 'detached', timeout: 10000 }).catch(() => {});
      check('receipts add (identify): the receipt names the deposit',
        sqlCount(`SELECT COUNT(*) FROM fin.Receipt WHERE Description = N'PW receipt 4' AND UnidentifiedDepositId IS NOT NULL`) === 1);
      if (await dialogOf(page).count()) await closeDialog();
    }
  } else {
    console.log('  («PW receipt 4» exists already: the add is not repeated)');
  }
});

// ---------- forgivenesses: a part of the party's open receivables forgiven ----------
await stage('forgivenesses', async () => {
  await ensureServiceBilling('PW service billing 3', 1000000);
  const documentSection = { legend: 'forgivenesses.formSections.document', labels: ['forgivenesses.fields.accountingEntity', 'forgivenesses.fields.forgivenessKind', 'forgivenesses.fields.documentDate', 'forgivenesses.fields.description'] };
  const partySection = { legend: 'forgivenesses.formSections.party', labels: ['party.fieldLabel'] };
  await documentStage('forgivenesses', {
    path: '/fin/forgivenesses', first: '#forgivenessAccountingEntity', addUrl: '/Forgiveness/Add', width: 800,
    sections: [documentSection, partySection],
    before: async (dialog) => {
      await chooseOption(dialog, '#forgivenessAccountingEntity', { label: ENTITY_TITLE });
      await chooseOption(dialog, '#partyPickerExisting', { index: 0 });
      await sectionOf(dialog, text('fa', 'forgivenesses.allocation.title')).waitFor({ timeout: 5000 });
      await dialog.locator('fieldset table tbody tr').first().waitFor({ timeout: 8000 });
      const found = (await readSections(dialog)).sections;
      check('forgivenesses add (party chosen): the allocation section follows the party section', found.map((section) => section.legend).join(' | ') === [documentSection, partySection, { legend: 'forgivenesses.allocation.title' }].map((section) => text('fa', section.legend)).join(' | '), found.map((section) => section.legend).join(' | '));
      const wantHeaders = ['receivableTitle', 'dueDate', 'openAmount', 'forgiveAmount'].map((key) => text('fa', `forgivenesses.allocation.${key}`));
      check('forgivenesses add (party chosen): the open receivables table headers', wantHeaders.every((header) => found[2].headers.includes(header)), found[2].headers.join(' | '));
      // the second kind (removing the claim) keeps the same sections
      await chooseOption(dialog, '#forgivenessKind', { value: '2' });
      check('forgivenesses add: the kind can be changed', await selectedValue(dialog, '#forgivenessKind') === '2');
      await chooseOption(dialog, '#forgivenessKind', { value: '1' });
    },
    exists: `SELECT COUNT(*) FROM fin.Forgiveness WHERE Description = N'PW forgiveness 1'`,
    fill: async (dialog) => {
      await dialog.locator('#forgivenessDescription').fill('PW forgiveness 1');
      await dialog.locator('fieldset table tbody tr').first().locator('input').fill('100000');
      const totalText = latin(await dialog.locator('fieldset').last().innerText()).replace(/٬/g, ',');
      check('forgivenesses add: the forgiven total is shown', totalText.includes('100,000'), totalText.replace(/\s+/g, ' ').slice(-80));
    },
    saved: `SELECT COUNT(*) FROM fin.Forgiveness WHERE Description = N'PW forgiveness 1' AND Amount = 100000 AND ForgivenessKind = 1 AND PartyId IS NOT NULL`,
  });
});

// ---------- expenseInvoices: items table, a part paid at once ----------
await stage('expenseInvoices', async () => {
  const documentSection = { legend: 'expenseInvoices.formSections.document', labels: ['expenseInvoices.fields.accountingEntity', 'expenseInvoices.fields.documentDate', 'expenseInvoices.fields.partyInvoiceNumber', 'expenseInvoices.fields.building', 'expenseInvoices.fields.description'] };
  const partySection = { legend: 'expenseInvoices.formSections.party', labels: ['party.fieldLabel'] };
  const paymentSection = (...labels) => ({ legend: 'expenseInvoices.formSections.payment', labels });
  const itemsSection = { legend: 'expenseInvoices.items.title', headers: ['description', 'costCategory', 'fund', 'buildingSpace', 'amount'].map((key) => `expenseInvoices.items.${key}`) };
  const itemRow = (dialog, index) => dialog.locator('fieldset table tbody tr').nth(index);
  const sectionTotal = async (dialog) => latin(await dialog.locator('fieldset').last().innerText()).replace(/٬/g, ',');

  await documentStage('expenseInvoices', {
    path: '/fin/expense-invoices', first: '#expenseInvoiceAccountingEntity', addUrl: '/ExpenseInvoice/Add', width: 1000, scrolls: 'any',
    sections: [documentSection, partySection, paymentSection('expenseInvoices.fields.paidAmount'), itemsSection],
    before: async (dialog) => {
      // a part paid at once: its cash account joins the payment section
      await dialog.locator('#expenseInvoicePaidAmount').fill('100');
      expectSections('expenseInvoices add (paid at once)', await readSections(dialog), [documentSection, partySection, paymentSection('expenseInvoices.fields.paidAmount', 'expenseInvoices.fields.paymentCashAccount'), itemsSection]);
      await dialog.locator('#expenseInvoicePaidAmount').fill('');
      check('expenseInvoices add: the cash account goes again when nothing is paid', await dialog.locator('#expenseInvoicePaymentCashAccount').count() === 0);
      // lines of the items table
      await dialog.getByRole('button', { name: text('fa', 'expenseInvoices.items.addLine'), exact: true }).click();
      check('expenseInvoices add: a line is added', await dialog.locator('fieldset table tbody tr').count() === 2);
      await itemRow(dialog, 1).locator('button').last().click();
      check('expenseInvoices add: a line is taken out', await dialog.locator('fieldset table tbody tr').count() === 1);
      check('expenseInvoices add: the space of a line waits for the building', await itemRow(dialog, 0).locator('td').nth(3).locator('button').first().isDisabled());
    },
    exists: `SELECT COUNT(*) FROM fin.ExpenseInvoice WHERE Description = N'PW expense invoice 1'`,
    fill: async (dialog) => {
      await chooseOption(dialog, '#expenseInvoiceAccountingEntity', { label: ENTITY_TITLE });
      await chooseOption(dialog, '#partyPickerExisting', { index: 0 });
      await dialog.locator('#expenseInvoicePartyInvoiceNumber').fill('PW-INV-1');
      await waitForOptions(dialog, '#expenseInvoiceBuilding');
      await chooseOption(dialog, '#expenseInvoiceBuilding', { label: 'PW Fin Building' });
      await dialog.locator('#expenseInvoiceDescription').fill('PW expense invoice 1');
      await dialog.getByRole('button', { name: text('fa', 'expenseInvoices.items.addLine'), exact: true }).click();
      for (const [index, amount] of [[0, 300000], [1, 100000]]) {
        const row = itemRow(dialog, index);
        await row.locator('td').nth(0).locator('input').fill(`PW item ${index + 1}`);
        await chooseOption(dialog, row.locator('td').nth(1).locator('button').first(), { index: 0 });
        await chooseOption(dialog, row.locator('td').nth(2).locator('button').first(), { index: 0 });
        await row.locator('td').nth(4).locator('input').fill(String(amount));
      }
      await chooseOption(dialog, itemRow(dialog, 1).locator('td').nth(3).locator('button').first(), { label: 'PW-F1' });
      check('expenseInvoices add: the total of the lines is shown', (await sectionTotal(dialog)).includes('400,000'), (await sectionTotal(dialog)).replace(/\s+/g, ' ').slice(-60));
    },
    saved: `SELECT COUNT(*) FROM fin.ExpenseInvoice WHERE Description = N'PW expense invoice 1' AND TotalAmount = 400000 AND PaidAmount = 0 AND PartyInvoiceNumber = N'PW-INV-1' AND BuildingId IS NOT NULL AND (SELECT COUNT(*) FROM fin.ExpenseInvoiceItem WHERE ExpenseInvoiceId = fin.ExpenseInvoice.Id) = 2`,
  });

  // an invoice paid at once from the bank account
  if (sqlCount(`SELECT COUNT(*) FROM fin.ExpenseInvoice WHERE Description = N'PW expense invoice 2'`) === 0) {
    await openAdd('/fin/expense-invoices', text('fa', 'expenseInvoices.addButton'), '#expenseInvoiceAccountingEntity');
    const dialog = dialogOf(page);
    await chooseOption(dialog, '#expenseInvoiceAccountingEntity', { label: ENTITY_TITLE });
    await chooseOption(dialog, '#partyPickerExisting', { index: 0 });
    await dialog.locator('#expenseInvoiceDescription').fill('PW expense invoice 2');
    const row = itemRow(dialog, 0);
    await row.locator('td').nth(0).locator('input').fill('PW paid item');
    await chooseOption(dialog, row.locator('td').nth(1).locator('button').first(), { index: 0 });
    await chooseOption(dialog, row.locator('td').nth(2).locator('button').first(), { index: 0 });
    await row.locator('td').nth(4).locator('input').fill('50000');
    await dialog.locator('#expenseInvoicePaidAmount').fill('50000');
    await dialog.locator('#expenseInvoicePaymentCashAccount').waitFor();
    await waitForOptions(dialog, '#expenseInvoicePaymentCashAccount');
    await chooseOption(dialog, '#expenseInvoicePaymentCashAccount', { label: 'PW Fin Bank' });
    const response = await saveDialog('/ExpenseInvoice/Add');
    check('expenseInvoices add (paid at once): saved', response.ok(), `${response.status()}${response.ok() ? '' : ` — ${await dialog.locator('.alert').first().innerText().catch(() => '')}`}`);
    await dialog.waitFor({ state: 'detached', timeout: 10000 }).catch(() => {});
    check('expenseInvoices add (paid at once): the paid part and its account are saved',
      sqlCount(`SELECT COUNT(*) FROM fin.ExpenseInvoice WHERE Description = N'PW expense invoice 2' AND PaidAmount = 50000 AND PaymentCashAccountId IS NOT NULL`) === 1);
    if (await dialogOf(page).count()) await closeDialog();
  } else {
    console.log('  («PW expense invoice 2» exists already: the add is not repeated)');
  }
});

// ---------- partyPayments: pay from an account / issue cheques / endorse a received cheque, settle open invoices ----------
await stage('partyPayments', async () => {
  const documentSection = { legend: 'partyPayments.formSections.document', labels: ['partyPayments.fields.accountingEntity', 'partyPayments.fields.documentDate', 'partyPayments.fields.description'] };
  const partySection = { legend: 'partyPayments.formSections.party', labels: ['party.fieldLabel'] };
  const paymentSection = (...labels) => ({ legend: 'partyPayments.formSections.payment', labels });
  const settlementHeaders = ['invoiceNumber', 'invoiceDate', 'openAmount', 'settleAmount'].map((key) => text('fa', `partyPayments.settlements.${key}`));
  const fillCommon = async (dialog, marker, amount) => {
    await chooseOption(dialog, '#partyPaymentAccountingEntity', { label: ENTITY_TITLE });
    await chooseOption(dialog, '#partyPickerExisting', { index: 0 });
    await dialog.locator('#partyPaymentDescription').fill(marker);
    await dialog.locator('#partyPaymentAmount').fill(String(amount));
  };

  await documentStage('partyPayments', {
    path: '/fin/party-payments', first: '#partyPaymentAccountingEntity', addUrl: '/PartyPayment/Add', width: 1000,
    sections: [documentSection, partySection, paymentSection('partyPayments.fields.paymentMethod', 'partyPayments.fields.amount', 'partyPayments.fields.cashAccount')],
    before: async (dialog) => {
      await chooseOption(dialog, '#partyPaymentAccountingEntity', { label: ENTITY_TITLE });
      // issued cheques: the cheque lines section opens below the sections and the cash account goes
      await chooseOption(dialog, '#partyPaymentMethod', { value: '2' });
      let found = (await readSections(dialog)).sections;
      check('partyPayments add (issued cheques): sections are document, party, payment and the cheque lines',
        found.map((section) => section.legend).join(' | ') === [documentSection, partySection, paymentSection(), { legend: 'partyPayments.issuedCheques.title' }].map((section) => text('fa', section.legend)).join(' | '), found.map((section) => section.legend).join(' | '));
      check('partyPayments add (issued cheques): the payment section has no cash account', found[2].labels.join('|') === [text('fa', 'partyPayments.fields.paymentMethod'), text('fa', 'partyPayments.fields.amount')].join('|'), found[2].labels.join(' | '));
      const wantHeaders = ['cheques.fields.chequeNumber', 'cheques.fields.cashAccount', 'cheques.fields.dueDate', 'cheques.fields.amount'].map((path) => text('fa', path));
      check('partyPayments add (issued cheques): the cheque table headers', wantHeaders.every((header) => found[3].headers.includes(header)), found[3].headers.join(' | '));
      await dialog.getByRole('button', { name: text('fa', 'partyPayments.issuedCheques.addLine'), exact: true }).click();
      check('partyPayments add (issued cheques): a line is added', await dialog.locator('fieldset table tbody tr').count() === 2);
      await dialog.locator('fieldset table tbody tr').last().locator('button').last().click();
      check('partyPayments add (issued cheques): a line is taken out', await dialog.locator('fieldset table tbody tr').count() === 1);
      // endorsing a received cheque: the pending received cheques are listed to tick
      await chooseOption(dialog, '#partyPaymentMethod', { value: '3' });
      await sectionOf(dialog, text('fa', 'partyPayments.endorsedCheques.title')).waitFor();
      await page.waitForTimeout(800);
      found = (await readSections(dialog)).sections;
      check('partyPayments add (endorse): the endorse section follows the payment section',
        found.map((section) => section.legend).join(' | ') === [documentSection, partySection, paymentSection(), { legend: 'partyPayments.endorsedCheques.title' }].map((section) => text('fa', section.legend)).join(' | '), found.map((section) => section.legend).join(' | '));
      const hasPending = sqlCount(`SELECT COUNT(*) FROM fin.Cheque WHERE ChequeDirection = 1 AND Status = 1`) > 0;
      check('partyPayments add (endorse): the pending received cheques are listed to tick (or the empty note)',
        hasPending ? found[3].headers.includes(text('fa', 'partyPayments.endorsedCheques.originalParty')) : true, found[3].headers.join(' | '));
      await shot('fin-forms-partyPayments-endorse');
      await chooseOption(dialog, '#partyPaymentMethod', { value: '1' });
      // a party chosen: the open invoices to settle follow
      await chooseOption(dialog, '#partyPickerExisting', { index: 0 });
      await sectionOf(dialog, text('fa', 'partyPayments.settlements.title')).waitFor({ timeout: 5000 });
      await page.waitForTimeout(800);
      found = (await readSections(dialog)).sections;
      check('partyPayments add (party chosen): the settlement section is the last one', found.at(-1).legend === text('fa', 'partyPayments.settlements.title'), found.map((section) => section.legend).join(' | '));
      const hasInvoices = sqlCount(`SELECT COUNT(*) FROM fin.ExpenseInvoice WHERE Status = 2 AND TotalAmount > PaidAmount`) > 0;
      check('partyPayments add (party chosen): the open invoices table (or the empty note)', hasInvoices ? settlementHeaders.every((header) => found.at(-1).headers.includes(header)) : true, found.at(-1).headers.join(' | '));
      await shot('fin-forms-partyPayments-settlements');
    },
    exists: `SELECT COUNT(*) FROM fin.PartyPayment WHERE Description = N'PW party payment 1'`,
    fill: async (dialog) => {
      await fillCommon(dialog, 'PW party payment 1', 100000);
      await waitForOptions(dialog, '#partyPaymentCashAccount');
      await chooseOption(dialog, '#partyPaymentCashAccount', { label: 'PW Fin Bank' });
      await dialog.locator('fieldset table tbody tr').first().waitFor({ timeout: 8000 });
      await dialog.locator('fieldset table tbody tr').first().locator('input').fill('100000');
    },
    saved: `SELECT COUNT(*) FROM fin.PartyPayment WHERE Description = N'PW party payment 1' AND Amount = 100000 AND PaymentMethod = 1 AND CashAccountId IS NOT NULL`,
  });
  check('partyPayments add: the paid part is settled against the invoice',
    sqlCount(`SELECT COUNT(*) FROM fin.PaymentSettlement s JOIN fin.PartyPayment p ON p.Id = s.PartyPaymentId WHERE p.Description = N'PW party payment 1' AND s.Amount = 100000`) === 1);

  // a payment by an issued cheque
  if (sqlCount(`SELECT COUNT(*) FROM fin.PartyPayment WHERE Description = N'PW party payment 2'`) === 0) {
    await openAdd('/fin/party-payments', text('fa', 'partyPayments.addButton'), '#partyPaymentAccountingEntity');
    const dialog = dialogOf(page);
    await fillCommon(dialog, 'PW party payment 2', 50000);
    await chooseOption(dialog, '#partyPaymentMethod', { value: '2' });
    const row = dialog.locator('fieldset table tbody tr').first();
    await row.locator('td').nth(0).locator('input').fill('PWPAY-CHQ-1');
    await page.waitForTimeout(500);
    await chooseOption(dialog, row.locator('td').nth(1).locator('button').first(), { label: 'PW Fin Bank' });
    await row.locator('td').nth(2).locator('input').fill('1405/09/01');
    await row.locator('td').nth(3).locator('input').fill('50000');
    const response = await saveDialog('/PartyPayment/Add');
    check('partyPayments add (issued cheque): saved', response.ok(), `${response.status()}${response.ok() ? '' : ` — ${await dialog.locator('.alert').first().innerText().catch(() => '')}`}`);
    await dialog.waitFor({ state: 'detached', timeout: 10000 }).catch(() => {});
    check('partyPayments add (issued cheque): the line is an issued cheque in the DB',
      sqlCount(`SELECT COUNT(*) FROM fin.Cheque WHERE ChequeNumber = N'PWPAY-CHQ-1' AND ChequeDirection = 2 AND Amount = 50000`) === 1);
    if (await dialogOf(page).count()) await closeDialog();
  } else {
    console.log('  («PW party payment 2» exists already: the add is not repeated)');
  }

  // a payment by endorsing a received cheque
  if (sqlCount(`SELECT COUNT(*) FROM fin.PartyPayment WHERE Description = N'PW party payment 3'`) === 0
    && sqlCount(`SELECT COUNT(*) FROM fin.Cheque WHERE ChequeNumber = N'PWRC-CHQ-1' AND ChequeDirection = 1 AND Status = 1`) === 1) {
    await openAdd('/fin/party-payments', text('fa', 'partyPayments.addButton'), '#partyPaymentAccountingEntity');
    const dialog = dialogOf(page);
    await fillCommon(dialog, 'PW party payment 3', 100000);
    await chooseOption(dialog, '#partyPaymentMethod', { value: '3' });
    const row = dialog.locator('fieldset table tbody tr', { hasText: 'PWRC-CHQ-1' });
    await row.waitFor({ timeout: 8000 });
    await row.locator('input[type=checkbox]').check();
    const response = await saveDialog('/PartyPayment/Add');
    check('partyPayments add (endorse): saved', response.ok(), `${response.status()}${response.ok() ? '' : ` — ${await dialog.locator('.alert').first().innerText().catch(() => '')}`}`);
    await dialog.waitFor({ state: 'detached', timeout: 10000 }).catch(() => {});
    check('partyPayments add (endorse): the cheque is endorsed to the party',
      sqlCount(`SELECT COUNT(*) FROM fin.Cheque WHERE ChequeNumber = N'PWRC-CHQ-1' AND EndorsedToPartyId IS NOT NULL`) === 1);
    if (await dialogOf(page).count()) await closeDialog();
  } else {
    console.log('  («PW party payment 3» exists already, or the cheque to endorse is not pending: the endorse is not repeated)');
  }
});

// ---------- chequeFates: the fate of received / issued cheques; the save button waits for a ticked cheque ----------
/** A received cheque that has a source document: a cheque receipt made through the API (a fixture — the fates need one). */
async function ensureReceivedCheque(chequeNumber, amount) {
  if (sqlCount(`SELECT COUNT(*) FROM fin.Cheque WHERE ChequeNumber = N'${chequeNumber}'`) > 0) return;
  const first = (column) => idOf(`SELECT CAST(${column} AS char(36)) FROM fin.Receipt WHERE Description = N'PW receipt 1'`);
  await api('/api/fin/Receipt/Add', token, {
    accountingEntityId: first('AccountingEntityId'), documentDate: new Date().toISOString().slice(0, 10), partyId: first('PartyId'), receiptKind: 1,
    paymentMethod: 4, cashAccountId: null, unidentifiedDepositId: null, amount, description: `PW receipt for ${chequeNumber}`, autoAllocate: true,
    allocations: [], overpaymentBuildingUnitId: null, overpaymentBuildingSpaceId: null,
    cheques: [{ chequeNumber, sayadId: null, bankName: 'PW Bank', issueDate: null, dueDate: '2027-01-15', amount, description: null }],
  });
  console.log(`  (fixture: the received cheque «${chequeNumber}» of ${amount} was made through a cheque receipt via the API)`);
}

await stage('chequeFates', async () => {
  await ensureReceivedCheque('PWRC-CHQ-2', 60000);
  const documentSection = { legend: 'chequeFates.formSections.document', labels: ['chequeFates.fields.accountingEntity', 'chequeFates.fields.documentDate', 'chequeFates.fields.description'] };
  const fateSection = (...labels) => ({ legend: 'chequeFates.formSections.fate', labels });
  const chequesSection = (...headers) => ({ legend: 'chequeFates.selectCheques', headers });
  const tableHeaders = ['cheques.fields.chequeNumber', 'cheques.fields.party', 'cheques.fields.dueDate', 'cheques.fields.amount'];
  const fateFields = ['chequeFates.fields.chequeDirection', 'chequeFates.fields.fateKind', 'chequeFates.fields.cashAccount'];
  const submitOpacity = (dialog) => dialog.locator('button[type=submit]').evaluate((button) => Number(getComputedStyle(button).opacity));
  const tickCheque = async (dialog, chequeNumber) => {
    const row = dialog.locator('fieldset table tbody tr', { hasText: chequeNumber });
    await row.waitFor({ timeout: 8000 });
    await row.locator('input[type=checkbox]').check();
  };

  await documentStage('chequeFates', {
    path: '/fin/cheque-fates', first: '#chequeFateAccountingEntity', addUrl: '/ChequeFate/Add', width: 900,
    sections: [documentSection, fateSection(...fateFields), chequesSection()],
    before: async (dialog) => {
      const faded = await submitOpacity(dialog);
      check('chequeFates add: the save button is faded while no cheque is ticked', faded < 1, String(faded));
      await chooseOption(dialog, '#chequeFateAccountingEntity', { label: ENTITY_TITLE });
      await dialog.locator('fieldset table tbody tr').first().waitFor({ timeout: 8000 });
      expectSections('chequeFates add (cheques listed)', await readSections(dialog), [documentSection, fateSection(...fateFields), chequesSection(...tableHeaders)]);
      // issued cheques: «deposit» is not offered and the kind moves to the next one
      await dialog.locator('label', { hasText: text('fa', 'cheques.directions.2') }).click();
      check('chequeFates add (issued): the kind moves off «deposit»', await selectedValue(dialog, '#chequeFateKind') === '2');
      check('chequeFates add (issued): only three kinds are offered', (await optionTexts(dialog, '#chequeFateKind')).length === 3);
      await dialog.locator('label', { hasText: text('fa', 'cheques.directions.1') }).click();
      // cleared: a partial amount column; bounced: no bank account
      await chooseOption(dialog, '#chequeFateKind', { value: '2' });
      await dialog.locator('fieldset table tbody tr').first().waitFor({ timeout: 8000 });
      check('chequeFates add (cleared): the partial amount column is added', (await readSections(dialog)).sections[2].headers.includes(text('fa', 'chequeFates.partialClearAmount')));
      await chooseOption(dialog, '#chequeFateKind', { value: '3' });
      await dialog.locator('fieldset table tbody tr').first().waitFor({ timeout: 8000 });
      expectSections('chequeFates add (bounced)', await readSections(dialog), [documentSection, fateSection('chequeFates.fields.chequeDirection', 'chequeFates.fields.fateKind'), chequesSection(...tableHeaders)]);
      await chooseOption(dialog, '#chequeFateKind', { value: '1' });
      await dialog.locator('fieldset table tbody tr').first().waitFor({ timeout: 8000 });
    },
    exists: `SELECT COUNT(*) FROM fin.ChequeFate WHERE Description = N'PW cheque fate 1'`,
    fill: async (dialog) => {
      await tickCheque(dialog, 'PWRC-CHQ-2');
      check('chequeFates add: the save button is solid once a cheque is ticked', await submitOpacity(dialog) === 1);
      await waitForOptions(dialog, '#chequeFateCashAccount');
      await chooseOption(dialog, '#chequeFateCashAccount', { label: 'PW Fin Bank' });
      await dialog.locator('#chequeFateDescription').fill('PW cheque fate 1');
    },
    saved: `SELECT COUNT(*) FROM fin.ChequeFate WHERE Description = N'PW cheque fate 1' AND FateKind = 1 AND ChequeDirection = 1 AND TotalAmount = 60000`,
  });
  check('chequeFates add: the cheque has left the pending state', sqlCount(`SELECT COUNT(*) FROM fin.Cheque WHERE ChequeNumber = N'PWRC-CHQ-2' AND Status <> 1`) === 1);

  // the same cheque cleared at the bank
  if (sqlCount(`SELECT COUNT(*) FROM fin.ChequeFate WHERE Description = N'PW cheque fate 2'`) === 0) {
    await openAdd('/fin/cheque-fates', text('fa', 'chequeFates.addButton'), '#chequeFateAccountingEntity');
    const dialog = dialogOf(page);
    await chooseOption(dialog, '#chequeFateAccountingEntity', { label: ENTITY_TITLE });
    await chooseOption(dialog, '#chequeFateKind', { value: '2' });
    await tickCheque(dialog, 'PWRC-CHQ-2');
    await waitForOptions(dialog, '#chequeFateCashAccount');
    await chooseOption(dialog, '#chequeFateCashAccount', { label: 'PW Fin Bank' });
    await dialog.locator('#chequeFateDescription').fill('PW cheque fate 2');
    const response = await saveDialog('/ChequeFate/Add');
    check('chequeFates add (cleared): saved', response.ok(), `${response.status()}${response.ok() ? '' : ` — ${await dialog.locator('.alert').first().innerText().catch(() => '')}`}`);
    await dialog.waitFor({ state: 'detached', timeout: 10000 }).catch(() => {});
    check('chequeFates add (cleared): the fate is cleared and the cheque is no longer open',
      sqlCount(`SELECT COUNT(*) FROM fin.ChequeFate WHERE Description = N'PW cheque fate 2' AND FateKind = 2`) === 1);
    if (await dialogOf(page).count()) await closeDialog();
  } else {
    console.log('  («PW cheque fate 2» exists already: the add is not repeated)');
  }

  // a refused save: the backend's answer shows in the pinned alert and the dialog stays (the cheque made by hand has no source document)
  await openAdd('/fin/cheque-fates', text('fa', 'chequeFates.addButton'), '#chequeFateAccountingEntity');
  {
    const dialog = dialogOf(page);
    await chooseOption(dialog, '#chequeFateAccountingEntity', { label: ENTITY_TITLE });
    await chooseOption(dialog, '#chequeFateKind', { value: '3' });
    await tickCheque(dialog, 'PWCHQ-1');
    await dialog.locator('#chequeFateDescription').fill('PW cheque fate refused');
    const response = await saveDialog('/ChequeFate/Add');
    const alertText = await dialog.locator('.alert').first().innerText({ timeout: 5000 }).catch(() => '');
    check('chequeFates add (refused): the backend refuses a cheque with no source document', !response.ok(), String(response.status()));
    check('chequeFates add (refused): the reason shows in the pinned alert, the dialog stays', Boolean(alertText.trim()) && await dialog.isVisible() && alertText.trim() !== text('fa', 'chequeFates.errors.unknown'), alertText.trim());
    const frame = await readFrame(page);
    const alertBox = await dialog.locator('.alert').first().boundingBox();
    check('chequeFates add (refused): the alert is above the sections', alertBox !== null && alertBox.y + alertBox.height <= frame.scroller.top + 2);
    await shot('fin-forms-chequeFates-refused');
    await closeDialog();
  }
});

// ---------- payrolls: period, employee lines, and the nested employee picker (a dialog inside the form dialog) ----------
await stage('payrolls', async () => {
  const documentSection = { legend: 'payrolls.formSections.document', labels: ['payrolls.fields.accountingEntity', 'payrolls.fields.documentDate', 'payrolls.fields.description'] };
  const periodSection = { legend: 'payrolls.formSections.period', labels: ['payrolls.fields.fiscalYear', 'payrolls.fields.fiscalPeriod', 'payrolls.fields.fund', 'payrolls.fields.building'] };
  const linesSection = { legend: 'payrolls.lines.title', headers: ['payrolls.lines.employee', 'payrolls.fields.salary', 'payrolls.fields.insurance', 'payrolls.fields.bonusAccrual'] };
  const lineRows = (dialog) => dialog.locator('fieldset table tbody tr');

  await documentStage('payrolls', {
    path: '/fin/payrolls', first: '#payrollAccountingEntity', addUrl: '/Payroll/Add', width: 900,
    sections: [documentSection, periodSection, linesSection],
    before: async (dialog) => {
      // the nested picker opens over the form, Escape closes only the picker
      await dialog.getByRole('button', { name: text('fa', 'payrolls.lines.onboardButton'), exact: true }).click();
      await page.locator('h4', { hasText: text('fa', 'payrolls.lines.onboardTitle') }).waitFor({ timeout: 5000 });
      check('payrolls add (picker): a second dialog opens over the form', await page.locator('.dialog-content').count() === 2);
      const picker = dialogOf(page);
      check('payrolls add (picker): it holds the party field', await picker.locator('#partyPickerExisting').count() === 1);
      await page.keyboard.press('Escape');
      await page.locator('.dialog-content').nth(1).waitFor({ state: 'detached', timeout: 5000 }).catch(() => {});
      check('payrolls add (picker): Escape closes the picker only, the form stays', await page.locator('.dialog-content').count() === 1 && await dialog.locator('h4').first().innerText() === text('fa', 'payrolls.addTitle'));
      // choosing a party in the picker adds a line for them
      await dialog.getByRole('button', { name: text('fa', 'payrolls.lines.onboardButton'), exact: true }).click();
      await page.locator('h4', { hasText: text('fa', 'payrolls.lines.onboardTitle') }).waitFor({ timeout: 5000 });
      await chooseOption(dialogOf(page), '#partyPickerExisting', { index: 0 });
      await page.locator('.dialog-content').nth(1).waitFor({ state: 'detached', timeout: 8000 });
      check('payrolls add (picker): the chosen party became a second line', await lineRows(dialog).count() === 2);
      const chosen = await lineRows(dialog).nth(1).locator('td').first().locator('button').first().getAttribute('data-value');
      check('payrolls add (picker): the new line carries the party', Boolean(chosen));
      // the empty first line is taken out
      await lineRows(dialog).first().locator('button').last().click();
      check('payrolls add: the empty line is taken out', await lineRows(dialog).count() === 1);
      check('payrolls add: the remaining line is the party\'s', Boolean(await lineRows(dialog).first().locator('td').first().locator('button').first().getAttribute('data-value')));
      await shot('fin-forms-payrolls-lines');
    },
    exists: `SELECT COUNT(*) FROM fin.Payroll WHERE Description = N'PW payroll 1'`,
    fill: async (dialog) => {
      await chooseOption(dialog, '#payrollAccountingEntity', { label: ENTITY_TITLE });
      await waitForOptions(dialog, '#payrollFiscalYear');
      await chooseOption(dialog, '#payrollFiscalYear', { index: 0 });
      await waitForOptions(dialog, '#payrollFiscalPeriod');
      await chooseOption(dialog, '#payrollFiscalPeriod', { index: 0 });
      await chooseOption(dialog, '#payrollFund', { index: 0 });
      await waitForOptions(dialog, '#payrollBuilding');
      await chooseOption(dialog, '#payrollBuilding', { label: 'PW Fin Building' });
      await dialog.locator('#payrollDescription').fill('PW payroll 1');
      const row = lineRows(dialog).first();
      await row.locator('td').nth(1).locator('input').fill('1000000');
      await row.locator('td').nth(2).locator('input').fill('100000');
      await row.locator('td').nth(3).locator('input').fill('50000');
      const totals = latin(await dialog.locator('fieldset').last().innerText()).replace(/٬/g, ',');
      check('payrolls add: the totals of the lines are shown', totals.includes('1,000,000') && totals.includes('100,000') && totals.includes('50,000'), totals.replace(/\s+/g, ' ').slice(-90));
    },
    saved: `SELECT COUNT(*) FROM fin.Payroll WHERE Description = N'PW payroll 1' AND TotalSalary = 1000000 AND TotalInsurance = 100000 AND TotalBonusAccrual = 50000 AND (SELECT COUNT(*) FROM fin.PayrollLine WHERE PayrollId = fin.Payroll.Id) = 1`,
  });
});

// ---------- chargePlans: the add dialog (list page), then the detail page's edit / component / discount dialogs ----------
await stage('chargePlans', async () => {
  const identity = { legend: 'chargePlans.formSections.identity', labels: ['chargePlans.fields.accountingEntity', 'chargePlans.fields.description'] };
  const schedule = { legend: 'chargePlans.formSections.schedule', labels: ['chargePlans.fields.dueDay', 'chargePlans.fields.graceDays', 'chargePlans.fields.roundingUnit'] };
  const lateFee = (...labels) => ({ legend: 'chargePlans.formSections.lateFee', labels: ['chargePlans.fields.lateFeeMode', ...labels, 'chargePlans.fields.lateFeeFund'] });
  const funds = { legend: 'chargePlans.formSections.funds', labels: ['chargePlans.fields.rentIncomeFund', 'chargePlans.fields.fundWarningBalance'] };
  const residents = (...labels) => ({ legend: 'chargePlans.formSections.residents', labels, tiles: ['chargePlans.fields.autoCreateResidentUser'] });

  await documentStage('chargePlans', {
    path: '/fin/charge-plans', first: '#chargePlanAccountingEntity', addUrl: '/ChargePlan/Add', width: 1000,
    sections: [identity, schedule, lateFee(), funds, residents()],
    before: async (dialog) => {
      // a late fee: its rate and cap join the section; resident users: the user group joins
      await chooseOption(dialog, '#chargePlanLateFeeMode', { value: '1' });
      expectSections('chargePlans add (late fee)', await readSections(dialog), [identity, schedule, lateFee('chargePlans.fields.lateFeeRate', 'chargePlans.fields.lateFeeCapPercent'), funds, residents()]);
      await dialog.locator('label.cursor-pointer', { hasText: text('fa', 'chargePlans.fields.autoCreateResidentUser') }).click();
      expectSections('chargePlans add (resident users)', await readSections(dialog), [identity, schedule, lateFee('chargePlans.fields.lateFeeRate', 'chargePlans.fields.lateFeeCapPercent'), funds, residents('chargePlans.fields.residentUserGroup')]);
      await shot('fin-forms-chargePlans-add-all');
    },
  });

  // the add is refused for an entity that has a plan: the alert is pinned and the dialog stays
  await openAdd('/fin/charge-plans', text('fa', 'chargePlans.addButton'), '#chargePlanAccountingEntity');
  {
    const dialog = dialogOf(page);
    await chooseOption(dialog, '#chargePlanAccountingEntity', { label: ENTITY_TITLE });
    for (const id of ['#chargePlanLateFeeFund', '#chargePlanRentIncomeFund']) await chooseOption(dialog, id, { index: 0 });
    const response = await saveDialog('/ChargePlan/Add');
    const alertText = await dialog.locator('.alert').first().innerText({ timeout: 5000 }).catch(() => '');
    check('chargePlans add: a second plan for the entity is refused (or saved)', response.status() > 0, `${response.status()} ${alertText.trim()}`);
    if (!response.ok()) check('chargePlans add (refused): the reason shows in the pinned alert and the dialog stays', Boolean(alertText.trim()) && await dialog.isVisible() && alertText.trim() !== text('fa', 'chargePlans.errors.unknown'), alertText.trim());
    await closeDialog();
  }

  // the detail page: edit the plan
  await page.goto(`${BASE_URL}/fin/charge-plans`, { waitUntil: 'commit' });
  await rowOf(ENTITY_TITLE).waitFor({ timeout: 20000 });
  await rowOf(ENTITY_TITLE).click();
  await page.getByRole('button', { name: text('fa', 'chargePlans.editTitle'), exact: true }).waitFor({ timeout: 15000 });
  await page.getByRole('button', { name: text('fa', 'chargePlans.editTitle'), exact: true }).click();
  await dialogOf(page).locator('#chargePlanAccountingEntity').waitFor();
  await page.waitForTimeout(500);
  {
    const dialog = dialogOf(page);
    const frame = await readFrame(page);
    check('chargePlans edit: the heading names the plan\'s entity', frame.title.includes(text('fa', 'chargePlans.editTitle')) && frame.title.includes(ENTITY_TITLE), frame.title);
    expectSections('chargePlans edit', await readSections(dialog), [identity, schedule, lateFee('chargePlans.fields.lateFeeRate', 'chargePlans.fields.lateFeeCapPercent'), funds, residents()]);
    check('chargePlans edit: the entity cannot be changed', await dialog.locator('#chargePlanAccountingEntity').isDisabled());
    check('chargePlans edit: the saved due day is shown', await dialog.locator('#chargePlanDueDay').inputValue() === '10');
    await dialog.locator('#chargePlanDescription').fill('PW plan edited');
    const response = await saveDialog('/ChargePlan/Update');
    check('chargePlans edit: saved', response.ok(), String(response.status()));
    await dialog.waitFor({ state: 'detached', timeout: 10000 });
    check('chargePlans edit: the description is saved', sqlCount(`SELECT COUNT(*) FROM fin.ChargePlan WHERE AccountingEntityId = '${entityId()}' AND Description = N'PW plan edited'`) === 1);
  }

  // add a component
  const componentIdentity = { legend: 'chargePlans.components.formSections.identity', labels: ['chargePlans.components.fields.title', 'chargePlans.components.fields.sortOrder'], tiles: ['chargePlans.components.fields.isActive'] };
  const componentTarget = (...labels) => ({ legend: 'chargePlans.components.formSections.target', labels: ['chargePlans.components.fields.targetKind', ...labels, 'chargePlans.components.fields.building'] });
  const componentValidity = { legend: 'chargePlans.components.formSections.validity', labels: ['chargePlans.components.fields.validFrom', 'chargePlans.components.fields.validTo'] };
  const componentCalculation = (...labels) => ({ legend: 'chargePlans.components.formSections.calculation', labels: ['chargePlans.components.fields.modelKind', ...labels, 'chargePlans.components.fields.splitMethod', 'chargePlans.components.fields.payerKind'] });
  const componentAccounting = { legend: 'chargePlans.components.formSections.accounting', labels: ['chargePlans.components.fields.costCategory', 'chargePlans.components.fields.fund'] };
  const componentNotes = { legend: 'chargePlans.components.formSections.notes', labels: ['chargePlans.components.fields.description'] };
  const addComponentButton = page.getByRole('button', { name: text('fa', 'chargePlans.components.addButton'), exact: true });
  await addComponentButton.click();
  await dialogOf(page).locator('#chargeComponentTitle').waitFor();
  await page.waitForTimeout(500);
  {
    const dialog = dialogOf(page);
    check('chargeComponents add: heading', (await readFrame(page)).title === text('fa', 'chargePlans.components.addTitle'));
    const base = [componentIdentity, componentTarget(), componentValidity, componentCalculation('chargePlans.components.fields.amount'), componentAccounting, componentNotes];
    expectSections('chargeComponents add', await readSections(dialog), base);
    await expectFrame('chargeComponents add', { scrolls: false });
    check('chargeComponents add: the dialog is 1000 wide', (await readFrame(page)).dialog.width === 1000);
    await shot('fin-forms-chargeComponent-add');
    await expectNoSave('chargeComponents add', '/ChargeComponent/Add');
    // a space target adds the space type; a model other than «fixed» takes the amount away
    await chooseOption(dialog, '#chargeComponentTargetKind', { value: '2' });
    expectSections('chargeComponents add (space target)', await readSections(dialog), [componentIdentity, componentTarget('chargePlans.components.fields.spaceType'), componentValidity, componentCalculation('chargePlans.components.fields.amount'), componentAccounting, componentNotes]);
    await chooseOption(dialog, '#chargeComponentTargetKind', { value: '1' });
    await chooseOption(dialog, '#chargeComponentModelKind', { value: '2' });
    expectSections('chargeComponents add (other model)', await readSections(dialog), [componentIdentity, componentTarget(), componentValidity, componentCalculation(), componentAccounting, componentNotes]);
    await chooseOption(dialog, '#chargeComponentModelKind', { value: '1' });
    if (sqlCount(`SELECT COUNT(*) FROM fin.ChargeComponent WHERE Title = N'PW Component A'`) === 0) {
      await dialog.locator('#chargeComponentTitle').fill('PW Component A');
      await dialog.locator('#chargeComponentSortOrder').fill('9');
      await dialog.locator('#chargeComponentAmount').fill('120000');
      await chooseOption(dialog, '#chargeComponentCostCategory', { index: 0 });
      await chooseOption(dialog, '#chargeComponentFund', { index: 0 });
      await dialog.locator('#chargeComponentDescription').fill('PW component note');
      const response = await saveDialog('/ChargeComponent/Add');
      check('chargeComponents add: saved', response.ok(), `${response.status()}${response.ok() ? '' : ` — ${await dialog.locator('.alert').first().innerText().catch(() => '')}`}`);
      await dialog.waitFor({ state: 'detached', timeout: 10000 }).catch(() => {});
      check('chargeComponents add: it is in the DB with its amount and note', sqlCount(`SELECT COUNT(*) FROM fin.ChargeComponent WHERE Title = N'PW Component A' AND Amount = 120000 AND Description = N'PW component note' AND SortOrder = 9`) === 1);
    } else {
      await closeDialog();
      console.log('  («PW Component A» exists already: the add is not repeated)');
    }
  }

  // edit the component: the row is on the detail page, its pencil opens the same dialog
  await page.waitForTimeout(800);
  {
    const row = rowOf('PW Component A');
    await row.waitFor({ timeout: 10000 });
    const buttons = row.locator('td').last().locator('button');
    await buttons.nth(await buttons.count() - 2).click();
    await dialogOf(page).locator('#chargeComponentTitle').waitFor();
    await page.waitForTimeout(500);
    const dialog = dialogOf(page);
    const frame = await readFrame(page);
    check('chargeComponents edit: the heading is the edit heading', frame.title.includes(text('fa', 'chargePlans.components.editTitle')), frame.title);
    const shownAmount = await dialog.locator('#chargeComponentAmount').inputValue();
    const savedAmount = plainMoney(shownAmount);
    check('chargeComponents edit: the amount is grouped by thousands', shownAmount === groupedMoney(savedAmount), shownAmount);
    check('chargeComponents edit: the saved values are shown', await dialog.locator('#chargeComponentTitle').inputValue() === 'PW Component A' && ['120000', '130000'].includes(savedAmount) && await dialog.locator('#chargeComponentDescription').inputValue() === 'PW component note', savedAmount);
    const nextAmount = savedAmount === '120000' ? '130000' : '120000';
    await dialog.locator('#chargeComponentAmount').fill(nextAmount);
    const response = await saveDialog('/ChargeComponent/Update');
    check('chargeComponents edit: saved', response.ok(), String(response.status()));
    await dialog.waitFor({ state: 'detached', timeout: 10000 });
    check('chargeComponents edit: the new amount is saved and the note is kept', sqlCount(`SELECT COUNT(*) FROM fin.ChargeComponent WHERE Title = N'PW Component A' AND Amount = ${nextAmount} AND Description = N'PW component note'`) === 1);
  }

  // add a discount for a unit
  const discountTarget = (field) => ({ legend: 'chargePlans.discounts.formSections.target', labels: ['chargePlans.discounts.fields.building', 'chargePlans.discounts.fields.targetType', field] });
  const discountSection = { legend: 'chargePlans.discounts.formSections.discount', labels: ['chargePlans.discounts.fields.coefficient', 'chargePlans.discounts.fields.reason', 'chargePlans.discounts.fields.validFrom', 'chargePlans.discounts.fields.validTo'] };
  await page.getByRole('button', { name: text('fa', 'chargePlans.discounts.addButton'), exact: true }).click();
  await dialogOf(page).locator('#chargeDiscountBuilding').waitFor();
  await page.waitForTimeout(500);
  {
    const dialog = dialogOf(page);
    check('chargeDiscounts add: heading', (await readFrame(page)).title === text('fa', 'chargePlans.discounts.addTitle'));
    expectSections('chargeDiscounts add', await readSections(dialog), [discountTarget('chargePlans.discounts.fields.buildingUnit'), discountSection]);
    await expectFrame('chargeDiscounts add', { scrolls: false });
    await shot('fin-forms-chargeDiscount-add');
    await dialog.locator('label', { hasText: text('fa', 'chargePlans.discounts.targetTypes.space') }).click();
    expectSections('chargeDiscounts add (space)', await readSections(dialog), [discountTarget('chargePlans.discounts.fields.buildingSpace'), discountSection]);
    await dialog.locator('label', { hasText: text('fa', 'chargePlans.discounts.targetTypes.unit') }).click();
    await expectNoSave('chargeDiscounts add', '/ChargeDiscount/Add');
    if (sqlCount(`SELECT COUNT(*) FROM fin.ChargeDiscount WHERE Reason = N'PW discount reason'`) === 0) {
      await waitForOptions(dialog, '#chargeDiscountBuilding');
      await chooseOption(dialog, '#chargeDiscountBuilding', { label: 'PW Fin Building' });
      await waitForOptions(dialog, '#chargeDiscountUnit');
      await chooseOption(dialog, '#chargeDiscountUnit', { label: '9412' });
      await dialog.locator('#chargeDiscountCoefficient').fill('0.9');
      await dialog.locator('#chargeDiscountReason').fill('PW discount reason');
      const response = await saveDialog('/ChargeDiscount/Add');
      check('chargeDiscounts add: saved', response.ok(), `${response.status()}${response.ok() ? '' : ` — ${await dialog.locator('.alert').first().innerText().catch(() => '')}`}`);
      await dialog.waitFor({ state: 'detached', timeout: 10000 }).catch(() => {});
      check('chargeDiscounts add: it is in the DB for the unit', sqlCount(`SELECT COUNT(*) FROM fin.ChargeDiscount WHERE Reason = N'PW discount reason' AND Coefficient = 0.9 AND BuildingUnitId IS NOT NULL`) === 1);
    } else {
      await closeDialog();
      console.log('  («PW discount reason» exists already: the add is not repeated)');
    }
  }
});

// ---------- buildingDeposits: add / edit dialogs (list page), the movement dialog (detail page) ----------
await stage('buildingDeposits', async () => {
  const identity = (...labels) => ({ legend: 'buildingDeposits.formSections.identity', labels });
  const addLabels = ['buildingDeposits.fields.accountingEntity', 'buildingDeposits.fields.depositKind', 'buildingDeposits.fields.title', 'party.fieldLabel', 'buildingDeposits.fields.description'];
  const editLabels = ['buildingDeposits.fields.accountingEntity', 'buildingDeposits.fields.depositKind', 'buildingDeposits.fields.title', 'buildingDeposits.fields.party', 'buildingDeposits.fields.description'];
  const target = (...labels) => ({ legend: 'buildingDeposits.formSections.target', labels });

  await documentStage('buildingDeposits', {
    path: '/fin/building-deposits', first: '#buildingDepositAccountingEntity', addUrl: '/BuildingDeposit/Add', width: 1000,
    sections: [identity(...addLabels), target('buildingDeposits.fields.building')],
    before: async (dialog) => {
      check('buildingDeposits add: the building waits for the entity', await dialog.locator('#buildingDepositBuilding').isDisabled());
      await chooseOption(dialog, '#buildingDepositAccountingEntity', { label: ENTITY_TITLE });
      await waitForOptions(dialog, '#buildingDepositBuilding');
      await chooseOption(dialog, '#buildingDepositBuilding', { label: 'PW Fin Building' });
      await dialog.locator('#buildingDepositUnit').waitFor({ timeout: 5000 });
      expectSections('buildingDeposits add (building chosen)', await readSections(dialog), [identity(...addLabels), target('buildingDeposits.fields.building', 'buildingDeposits.fields.targetType', 'buildingDeposits.fields.buildingUnit')]);
      await dialog.locator('label:has(input[type=radio])', { hasText: text('fa', 'buildingDeposits.targetTypes.space') }).click();
      expectSections('buildingDeposits add (space)', await readSections(dialog), [identity(...addLabels), target('buildingDeposits.fields.building', 'buildingDeposits.fields.targetType', 'buildingDeposits.fields.buildingSpace')]);
      await dialog.locator('label:has(input[type=radio])', { hasText: text('fa', 'buildingDeposits.targetTypes.unit') }).click();
      await shot('fin-forms-buildingDeposits-add-target');
    },
    exists: `SELECT COUNT(*) FROM fin.BuildingDeposit WHERE Title = N'PW Deposit 1'`,
    fill: async (dialog) => {
      await dialog.locator('#buildingDepositTitle').fill('PW Deposit 1');
      await chooseOption(dialog, '#partyPickerExisting', { index: 0 });
      await waitForOptions(dialog, '#buildingDepositUnit');
      await chooseOption(dialog, '#buildingDepositUnit', { label: '9411' });
      await dialog.locator('#buildingDepositDescription').fill('PW deposit description');
    },
    saved: `SELECT COUNT(*) FROM fin.BuildingDeposit WHERE Title = N'PW Deposit 1' AND BuildingUnitId IS NOT NULL AND PartyId IS NOT NULL AND Description = N'PW deposit description' AND DepositKind = 1`,
  });

  // the detail page: a movement of the deposit
  await page.goto(`${BASE_URL}/fin/building-deposits`, { waitUntil: 'commit' });
  await rowOf('PW Deposit 1').waitFor({ timeout: 20000 });
  await rowOf('PW Deposit 1').click();
  const addMovement = page.getByRole('button', { name: text('fa', 'buildingDeposits.movements.addButton'), exact: true });
  await addMovement.waitFor({ timeout: 15000 });
  await addMovement.click();
  await dialogOf(page).locator('#buildingDepositMovementKind').waitFor();
  await page.waitForTimeout(500);
  const movementSection = { legend: 'buildingDeposits.movements.formSections.movement', labels: ['buildingDeposits.movements.fields.movementKind', 'buildingDeposits.movements.fields.documentDate', 'buildingDeposits.movements.fields.description'] };
  const paymentSection = (...labels) => ({ legend: 'buildingDeposits.movements.formSections.payment', labels });
  const settlementsSection = { legend: 'buildingDeposits.movements.settlements.title', headers: ['receivableTitle', 'openAmount', 'allocateAmount'].map((key) => `buildingDeposits.movements.settlements.${key}`) };
  {
    const dialog = dialogOf(page);
    check('buildingDeposits movement: heading', (await readFrame(page)).title === text('fa', 'buildingDeposits.movements.addTitle'));
    expectSections('buildingDeposits movement (receive)', await readSections(dialog), [movementSection, paymentSection('buildingDeposits.movements.fields.cashAccount', 'buildingDeposits.movements.fields.amount')]);
    const frame = await expectFrame('buildingDeposits movement', { scrolls: false });
    check('buildingDeposits movement: the dialog is 720 wide', frame.dialog.width === 720, String(frame.dialog.width));
    await shot('fin-forms-buildingDeposits-movement');
    await expectNoSave('buildingDeposits movement', '/BuildingDeposit/MovementAdd');
    // forfeit: a fund instead of the account
    await chooseOption(dialog, '#buildingDepositMovementKind', { value: '3' });
    expectSections('buildingDeposits movement (forfeit)', await readSections(dialog), [movementSection, paymentSection('buildingDeposits.movements.fields.fund', 'buildingDeposits.movements.fields.amount')]);
    // settle with charges: the open receivables table between the movement and the payment sections, the amount follows the total
    await chooseOption(dialog, '#buildingDepositMovementKind', { value: '4' });
    await dialog.locator('fieldset', { has: page.locator('legend', { hasText: text('fa', 'buildingDeposits.movements.settlements.title') }) }).waitFor({ timeout: 5000 });
    expectSections('buildingDeposits movement (settle)', await readSections(dialog), [movementSection, settlementsSection, paymentSection('buildingDeposits.movements.fields.amount')]);
    check('buildingDeposits movement (settle): the amount follows the allocated total, it is not typed', await dialog.locator('#buildingDepositMovementAmount').isDisabled());
    await shot('fin-forms-buildingDeposits-movement-settle');
    await chooseOption(dialog, '#buildingDepositMovementKind', { value: '1' });
    if (sqlCount(`SELECT COUNT(*) FROM fin.BuildingDepositMovement WHERE Description = N'PW movement 1'`) === 0) {
      await waitForOptions(dialog, '#buildingDepositMovementCashAccount');
      await chooseOption(dialog, '#buildingDepositMovementCashAccount', { label: 'PW Fin Bank' });
      await dialog.locator('#buildingDepositMovementAmount').fill('500000');
      await dialog.locator('#buildingDepositMovementDescription').fill('PW movement 1');
      const response = await saveDialog('/BuildingDeposit/MovementAdd');
      check('buildingDeposits movement (receive): saved', response.ok(), `${response.status()}${response.ok() ? '' : ` — ${await dialog.locator('.alert').first().innerText().catch(() => '')}`}`);
      await dialog.waitFor({ state: 'detached', timeout: 10000 }).catch(() => {});
      check('buildingDeposits movement (receive): it is in the DB', sqlCount(`SELECT COUNT(*) FROM fin.BuildingDepositMovement WHERE Description = N'PW movement 1' AND MovementKind = 1 AND Amount = 500000 AND CashAccountId IS NOT NULL`) === 1);
    } else {
      await closeDialog();
      console.log('  («PW movement 1» exists already: the add is not repeated)');
    }
  }

  // settle part of the party's open charges from the deposit
  if (sqlCount(`SELECT COUNT(*) FROM fin.BuildingDepositMovement WHERE Description = N'PW movement 2'`) === 0
    && sqlCount(`SELECT COUNT(*) FROM fin.BuildingDepositMovement WHERE Description = N'PW movement 1'`) === 1) {
    await ensureServiceBilling('PW service billing 4', 600000);
    await page.waitForTimeout(800);
    await addMovement.click();
    await dialogOf(page).locator('#buildingDepositMovementKind').waitFor();
    const dialog = dialogOf(page);
    await chooseOption(dialog, '#buildingDepositMovementKind', { value: '4' });
    const receivableRows = dialog.locator('fieldset table tbody tr');
    await receivableRows.first().waitFor({ timeout: 8000 });
    const openAmounts = (await receivableRows.locator('td:nth-child(2)').allInnerTexts()).map((value) => Number(latin(value).replace(/\D/g, '')));
    const settleRow = openAmounts.findIndex((value) => value >= 200000);
    check('buildingDeposits movement (settle): an open receivable of the party is listed', settleRow >= 0, openAmounts.join(' | '));
    await receivableRows.nth(Math.max(settleRow, 0)).locator('input').fill('200000');
    check('buildingDeposits movement (settle): the amount shows the allocated total', latin(await dialog.locator('#buildingDepositMovementAmount').inputValue()).replace(/[,٬]/g, '') === '200000', await dialog.locator('#buildingDepositMovementAmount').inputValue());
    await dialog.locator('#buildingDepositMovementDescription').fill('PW movement 2');
    const response = await saveDialog('/BuildingDeposit/MovementAdd');
    check('buildingDeposits movement (settle): saved', response.ok(), `${response.status()}${response.ok() ? '' : ` — ${await dialog.locator('.alert').first().innerText().catch(() => '')}`}`);
    await dialog.waitFor({ state: 'detached', timeout: 10000 }).catch(() => {});
    check('buildingDeposits movement (settle): the movement settles the charge in the DB',
      sqlCount(`SELECT COUNT(*) FROM fin.BuildingDepositMovement WHERE Description = N'PW movement 2' AND MovementKind = 4 AND Amount = 200000`) === 1);
    if (await dialogOf(page).count()) await closeDialog();
  } else {
    console.log('  («PW movement 2» exists already (or movement 1 is missing): the settle is not repeated)');
  }

  // edit: the record is read by id, the party and the target show with a button to change them
  await page.goto(`${BASE_URL}/fin/building-deposits`, { waitUntil: 'commit' });
  await editRow('PW Deposit 1', '#buildingDepositTitle');
  const savedDescription = sql(`SELECT Description FROM fin.BuildingDeposit WHERE Title = N'PW Deposit 1'`);
  {
    const dialog = dialogOf(page);
    const frame = await readFrame(page);
    check('buildingDeposits edit: the heading names the deposit', frame.title.includes(text('fa', 'buildingDeposits.editTitle')) && frame.title.includes('PW Deposit 1'), frame.title);
    expectSections('buildingDeposits edit', await readSections(dialog), [identity(...editLabels), target('buildingDeposits.fields.target')]);
    check('buildingDeposits edit: the entity is shown and cannot be changed', await dialog.locator('#buildingDepositAccountingEntity').inputValue() === ENTITY_TITLE && await dialog.locator('#buildingDepositAccountingEntity').isDisabled());
    check('buildingDeposits edit: the saved description is shown', await dialog.locator('#buildingDepositDescription').inputValue() === savedDescription, `${await dialog.locator('#buildingDepositDescription').inputValue()} / ${savedDescription}`);
    const identitySection = sectionOf(dialog, text('fa', 'buildingDeposits.formSections.identity'));
    const targetSection = sectionOf(dialog, text('fa', 'buildingDeposits.formSections.target'));
    check('buildingDeposits edit: the party and the target are shown, each with its own change button',
      (await dialog.locator('#buildingDepositPartyDisplay').inputValue()).length > 0 && (await dialog.locator('#buildingDepositTargetDisplay').inputValue()).includes('9411')
      && await identitySection.getByRole('button', { name: text('fa', 'buildingDeposits.changeParty'), exact: true }).count() === 1
      && await targetSection.getByRole('button', { name: text('fa', 'buildingDeposits.changeTarget'), exact: true }).count() === 1,
      `${await dialog.locator('#buildingDepositPartyDisplay').inputValue()} | ${await dialog.locator('#buildingDepositTargetDisplay').inputValue()}`);
    await targetSection.getByRole('button', { name: text('fa', 'buildingDeposits.changeTarget'), exact: true }).click();
    await dialog.locator('#buildingDepositBuilding').waitFor();
    check('buildingDeposits edit: the target button opens the building field in the same section', (await readSections(dialog)).sections[1].labels.includes(text('fa', 'buildingDeposits.fields.building')));
    await closeDialog();
  }

  // the description can always be changed: the party and the unit are kept
  await editRow('PW Deposit 1', '#buildingDepositTitle');
  {
    const dialog = dialogOf(page);
    const nextDescription = savedDescription === 'PW deposit edited' ? 'PW deposit edited again' : 'PW deposit edited';
    await dialog.locator('#buildingDepositDescription').fill(nextDescription);
    const response = await saveDialog('/BuildingDeposit/Update');
    check('buildingDeposits edit: saved', response.ok(), String(response.status()));
    await dialog.waitFor({ state: 'detached', timeout: 10000 });
    check('buildingDeposits edit: the description changed, the party and the unit are kept',
      sqlCount(`SELECT COUNT(*) FROM fin.BuildingDeposit WHERE Title = N'PW Deposit 1' AND Description = N'${nextDescription}' AND BuildingUnitId IS NOT NULL AND PartyId IS NOT NULL`) === 1);
  }

  // once the deposit has a movement its kind (and its unit / space) is locked: the backend refuses and the reason shows in the pinned alert
  if (sqlCount(`SELECT COUNT(*) FROM fin.BuildingDepositMovement m JOIN fin.BuildingDeposit d ON d.Id = m.BuildingDepositId WHERE d.Title = N'PW Deposit 1'`) > 0) {
    await editRow('PW Deposit 1', '#buildingDepositTitle');
    const dialog = dialogOf(page);
    await chooseOption(dialog, '#buildingDepositKind', { value: '2' });
    const response = await saveDialog('/BuildingDeposit/Update');
    const alert = dialog.locator('.alert').first();
    await alert.waitFor({ timeout: 5000 });
    const refusal = text('fa', 'buildingDeposits.errors.can-not-change-after-movements');
    check(`buildingDeposits edit: changing the kind of a deposit with movements is refused with «${refusal}» in the pinned alert`,
      !response.ok() && (await alert.innerText()).trim() === refusal && await dialog.isVisible(), `${response.status()} ${(await alert.innerText()).trim()}`);
    check('buildingDeposits edit: the kind is unchanged in the DB', sqlCount(`SELECT COUNT(*) FROM fin.BuildingDeposit WHERE Title = N'PW Deposit 1' AND DepositKind = 1`) === 1);
    await shot('fin-forms-buildingDeposits-edit-refused');
    await closeDialog();
  } else {
    console.log('  (the deposit has no movement: the locked-kind refusal is not exercised)');
  }
});

// ---------- lateFeeRuns / chargeIssues: forms whose save waits for a preview ----------
/** Today's date in the Solar Hijri calendar as the date fields take it (yyyy/MM/dd). */
function todayJalali() {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US-u-ca-persian-nu-latn', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Asia/Tehran' })
    .formatToParts(new Date()).map((part) => [part.type, part.value]));
  return `${parts.year}/${parts.month}/${parts.day}`;
}
const submitOpacityOf = (dialog) => dialog.locator('button[type=submit]').evaluate((button) => Number(getComputedStyle(button).opacity));

await stage('lateFeeRuns', async () => {
  const runSection = { legend: 'lateFeeRuns.formSections.run', labels: ['lateFeeRuns.fields.accountingEntity', 'lateFeeRuns.fields.documentDate', 'lateFeeRuns.fields.description'] };
  const previewSection = { legend: 'lateFeeRuns.preview.title' };
  // «{{count}} دیرکرد به مبلغ کل {{total}}»: the words between the two numbers tell the summary is on the page
  const summaryMark = text('fa', 'lateFeeRuns.preview.summary').split('{{count}}')[1].split('{{total}}')[0].trim();
  const previewText = (dialog) => sectionOf(dialog, text('fa', 'lateFeeRuns.preview.title')).innerText();
  await documentStage('lateFeeRuns', {
    path: '/fin/late-fee-runs', first: '#lateFeeRunAccountingEntity', addUrl: '/LateFeeRun/Add', width: 640,
    sections: [runSection, previewSection],
    before: async (dialog) => {
      const previewButton = dialog.getByRole('button', { name: text('fa', 'lateFeeRuns.previewButton'), exact: true });
      check('lateFeeRuns add: the save button is faded until a preview is made', await submitOpacityOf(dialog) < 1, String(await submitOpacityOf(dialog)));
      check('lateFeeRuns add: the date starts empty', (await dialog.locator('#lateFeeRunDocumentDate').inputValue()) === '');
      check('lateFeeRuns add: the preview button is faded while the entity and the date are missing', await previewButton.evaluate((button) => Number(getComputedStyle(button).opacity)) < 1);
      let previewRequests = 0;
      const spy = (request) => { if (request.url().includes('/LateFeeRun/Preview')) previewRequests += 1; };
      page.on('request', spy);
      await previewButton.click();
      await page.waitForTimeout(500);
      check('lateFeeRuns add: the faded preview button sends nothing', previewRequests === 0, String(previewRequests));
      await chooseOption(dialog, '#lateFeeRunAccountingEntity', { label: ENTITY_TITLE });
      check('lateFeeRuns add: the preview button stays faded until the date is chosen too', await previewButton.evaluate((button) => Number(getComputedStyle(button).opacity)) < 1);
      await dialog.locator('#lateFeeRunDocumentDate').fill(todayJalali());
      check('lateFeeRuns add: the preview button is solid with the entity and the date', await previewButton.evaluate((button) => Number(getComputedStyle(button).opacity)) === 1);
      const previewed = page.waitForResponse((response) => response.url().includes('/LateFeeRun/Preview'), { timeout: 15000 });
      await previewButton.click();
      const response = await previewed;
      page.off('request', spy);
      check('lateFeeRuns add: the preview is answered', response.ok(), String(response.status()));
      await page.waitForTimeout(500);
      check('lateFeeRuns add: the preview summary shows in the preview section', (await previewText(dialog)).includes(summaryMark), (await previewText(dialog)).replace(/\s+/g, ' '));
      check('lateFeeRuns add: the save button is solid after the preview', await submitOpacityOf(dialog) === 1, String(await submitOpacityOf(dialog)));
      await shot('fin-forms-lateFeeRuns-previewed');
      // a changed field makes the preview stale: it is dropped and the save button fades again
      await dialog.locator('#lateFeeRunDescription').fill('PW late fee run 1');
      check('lateFeeRuns add: changing a field drops the preview and fades the save button again',
        await submitOpacityOf(dialog) < 1 && !(await previewText(dialog)).includes(summaryMark));
      const previewedAgain = page.waitForResponse((again) => again.url().includes('/LateFeeRun/Preview'), { timeout: 15000 });
      await previewButton.click();
      await previewedAgain;
      await page.waitForTimeout(500);
      check('lateFeeRuns add: previewed again', await submitOpacityOf(dialog) === 1);
      // the save: a run is posted when something is late, else the backend refuses and the reason shows in the pinned alert
      const saved = page.waitForResponse((answer) => answer.url().includes('/LateFeeRun/Add') && answer.request().method() !== 'GET', { timeout: 20000 });
      await dialog.locator('button[type=submit]').click();
      const answer = await saved;
      if (answer.ok()) {
        await dialog.waitFor({ state: 'detached', timeout: 10000 });
        check('lateFeeRuns add: the run is saved', sqlCount(`SELECT COUNT(*) FROM fin.LateFeeRun WHERE Description = N'PW late fee run 1'`) >= 1);
      } else {
        const alert = dialog.locator('.alert').first();
        await alert.waitFor({ timeout: 5000 });
        const alertText = (await alert.innerText()).trim();
        const nothingLate = text('fa', 'lateFeeRuns.errors.nothing-to-calculate');
        check('lateFeeRuns add: nothing is late, so the refusal «' + nothingLate + '» shows in the pinned alert and the dialog stays',
          alertText === nothingLate && await dialog.isVisible(), `${answer.status()} ${alertText}`);
        const frame = await readFrame(page);
        const alertBox = await alert.boundingBox();
        check('lateFeeRuns add: the alert is pinned above the sections', alertBox !== null && alertBox.y + alertBox.height <= frame.scroller.top + 2, `alert ends ${alertBox && Math.round(alertBox.y + alertBox.height)}, sections start ${frame.scroller.top}`);
        await shot('fin-forms-lateFeeRuns-refused');
        check('lateFeeRuns add: nothing was saved', sqlCount(`SELECT COUNT(*) FROM fin.LateFeeRun`) === 0 || sqlCount(`SELECT COUNT(*) FROM fin.LateFeeRun WHERE Description = N'PW late fee run 1'`) === 0);
        await closeDialog();
      }
    },
  });
});

/** Titles of the PW entity's fiscal months in month order, read through the API (the backend answers in no order). */
async function fiscalPeriodTitles() {
  const yearId = idOf(`SELECT TOP 1 CAST(Id AS char(36)) FROM fin.FiscalYear WHERE AccountingEntityId = '${entityId()}'`);
  const periods = await api('/api/fin/FiscalPeriod/Search', token, { filter: { fiscalYearIds: [yearId] } });
  return [...periods].sort((a, b) => a.periodNumber - b.periodNumber).map((period) => period.title);
}

await stage('chargeIssues', async () => {
  const documentSection = { legend: 'chargeIssues.formSections.document', labels: ['chargeIssues.fields.accountingEntity', 'chargeIssues.fields.documentDate', 'chargeIssues.fields.description'] };
  const periodSection = { legend: 'chargeIssues.formSections.period', labels: ['chargeIssues.fields.fiscalYear', 'chargeIssues.fields.fiscalPeriod'] };
  const optionsSection = { legend: 'chargeIssues.formSections.options', tiles: ['chargeIssues.fields.excludeRent', 'chargeIssues.fields.runLateFee'] };
  const previewSection = { legend: 'chargeIssues.preview.title' };
  const previewButtonOf = (dialog) => dialog.getByRole('button', { name: text('fa', 'chargeIssues.previewButton'), exact: true });
  await documentStage('chargeIssues', {
    path: '/fin/charge-issues', first: '#chargeIssueAccountingEntity', addUrl: '/ChargeIssue/Add', width: 900,
    sections: [documentSection, periodSection, optionsSection, previewSection],
    before: async (dialog) => {
      check('chargeIssues add: the save button is faded until a preview is made', await submitOpacityOf(dialog) < 1, String(await submitOpacityOf(dialog)));
      await chooseOption(dialog, '#chargeIssueAccountingEntity', { label: ENTITY_TITLE });
      await waitForOptions(dialog, '#chargeIssueFiscalYear');
      await chooseOption(dialog, '#chargeIssueFiscalYear', { index: 0 });
      await waitForOptions(dialog, '#chargeIssueFiscalPeriod');
      // the period that holds today: periods that started before today, counted from the DB
      const started = sqlCount(`SELECT COUNT(*) FROM fin.FiscalPeriod WHERE FiscalYearId = (SELECT TOP 1 Id FROM fin.FiscalYear WHERE AccountingEntityId = '${entityId()}') AND StartDate <= CAST(GETDATE() AS date)`);
      await chooseOption(dialog, '#chargeIssueFiscalPeriod', { index: Math.max(0, started - 1) });
      const monthTitles = await fiscalPeriodTitles();
      check('chargeIssues add: the month that holds today is the one chosen from the list', await selectedLabel(dialog, '#chargeIssueFiscalPeriod') === monthTitles[started - 1], `${await selectedLabel(dialog, '#chargeIssueFiscalPeriod')} ≠ ${monthTitles[started - 1]}`);
      const previewed = page.waitForResponse((response) => response.url().includes('/ChargeIssue/Preview'), { timeout: 15000 });
      await previewButtonOf(dialog).click();
      const response = await previewed;
      check('chargeIssues add: the preview is answered', response.ok(), `${response.status()}`);
      await page.waitForTimeout(600);
      const previewText = await dialog.locator('fieldset').last().innerText();
      check('chargeIssues add: the preview shows the due date, the total and the receivables',
        [text('fa', 'chargeIssues.fields.dueDate'), text('fa', 'chargeIssues.fields.totalAmount'), text('fa', 'chargeIssues.preview.receivables')].every((label) => previewText.includes(label)), previewText.replace(/\s+/g, ' ').slice(0, 120));
      check('chargeIssues add: the save button is solid after the preview', await submitOpacityOf(dialog) === 1, String(await submitOpacityOf(dialog)));
      await shot('fin-forms-chargeIssues-previewed');
      // an option changes the plan: the preview is dropped and the save button fades again
      await dialog.locator('label.cursor-pointer', { hasText: text('fa', 'chargeIssues.fields.runLateFee') }).click();
      check('chargeIssues add: ticking an option drops the preview and fades the save button', await submitOpacityOf(dialog) < 1 && !(await dialog.locator('fieldset').last().innerText()).includes(text('fa', 'chargeIssues.preview.receivables')));
      const previewedWithLateFees = page.waitForResponse((again) => again.url().includes('/ChargeIssue/Preview'), { timeout: 15000 });
      await previewButtonOf(dialog).click();
      await previewedWithLateFees;
      await page.waitForTimeout(600);
      check('chargeIssues add (late fees ticked): the late fees column joins the preview', (await dialog.locator('fieldset').last().innerText()).includes(text('fa', 'chargeIssues.preview.lateFees')));
      await dialog.locator('label.cursor-pointer', { hasText: text('fa', 'chargeIssues.fields.runLateFee') }).click();
      await dialog.locator('#chargeIssueDescription').fill('PW charge issue 1');
      const previewedAgain = page.waitForResponse((again) => again.url().includes('/ChargeIssue/Preview'), { timeout: 15000 });
      await previewButtonOf(dialog).click();
      await previewedAgain;
      await page.waitForTimeout(600);
      check('chargeIssues add: previewed again', await submitOpacityOf(dialog) === 1);
      if (sqlCount(`SELECT COUNT(*) FROM fin.ChargeIssue WHERE Description = N'PW charge issue 1'`) > 0) {
        console.log('  («PW charge issue 1» exists already: the issue is not repeated)');
        await closeDialog();
        return;
      }
      const saved = page.waitForResponse((answer) => answer.url().includes('/ChargeIssue/Add') && answer.request().method() !== 'GET', { timeout: 20000 });
      await dialog.locator('button[type=submit]').click();
      const answer = await saved;
      const alertText = answer.ok() ? '' : await dialog.locator('.alert').first().innerText({ timeout: 5000 }).catch(() => '');
      if (answer.ok()) {
        await dialog.waitFor({ state: 'detached', timeout: 10000 });
        check('chargeIssues add: the issue is saved', sqlCount(`SELECT COUNT(*) FROM fin.ChargeIssue WHERE Description = N'PW charge issue 1'`) === 1);
      } else {
        check('chargeIssues add: a refused issue shows the reason in the pinned alert and the dialog stays', Boolean(alertText.trim()) && await dialog.isVisible() && alertText.trim() !== text('fa', 'chargeIssues.errors.unknown'), `${answer.status()} ${alertText.trim()}`);
        await closeDialog();
      }
    },
  });
});

// ---------- periodOrder: the months of a fiscal year are listed first month to last (the backend answers in no order) ----------
await stage('periodOrder', async () => {
  const titles = await fiscalPeriodTitles();
  check('periodOrder: the year has twelve months', titles.length === 12, String(titles.length));
  const dialogs = [
    { key: 'chargeIssues', path: '/fin/charge-issues', entity: '#chargeIssueAccountingEntity', year: '#chargeIssueFiscalYear', period: '#chargeIssueFiscalPeriod' },
    { key: 'payrolls', path: '/fin/payrolls', entity: '#payrollAccountingEntity', year: '#payrollFiscalYear', period: '#payrollFiscalPeriod' },
  ];
  for (const { key, path, entity, year, period } of dialogs) {
    await openAdd(path, text('fa', `${key}.addButton`), entity);
    const dialog = dialogOf(page);
    await chooseOption(dialog, entity, { label: ENTITY_TITLE });
    await waitForOptions(dialog, year);
    await chooseOption(dialog, year, { index: 0 });
    await waitForOptions(dialog, period, 12);
    const listed = await optionTexts(dialog, period);
    check(`${key} add: the months run from the first to the last`, JSON.stringify(listed) === JSON.stringify(titles), listed.join(' | '));
    await closeDialog();
  }
});

// ---------- layouts: every add dialog at 1366×650 — the frame holds, and how much the sections scroll ----------
await stage('layouts', async () => {
  for (const { key, path, first } of ADD_DIALOGS) {
    await openAdd(path, text('fa', `${key}.addButton`), first);
    const frame = await readFrame(page);
    const found = await readSections(dialogOf(page));
    const scrolls = frame.scrollHeight > frame.clientHeight + 1;
    check(`${key}: save button inside the viewport at 1366×650`, frame.submit.bottom <= frame.innerHeight && frame.dialog.bottom <= frame.innerHeight,
      `dialog ${frame.dialog.width}×${frame.dialog.height}, ${found.sections.length} sections, content ${frame.scrollHeight} in ${frame.clientHeight}${scrolls ? ' (scrolls)' : ''}`);
    check(`${key}: no field outside a section`, found.loose.length === 0, found.loose.join(' | '));
    check(`${key}: no horizontal scroll`, !frame.overflowX && !frame.scrollerOverflowX);
    await shot(`fin-forms-layout-${key}`);
    await closeDialog();
  }
});

await close();
summary();
