// Live check of money formatting: every amount of money is shown, and typed, with its digits grouped by thousands ("1,234,567");
// other numbers (counts, areas, percentages, days) are not.
//   node tools/ui-check/money-format.mjs [stage ...]      (no stage = all)
// Stages:
//   typing    — the amount box (MoneyInput) of the reservation settings form: shown grouped, typed / pasted / Persian digits, the caret,
//               Backspace / Delete next to a comma, leading zeros, a pasted fraction, the 15 digit limit, min / required validity,
//               the numbers the save sends; the numbers that are not money stay plain boxes
//   rsv       — the membership plan prices (grouped, typed, sent as numbers)
//   contracts — the contract form's instalments (rows grouped, the new amount box, the numbers sent); a person's share stays plain
//   tables    — the plain tables of reservations / memberships and the resident pages, fed with mocked rows
//   finance   — the grids, detail pages and the boxes of the charge plan form (needs the «PW» finance data of fin-forms.mjs)
//   details   — detail pages the finance data has no row for: the building deposit (real) and the charge issue / late fee run (mocked GetById)
//   exports   — Excel / CSV of a money grid: the amounts are numbers in the file
//   languages — the same in en dark, ar and a 390 px screen
//   permissions — a view-only user sees the amounts grouped in disabled boxes, an edit user can type, a user without the menu gets the no-access card
//               (needs GUARDIAN_UI_TEST_PASSWORD and the users of `setup-permission-users.mjs 4 8008`, then `UPDATE core.Users SET PasswordChangeDate = GETDATE()`)
// Nothing is written: every save request is intercepted and aborted.
// Needs: dev server, backend, GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD (admin).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { BASE_URL, OUT_DIR, openSession } from './session.mjs';
import { chooseOption, waitForOptions } from './searchable-select.mjs';
import { check, sql, summary, text } from './fin-forms-helpers.mjs';

const stages = process.argv.slice(2);
const wanted = (name) => stages.length === 0 || stages.includes(name);

// ---------- helpers ----------
const GROUPED = /^\d{1,3}(,\d{3})*$/u;
const asciiDigits = (value) => value.replace(/[۰-۹]/gu, (digit) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit))).replace(/[٠-٩]/gu, (digit) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)));
const group = (amount) => Number(amount).toLocaleString('en-US');
const squash = (value) => value.replace(/\s+/gu, ' ').trim();
/** The text of the page once the grouped amount is on it: the data comes after the heading, on a busy computer much later. */
async function bodyWith(page, amount) {
  const read = async () => asciiDigits(await page.locator('main').innerText());
  for (let attempt = 0; attempt < 80; attempt += 1) {
    const body = await read();
    if (body.includes(group(amount))) return body;
    await page.waitForTimeout(500);
  }
  return read();
}

/** Records the save requests of a url part and aborts them, so nothing is written. */
async function interceptSaves(page, urlPart) {
  const sent = [];
  const matcher = (url) => url.pathname.includes(urlPart);
  const handler = (route) => {
    if (route.request().method() === 'POST') {
      sent.push(route.request().postDataJSON());
      return route.abort();
    }
    return route.continue();
  };
  await page.route(matcher, handler);
  return { sent, stop: () => page.unroute(matcher, handler) };
}
const caretOf = (locator) => locator.evaluate((input) => input.selectionStart);
const setCaret = (locator, position) => locator.evaluate((input, at) => { input.focus(); input.setSelectionRange(at, at); }, position);
async function validityOf(page, locator) {
  await page.waitForTimeout(80); // the box sets its own validity message in an effect after the render
  return locator.evaluate((input) => ({ valid: input.checkValidity(), missing: input.validity.valueMissing, custom: input.validity.customError, message: input.validationMessage, marked: input.classList.contains('input-invalid') }));
}
/** A picture of one element (the page itself only shows the top of the scrolling main area). */
const shotOf = (locator, name) => locator.screenshot({ path: join(OUT_DIR, `${name}.png`) });
const saveButton = (page) => page.getByRole('button', { name: text('fa', 'rsvSettings.save'), exact: true });

async function openReservationSettings(page, tag = '') {
  const [spaceId, price] = sql("SELECT TOP 1 CAST(BuildingSpaceId AS char(36)) + '|' + CAST(CAST(SlotPrice AS bigint) AS varchar(20)) FROM rsv.ReservationSetting WHERE SlotPrice >= 1000 ORDER BY SlotPrice DESC").split('|');
  await page.goto(`${BASE_URL}/reservation-settings`, { waitUntil: 'commit' });
  await waitForOptions(page, '#rsvSettingsSpace');
  await chooseOption(page, '#rsvSettingsSpace', { value: spaceId.toLowerCase() });
  await page.locator('#rsvSlotPrice').waitFor({ timeout: 15000 });
  if (tag) console.log(`  (${tag}: space ${spaceId.toLowerCase()}, slot price ${price})`);
  return { spaceId: spaceId.toLowerCase(), price: Number(price) };
}

const { page, shot, close } = await openSession({ locale: 'fa-IR' });
await page.setViewportSize({ width: 1366, height: 800 });

// ======================================================================= typing
if (wanted('typing')) {
  console.log('\n== typing: the amount box on the reservation settings form ==');
  const saves = await interceptSaves(page, '/ReservationSetting/Save');
  const { price } = await openReservationSettings(page, 'typing');
  const slot = page.locator('#rsvSlotPrice');
  const deposit = page.locator('#rsvDeposit');

  check('the saved price is shown grouped', await slot.inputValue() === group(price), `${await slot.inputValue()} / ${price}`);
  check('the box is a text box with a numeric keyboard (no number spinner)', await slot.getAttribute('type') === 'text' && await slot.getAttribute('inputmode') === 'numeric');
  const slotHeight = (await slot.boundingBox()).height;
  const minSlotsHeight = (await page.locator('#rsvMinSlots').boundingBox()).height;
  check('the box keeps the height of the other text boxes', Math.abs(slotHeight - minSlotsHeight) < 1, `${slotHeight} / ${minSlotsHeight}`);
  await shotOf(slot.locator('xpath=ancestor::fieldset[1]'), 'money-reservation-billing-fa');

  // fill() sets the whole text at once, like a paste
  await slot.fill('1234567');
  check('a typed amount is grouped', await slot.inputValue() === '1,234,567', await slot.inputValue());
  await slot.fill('1,234,567');
  check('a pasted grouped amount keeps its grouping', await slot.inputValue() === '1,234,567', await slot.inputValue());
  await slot.fill('۱۲۳۴۵');
  check('Persian digits are understood and shown grouped', await slot.inputValue() === '12,345', await slot.inputValue());
  await slot.fill('٣٤٥٦٧');
  check('Arabic-Indic digits are understood', await slot.inputValue() === '34,567', await slot.inputValue());
  await slot.fill('12 345 678 ریال');
  check('spaces and letters of a pasted text are dropped', await slot.inputValue() === '12,345,678', await slot.inputValue());
  await slot.fill('1٬234٬567');
  check('the Arabic thousands mark of a pasted text is dropped', await slot.inputValue() === '1,234,567', await slot.inputValue());
  await slot.fill('1.500.000');
  check('dots used as thousands marks are understood (1.500.000)', await slot.inputValue() === '1,500,000', await slot.inputValue());
  await slot.fill('1500000.00');
  check('a pasted fraction of a bank statement is dropped, not glued to the amount (1500000.00)', await slot.inputValue() === '1,500,000', await slot.inputValue());
  await slot.fill('1,234.5');
  check('a pasted fraction is dropped (1,234.5)', await slot.inputValue() === '1,234', await slot.inputValue());
  await slot.fill('-5000');
  check('a minus sign is dropped', await slot.inputValue() === '5,000', await slot.inputValue());
  await slot.fill('0007');
  check('leading zeros are dropped', await slot.inputValue() === '7', await slot.inputValue());
  await slot.fill('0');
  check('a zero stays a zero', await slot.inputValue() === '0', await slot.inputValue());
  await slot.fill('12345678901234567890');
  check('the whole part stops at 15 digits', await slot.inputValue() === '123,456,789,012,345', await slot.inputValue());

  // key presses
  await slot.fill('');
  await slot.pressSequentially('1500000');
  check('typed digit by digit it is grouped', await slot.inputValue() === '1,500,000', await slot.inputValue());
  check('the caret stays at the end while typing', await caretOf(slot) === 9, String(await caretOf(slot)));
  await slot.press('a');
  check('a letter is not typed', await slot.inputValue() === '1,500,000', await slot.inputValue());
  check('a rejected letter leaves the caret where it was', await caretOf(slot) === 9, String(await caretOf(slot)));
  await setCaret(slot, 3); // 1,5|00,000
  await slot.press('9');
  check('a digit typed in the middle regroups the number', await slot.inputValue() === '15,900,000', await slot.inputValue());
  check('… and the caret stays right after the typed digit', await caretOf(slot) === 4, String(await caretOf(slot)));
  await slot.press('Backspace');
  check('Backspace removes the digit before the caret', await slot.inputValue() === '1,500,000' && await caretOf(slot) === 3, `${await slot.inputValue()} @ ${await caretOf(slot)}`);

  await slot.fill('1500000');
  await setCaret(slot, 2); // 1,|500,000 — right after the first comma
  await slot.press('Backspace');
  check('Backspace right after a comma removes the digit before it', await slot.inputValue() === '500,000', `${await slot.inputValue()} @ ${await caretOf(slot)}`);
  check('… and the caret is at the start', await caretOf(slot) === 0, String(await caretOf(slot)));
  await slot.fill('1500000');
  await setCaret(slot, 1); // 1|,500,000 — right before the first comma
  await slot.press('Delete');
  check('Delete right before a comma removes the digit after it', await slot.inputValue() === '100,000', `${await slot.inputValue()} @ ${await caretOf(slot)}`);
  check('… and the caret stays', await caretOf(slot) === 1, String(await caretOf(slot)));
  await slot.fill('1500000');
  await slot.press('Control+a');
  await slot.press('Backspace');
  check('select all + Backspace empties the box', await slot.inputValue() === '');
  await slot.fill('1500000');
  await slot.press('Control+a');
  await slot.press('7');
  check('typing over a selection replaces it', await slot.inputValue() === '7', await slot.inputValue());

  // validity: required, min
  await slot.fill('');
  let validity = await validityOf(page, slot);
  check('required: an empty box is invalid (value missing)', !validity.valid && validity.missing, validity.message);
  await slot.fill('0');
  check('min 0: a zero price is valid (free)', (await validityOf(page, slot)).valid);
  await deposit.fill('');
  check('an optional box may stay empty', (await validityOf(page, deposit)).valid);
  await deposit.fill('0');
  validity = await validityOf(page, deposit);
  check('min 1: a zero deposit is invalid, with the translated message', !validity.valid && validity.custom && validity.message === text('fa', 'money.min').replace('{{min}}', '1'), validity.message);
  check('… and the box is marked invalid', validity.marked);
  check('… and the message is also its tooltip', await deposit.getAttribute('title') === validity.message);
  await deposit.fill('5');
  validity = await validityOf(page, deposit);
  check('min 1: a deposit of 5 is valid again and no longer marked', validity.valid && !validity.marked && await deposit.getAttribute('title') === null);

  // the numbers the save sends: plain numbers, not text with commas
  await slot.fill('1,234,567');
  await deposit.fill('250000');
  await saveButton(page).click();
  await page.waitForTimeout(700);
  check('the save sends the plain numbers', saves.sent.length === 1 && saves.sent[0].slotPrice === 1234567 && saves.sent[0].depositAmount === 250000, JSON.stringify(saves.sent[0]));
  check('the numbers that are not money are sent as before', saves.sent[0] && typeof saves.sent[0].minSlotCount === 'number' && typeof saves.sent[0].cancelDeadlineInHours === 'number', JSON.stringify(saves.sent[0]));

  await deposit.fill('');
  await saveButton(page).click();
  await page.waitForTimeout(700);
  check('an emptied optional deposit is sent as null', saves.sent.length === 2 && saves.sent[1].depositAmount === null, JSON.stringify(saves.sent[1]));

  await deposit.fill('0');
  const before = saves.sent.length;
  await saveButton(page).click();
  await page.waitForTimeout(600);
  check('an invalid deposit blocks the save', saves.sent.length === before);

  // the numbers that are not money stay plain number boxes
  check('the minimum slot count is a plain number box', await page.locator('#rsvMinSlots').getAttribute('type') === 'number');
  check('the cancel deadline (hours) is a plain number box', await page.locator('#rsvCancelDeadline').getAttribute('type') === 'number');
  check('the early entry (minutes) is a plain number box', await page.locator('#rsvEarlyEntry').getAttribute('type') === 'number');
  await saves.stop();
}

// ======================================================================= rsv
if (wanted('rsv')) {
  console.log('\n== rsv: membership plan prices ==');
  const saves = await interceptSaves(page, '/MembershipSetting/Save');
  const [spaceId, maxPrice] = sql("SELECT TOP 1 CAST(s.BuildingSpaceId AS char(36)) + '|' + CAST(CAST(MAX(p.Price) AS bigint) AS varchar(20)) FROM rsv.MembershipSetting s JOIN rsv.MembershipPlan p ON p.MembershipSettingId = s.Id GROUP BY s.BuildingSpaceId HAVING MAX(p.Price) >= 1000 ORDER BY MAX(p.Price) DESC").split('|');
  await page.goto(`${BASE_URL}/membership-settings`, { waitUntil: 'commit' });
  await waitForOptions(page, '#rsvSettingsSpace');
  await chooseOption(page, '#rsvSettingsSpace', { value: spaceId.toLowerCase() });
  const prices = page.locator('table tbody tr input[inputmode=numeric]');
  await prices.first().waitFor({ timeout: 15000 });
  const shown = await prices.evaluateAll((inputs) => inputs.map((input) => input.value));
  check('the plan prices are shown grouped', shown.length > 0 && shown.every((value) => value === '0' || GROUPED.test(value)), shown.join(' | '));
  check('the dearest plan is shown with its full price', shown.includes(group(maxPrice)), `${shown.join(' | ')} / ${maxPrice}`);
  await shot('money-membership-settings-fa');
  await prices.first().fill('2500000');
  check('a typed plan price is grouped', await prices.first().inputValue() === '2,500,000', await prices.first().inputValue());
  await prices.first().fill('');
  check('a plan price is required (empty = invalid)', (await validityOf(page, prices.first())).missing);
  await prices.first().fill('2500000');
  const plain = await page.locator('table tbody tr input[type=number]').count();
  check('the duration and the traffic count of a plan are plain number boxes', plain >= 2, String(plain));
  await saveButton(page).click();
  await page.waitForTimeout(700);
  const sentPrices = saves.sent[0]?.membershipPlans?.map((plan) => plan.price);
  check('the save sends the plan prices as numbers', saves.sent.length === 1 && sentPrices.every((value) => typeof value === 'number') && sentPrices[0] === 2500000, JSON.stringify(sentPrices));
  await saves.stop();
}

// ======================================================================= contracts
if (wanted('contracts')) {
  console.log('\n== contracts: instalment amounts ==');
  const saves = await interceptSaves(page, '/Contract/AggregateUpdate');
  const [contractId, number] = sql("SELECT TOP 1 CAST(d.ContractId AS char(36)) + '|' + c.ContractNumber FROM core.ContractPaymentDetail d JOIN core.Contract c ON c.Id = d.ContractId WHERE d.Amount >= 100000 ORDER BY d.Amount DESC").split('|');
  const amounts = sql(`SELECT CAST(CAST(Amount AS bigint) AS varchar(20)) FROM core.ContractPaymentDetail WHERE ContractId = '${contractId}'`).split(/\r?\n/u).filter(Boolean).map(Number);
  console.log(`  (contract ${number}, instalments ${amounts.join(', ')})`);
  await page.goto(`${BASE_URL}/contracts`, { waitUntil: 'commit' });
  await page.locator('tr.grid-view-row').first().waitFor({ timeout: 20000 });
  const headers = (await page.locator('thead tr.grid-view-headings th').allTextContents()).map(squash);
  const numberColumn = headers.findIndex((header) => header.includes(text('fa', 'contracts.fields.contractNumber')));
  const filter = page.locator(`tr.grid-view-filters td:nth-child(${numberColumn + 1}) input`).first();
  const filtered = page.waitForResponse((response) => response.url().includes('Contract/GridView'));
  await filter.fill(number);
  await filter.press('Enter');
  await filtered;
  await page.waitForTimeout(400);
  await page.locator('tr.grid-view-row', { hasText: number }).first().locator('td.grid-view-row-actions button').first().click();
  const dialog = page.locator('.dialog-content').last();
  await dialog.getByRole('tab', { name: text('fa', 'contracts.formTabs.installments') }).waitFor({ timeout: 15000 });
  await dialog.getByRole('tab', { name: text('fa', 'contracts.formTabs.installments') }).click();
  const list = dialog.getByRole('region', { name: text('fa', 'contracts.contractPaymentDetails.title') });
  const cells = (await list.locator('tbody tr td:nth-child(4)').allTextContents()).map(squash);
  check('the instalment rows show their amounts grouped', cells.length > 0 && cells.every((cell) => cell === '—' || GROUPED.test(cell)), cells.join(' | '));
  check('every instalment amount of the contract is shown in full', amounts.every((amount) => cells.includes(group(amount))), `${cells.join(' | ')} / ${amounts.join(',')}`);
  const box = dialog.getByRole('textbox', { name: text('fa', 'contracts.contractPaymentDetails.amount') });
  await box.fill('3500000');
  check('the new instalment amount is grouped as it is typed', await box.inputValue() === '3,500,000', await box.inputValue());
  check('the new instalment box is a text box with a numeric keyboard', await box.getAttribute('type') === 'text' && await box.getAttribute('inputmode') === 'numeric');
  const day = dialog.getByRole('spinbutton', { name: text('fa', 'contracts.contractPaymentDetails.paymentDayIndex') });
  check('the day of the instalment is a plain number box', await day.count() === 1 && await day.getAttribute('type') === 'number');
  await dialog.getByRole('button', { name: text('fa', 'common.add'), exact: true }).click();
  const rows = (await list.locator('tbody tr td:nth-child(4)').allTextContents()).map(squash);
  check('the added row shows its amount grouped', rows.includes('3,500,000') && rows.length === cells.length + 1, rows.join(' | '));
  check('the box is empty again after the row is added', await box.inputValue() === '');
  await shot('money-contract-installments-fa');
  await dialog.getByRole('tab', { name: text('fa', 'contracts.formTabs.people') }).click();
  const share = dialog.locator('input[step="0.001"]');
  check('the share of a person is a plain number box (not money)', await share.count() === 1 && await share.getAttribute('type') === 'number');
  await dialog.locator('button[type=submit]').click();
  await page.waitForTimeout(900);
  const sentAmounts = saves.sent[0]?.contractPaymentDetails?.map((detail) => detail.amount);
  check('the save sends the amounts as numbers', saves.sent.length === 1 && sentAmounts.every((value) => value === null || typeof value === 'number') && sentAmounts.includes(3500000)
    && amounts.every((amount) => sentAmounts.includes(amount)), JSON.stringify(sentAmounts));
  await saves.stop();
}

// ======================================================================= tables
if (wanted('tables')) {
  console.log('\n== tables: reservations / memberships (mocked rows) ==');
  const reservation = (over) => ({
    id: crypto.randomUUID(), buildingSpaceId: crypto.randomUUID(), buildingSpaceTitle: 'PW سالن', buildingSpaceNumber: '1', buildingId: crypto.randomUUID(),
    reserverPersonId: crypto.randomUUID(), reserverFullName: 'PW کاربر', buildingUnitId: crypto.randomUUID(), buildingUnitTitle: '1', contractId: crypto.randomUUID(),
    startDateTime: '2026-05-01T10:00:00', endDateTime: '2026-05-01T11:00:00', slotCount: 1, slotPrice: 1500000, amount: 1500000, status: 2, requestSource: 1,
    description: null, cancelReason: null, rejectReason: null, depositAmount: null, reservationPersonsFullInfo: [], ...over,
  });
  const membership = (over) => ({
    id: crypto.randomUUID(), buildingSpaceId: crypto.randomUUID(), buildingSpaceTitle: 'PW باشگاه', buildingId: crypto.randomUUID(), membershipPlanId: crypto.randomUUID(),
    membershipPlanTitle: 'PW ماهانه', personId: crypto.randomUUID(), personFullName: 'PW کاربر', buildingUnitId: crypto.randomUUID(), buildingUnitTitle: '1',
    contractId: crypto.randomUUID(), startDate: '2026-05-01', endDate: '2026-06-01', trafficCount: null, usedTrafficCount: null, remainingTrafficCount: null,
    price: 12500000, status: 2, requestSource: 1, description: null, cancelReason: null, rejectReason: null, ...over,
  });
  const cases = [
    { path: '/reservations', url: '/api/rsv/Reservation/Search', rows: [reservation({ amount: 1500000 }), reservation({ amount: 250 }), reservation({ amount: 0 })], column: 'reservations.columns.amount', expected: ['1,500,000', '250', '0'] },
    { path: '/memberships', url: '/api/rsv/Membership/Search', rows: [membership({ price: 12500000 }), membership({ price: 0 })], column: 'memberships.columns.price', expected: ['12,500,000', '0'] },
    { path: '/my-reservations', url: '/api/rsv/Reservation/MySearch', rows: [reservation({ amount: 3200000 })], column: 'reservations.columns.amount', expected: ['3,200,000'] },
    { path: '/my-memberships', url: '/api/rsv/Membership/MySearch', rows: [membership({ price: 45000000 })], column: 'memberships.columns.price', expected: ['45,000,000'] },
  ];
  for (const item of cases) {
    const matcher = (url) => url.pathname === item.url;
    const handler = (route) => (['POST', 'GET'].includes(route.request().method())
      ? route.fulfill({ contentType: 'application/json', body: JSON.stringify(item.rows) }) : route.continue());
    await page.route(matcher, handler);
    await page.goto(`${BASE_URL}${item.path}`, { waitUntil: 'commit' });
    await page.locator('table tbody tr').first().waitFor({ timeout: 15000 });
    const columnHeaders = (await page.locator('table thead th').allTextContents()).map(squash);
    const index = columnHeaders.indexOf(text('fa', item.column));
    const cellTexts = index < 0 ? [] : (await page.locator(`table tbody tr td:nth-child(${index + 1})`).allTextContents()).map(squash);
    check(`${item.path}: the «${text('fa', item.column)}» column is grouped`, index >= 0 && JSON.stringify(cellTexts) === JSON.stringify(item.expected), `${cellTexts.join(' | ')} (${columnHeaders.join(' | ')})`);
    await shot(`money-table${item.path.replaceAll('/', '-')}-fa`);
    await page.unroute(matcher, handler);
  }
}

// ======================================================================= finance
if (wanted('finance')) {
  console.log('\n== finance: grids, detail pages, the charge plan boxes ==');
  const grids = [
    ['/fin/receipts', ['receipts.fields.amount', 'receipts.fields.allocatedAmount', 'receipts.fields.overpaymentAmount']],
    ['/fin/cheques', ['cheques.fields.amount']],
    ['/fin/expense-invoices', ['expenseInvoices.fields.totalAmount', 'expenseInvoices.fields.openAmount']],
    ['/fin/party-payments', ['partyPayments.fields.amount', 'partyPayments.fields.unsettledAmount']],
    ['/fin/cash-transfers', ['cashTransfers.fields.amount']],
    ['/fin/fund-transfers', ['fundTransfers.fields.amount']],
    ['/fin/service-billings', ['serviceBillings.fields.amount', 'serviceBillings.fields.openAmount']],
    ['/fin/service-billing-types', ['serviceBillingTypes.fields.defaultAmount']],
    ['/fin/charge-issues', ['chargeIssues.fields.activeTotalAmount']],
    ['/fin/payrolls', ['payrolls.fields.salary', 'payrolls.fields.insurance', 'payrolls.fields.bonusAccrual']],
    ['/fin/forgivenesses', ['forgivenesses.fields.amount']],
    ['/fin/unidentified-deposits', ['unidentifiedDeposits.fields.amount']],
    ['/fin/building-deposits', ['buildingDeposits.fields.heldAmount']],
    ['/fin/late-fee-runs', ['lateFeeRuns.fields.totalAmount']],
    ['/fin/cheque-fates', ['chequeFates.fields.totalAmount']],
    ['/fin/journal-entries', ['journalEntries.fields.totalDebit', 'journalEntries.fields.totalCredit']],
  ];
  let checkedColumns = 0;
  for (const [path, columns] of grids) {
    await page.goto(`${BASE_URL}${path}`, { waitUntil: 'commit' });
    await page.locator('table.grid-view-table').first().waitFor({ timeout: 20000 });
    await page.waitForFunction(() => document.querySelector('.grid-view-scroll')?.getAttribute('aria-busy') !== 'true', null, { timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(400);
    if (await page.locator('tr.grid-view-row').count() === 0) {
      console.log(`  (${path}: no rows in the database, skipped)`);
      continue;
    }
    const headers = (await page.locator('thead tr.grid-view-headings th').allTextContents()).map(squash);
    for (const column of columns) {
      const index = headers.findIndex((header) => header.includes(text('fa', column)));
      if (index < 0) {
        console.log(`  (${path}: the column «${text('fa', column)}» is hidden in this user's grid layout, skipped)`);
        continue;
      }
      const cells = (await page.locator(`tr.grid-view-row td:nth-child(${index + 1})`).allTextContents()).map((cell) => asciiDigits(squash(cell)));
      const bad = cells.filter((cell) => cell !== '—' && !GROUPED.test(cell));
      check(`${path}: «${text('fa', column)}» is grouped (${cells.length} rows)`, cells.length > 0 && bad.length === 0, bad.join(' | ') || cells.slice(0, 4).join(' | '));
      checkedColumns += 1;
    }
  }
  check('some finance grids held rows to check', checkedColumns >= 8, String(checkedColumns));
  await shot('money-fin-grid-fa');

  // detail pages: a document with a known amount shows it grouped and never plain
  const details = [
    ['/fin/receipts', 'fin.Receipt', 'Amount'],
    ['/fin/cash-transfers', 'fin.CashTransfer', 'Amount'],
    ['/fin/fund-transfers', 'fin.FundTransfer', 'Amount'],
    ['/fin/party-payments', 'fin.PartyPayment', 'Amount'],
    ['/fin/expense-invoices', 'fin.ExpenseInvoice', 'TotalAmount'],
    ['/fin/service-billings', 'fin.ServiceBilling', 'Amount'],
    ['/fin/forgivenesses', 'fin.Forgiveness', 'Amount'],
    ['/fin/unidentified-deposits', 'fin.UnidentifiedDeposit', 'Amount'],
    ['/fin/payrolls', 'fin.Payroll', 'TotalSalary'],
    ['/fin/cheque-fates', 'fin.ChequeFate', 'TotalAmount'],
    ['/fin/journal-entries', null, null, 'SELECT TOP 1 LOWER(CAST(JournalEntryId AS char(36))) + \'|\' + CAST(CAST(SUM(Debit) AS bigint) AS varchar(20)) FROM fin.JournalLine GROUP BY JournalEntryId HAVING SUM(Debit) >= 1000 ORDER BY SUM(Debit) DESC'],
  ];
  const plainAmount = (body, amount) => new RegExp(`(^|[^\\d,.])${amount}([^\\d,]|$)`, 'u').test(body);
  for (const [path, table, column, query] of details) {
    // a journal entry has no total column of its own: its totals are the sums of its lines
    const found = sql(query ?? `SELECT TOP 1 LOWER(CAST(Id AS char(36))) + '|' + CAST(CAST(${column} AS bigint) AS varchar(20)) FROM ${table} WHERE ${column} >= 1000 ORDER BY ${column} DESC`);
    if (!found) {
      console.log(`  (${path}: no document of 1,000 or more, detail skipped)`);
      continue;
    }
    const [id, amount] = found.split('|');
    await page.goto(`${BASE_URL}${path}/${id}`, { waitUntil: 'commit' });
    await page.locator('main h1, main h2').first().waitFor({ timeout: 20000 });
    const body = await bodyWith(page, amount);
    check(`${path}/:id shows ${group(amount)} grouped and never plain`, body.includes(group(amount)) && !plainAmount(body, amount), amount);
  }

  // the charge plan page: component amounts and the rounding unit
  const plan = sql("SELECT TOP 1 LOWER(CAST(Id AS char(36))) + '|' + CAST(CAST(RoundingUnit AS bigint) AS varchar(20)) FROM fin.ChargePlan");
  if (plan) {
    const [planId, roundingUnit] = plan.split('|');
    const componentAmounts = sql(`SELECT CAST(CAST(Amount AS bigint) AS varchar(20)) FROM fin.ChargeComponent WHERE ChargePlanId = '${planId}' AND Amount >= 1000`).split(/\r?\n/u).filter(Boolean);
    await page.goto(`${BASE_URL}/fin/charge-plans/${planId}`, { waitUntil: 'commit' });
    await page.locator('main h1, main h2').first().waitFor({ timeout: 20000 });
    const body = await bodyWith(page, componentAmounts.at(-1) ?? roundingUnit);
    check(`charge plan page: the rounding unit ${group(roundingUnit)} is grouped`, Number(roundingUnit) < 1000 || (body.includes(group(roundingUnit)) && !plainAmount(body, roundingUnit)), roundingUnit);
    check('charge plan page: every component amount is grouped', componentAmounts.every((amount) => body.includes(group(amount)) && !plainAmount(body, amount)), componentAmounts.join(', '));
  }

  // the boxes of the charge plan form: the late-fee rate is money (up to 4 fraction digits) only in the amount-per-day mode
  await page.goto(`${BASE_URL}/fin/charge-plans`, { waitUntil: 'commit' });
  const addPlan = page.getByRole('button', { name: text('fa', 'chargePlans.addButton'), exact: true });
  await addPlan.waitFor({ timeout: 20000 });
  await addPlan.click();
  const dialog = page.locator('.dialog-content').last();
  await dialog.locator('#chargePlanLateFeeMode').waitFor({ timeout: 15000 });
  const rate = dialog.locator('#chargePlanLateFeeRate');
  await chooseOption(dialog, '#chargePlanLateFeeMode', { value: '1' });
  check('late fee as a percent: the rate stays a plain number box', await rate.getAttribute('type') === 'number');
  await chooseOption(dialog, '#chargePlanLateFeeMode', { value: '2' });
  check('late fee as an amount per day: the rate is a money box', await rate.getAttribute('type') === 'text' && await rate.getAttribute('inputmode') === 'decimal');
  await rate.fill('1500000');
  check('… grouped as typed', await rate.inputValue() === '1,500,000', await rate.inputValue());
  await rate.fill('0.125');
  check('… with up to four fraction digits (0.125 stays)', await rate.inputValue() === '0.125', await rate.inputValue());
  await rate.fill('1234.56789');
  check('… more than four are cut (1,234.5678)', await rate.inputValue() === '1,234.5678', await rate.inputValue());
  await rate.fill('12.');
  check('… a typed decimal mark is kept while the fraction is typed (12.)', await rate.inputValue() === '12.', await rate.inputValue());
  for (const [id, label] of [['#chargePlanRoundingUnit', 'rounding unit'], ['#chargePlanFundWarningBalance', 'fund warning balance']]) {
    const box = dialog.locator(id);
    await box.fill('2500000');
    check(`the ${label} is a money box, grouped as typed`, await box.inputValue() === '2,500,000' && await box.getAttribute('inputmode') === 'numeric', await box.inputValue());
  }
  check('the due day is a plain number box', await dialog.locator('#chargePlanDueDay').getAttribute('type') === 'number');
  check('the grace days is a plain number box', await dialog.locator('#chargePlanGraceDays').getAttribute('type') === 'number');
  check('the late fee cap percent is a plain number box', await dialog.locator('#chargePlanLateFeeCapPercent').getAttribute('type') === 'number');
  await shot('money-charge-plan-form-fa');
  await page.keyboard.press('Escape');
}

// ======================================================================= details
if (wanted('details')) {
  console.log('\n== details: building deposit (real data), charge issue and late fee run (mocked answers) ==');
  const plainAmount = (body, amount) => new RegExp(`(^|[^\\d,.])${amount}([^\\d,]|$)`, 'u').test(body);
  const expectGrouped = (path, body, amounts) => {
    const missing = amounts.filter((amount) => !body.includes(group(amount)));
    const plain = amounts.filter((amount) => plainAmount(body, amount));
    check(`${path}: ${amounts.map(group).join(' · ')} are shown grouped, none plain`, missing.length === 0 && plain.length === 0, `missing ${missing.join(',') || '-'}, plain ${plain.join(',') || '-'}`);
  };
  const waitForHeading = async () => {
    await page.locator('main h1, main h2').first().waitFor({ timeout: 20000 });
    await page.waitForTimeout(800);
  };

  const deposit = sql("SELECT TOP 1 LOWER(CAST(BuildingDepositId AS char(36))) + '|' + CAST(CAST(Amount AS bigint) AS varchar(20)) FROM fin.BuildingDepositMovement WHERE Amount >= 1000 ORDER BY Amount DESC");
  if (deposit) {
    const [id, movementAmount] = deposit.split('|');
    await page.goto(`${BASE_URL}/fin/building-deposits/${id}`, { waitUntil: 'commit' });
    await waitForHeading();
    const body = await bodyWith(page, movementAmount);
    expectGrouped('/fin/building-deposits/:id', body, [movementAmount]);
  } else {
    console.log('  (no building deposit movement of 1,000 or more, skipped)');
  }

  const uuid = () => crypto.randomUUID();
  const itemId = uuid();
  const chargeIssueId = uuid();
  const chargeIssue = {
    id: chargeIssueId, accountingEntityId: uuid(), accountingEntityTitle: 'PW مجموعه', fiscalYearId: uuid(), fiscalPeriodId: uuid(), fiscalPeriodTitle: 'PW دوره',
    periodStart: '2026-05-01', periodEnd: '2026-05-31', documentNumber: '1', documentDate: '2026-05-01', dueDate: '2026-05-10', status: 2, itemCount: 1,
    totalAmount: 12345678, activeTotalAmount: 9876543, description: null,
    componentsFullInfo: [{ title: 'PW شارژ', effectiveAmount: 1500000, factorTotal: 3, issuedTotal: 4500000 }],
    itemsFullInfo: [{ id: itemId, buildingUnitTitle: '101', buildingSpaceTitle: null }],
    linesFullInfo: [{ id: uuid(), chargeIssueItemId: itemId, payerDisplayName: 'PW ساکن', componentTitle: 'PW شارژ', amount: 7654321 }],
  };
  const lateFeeRunId = uuid();
  const lateFeeRun = {
    id: lateFeeRunId, accountingEntityId: uuid(), accountingEntityTitle: 'PW مجموعه', fiscalYearId: uuid(), documentNumber: '1', documentDate: '2026-05-01', status: 2,
    feeCount: 1, totalAmount: 3456789, description: null, cancelReason: null,
    feesFullInfo: [{ id: uuid(), partyDisplayName: 'PW ساکن', buildingUnitTitle: '101', buildingSpaceTitle: null, buildingTitle: 'PW', amount: 3456789, dueDate: '2026-04-01',
      feeFromDate: null, feeToDate: null, title: 'PW دیرکرد', settledAmount: 1000000, openAmount: 2456789 }],
  };
  const mocks = [
    { url: `/api/fin/ChargeIssue/GetById/${chargeIssueId}`, body: chargeIssue, page: `/fin/charge-issues/${chargeIssueId}`, amounts: [12345678, 9876543, 1500000, 4500000, 7654321] },
    { url: `/api/fin/LateFeeRun/GetById/${lateFeeRunId}`, body: lateFeeRun, page: `/fin/late-fee-runs/${lateFeeRunId}`, amounts: [3456789, 2456789] },
  ];
  for (const mock of mocks) {
    const matcher = (url) => url.pathname.toLowerCase() === mock.url.toLowerCase();
    const handler = (route) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(mock.body) });
    await page.route(matcher, handler);
    await page.goto(`${BASE_URL}${mock.page}`, { waitUntil: 'commit' });
    await waitForHeading();
    const body = asciiDigits(await page.locator('main').innerText());
    expectGrouped(mock.page.replace(/\/[0-9a-f-]{36}$/u, '/:id'), body, mock.amounts);
    await shot(`money-detail${mock.page.replace(/\/[0-9a-f-]{36}$/u, '').replaceAll('/', '-')}-fa`);
    await page.unroute(matcher, handler);
  }
}

// ======================================================================= exports
if (wanted('exports')) {
  console.log('\n== exports: money columns are numbers in the file ==');
  const candidates = [
    ['/fin/receipts', 'receipts.fields.amount', 'fin.Receipt', 'Amount'],
    ['/fin/cheques', 'cheques.fields.amount', 'fin.Cheque', 'Amount'],
    ['/fin/expense-invoices', 'expenseInvoices.fields.totalAmount', 'fin.ExpenseInvoice', 'TotalAmount'],
    ['/fin/journal-entries', 'journalEntries.fields.totalDebit', 'fin.JournalEntry', 'TotalDebit'],
  ];
  const target = candidates.find(([, , table, column]) => Number(sql(`SELECT COUNT(*) FROM ${table} WHERE ${column} >= 1000`)) > 0);
  if (!target) {
    console.log('  (no finance row with an amount of 1,000 or more: exports skipped)');
  } else {
    const [path, columnPath, table, column] = target;
    await page.goto(`${BASE_URL}${path}`, { waitUntil: 'commit' });
    await page.locator('tr.grid-view-row').first().waitFor({ timeout: 20000 });
    const download = async (label) => {
      const event = page.waitForEvent('download', { timeout: 30000 });
      await page.locator('main').getByRole('button', { name: label, exact: true }).click();
      return readFileSync(await (await event).path(), 'utf8');
    };
    const rowsInDb = Number(sql(`SELECT COUNT(*) FROM ${table}`));
    const csv = (await download(text('fa', 'gridView.export.csv'))).replace(/^﻿/u, '').split('\r\n').filter(Boolean);
    const csvHeader = csv[0].split(',').map((cell) => cell.replaceAll('"', ''));
    const csvIndex = csvHeader.findIndex((header) => header.includes(text('fa', columnPath)));
    check(`${path} CSV: the amount column is in the file`, csvIndex >= 0, csvHeader.join(' | '));
    const csvAmounts = csv.slice(1).map((line) => line.split(',')[csvIndex]);
    check(`${path} CSV: every row of the grid is there (${rowsInDb})`, csvAmounts.length === rowsInDb, String(csvAmounts.length));
    check(`${path} CSV: the amounts are plain numbers, not grouped text`, csvAmounts.every((cell) => /^-?\d+(\.\d+)?$/u.test(cell) || cell === '""'), csvAmounts.join(' | '));
    const inDb = sql(`SELECT CAST(CAST(${column} AS bigint) AS varchar(20)) FROM ${table}`).split(/\r?\n/u).filter(Boolean).map(Number).sort((a, b) => a - b);
    check(`${path} CSV: the amounts match the database`, JSON.stringify(csvAmounts.map(Number).sort((a, b) => a - b)) === JSON.stringify(inDb), `${csvAmounts.join(',')} / ${inDb.join(',')}`);
    const excel = await download(text('fa', 'gridView.export.excel'));
    const excelRows = excel.split('<Row>').slice(1);
    const headerCells = [...excelRows[0].matchAll(/<Data ss:Type="String">([^<]*)<\/Data>/gu)].map((match) => match[1]);
    const excelIndex = headerCells.findIndex((header) => header.includes(text('fa', columnPath)));
    const firstRow = [...excelRows[1].matchAll(/<Data ss:Type="(\w+)">([^<]*)<\/Data>/gu)];
    check(`${path} Excel: the amount cell is a number cell`, excelIndex >= 0 && firstRow[excelIndex]?.[1] === 'Number' && /^-?\d+(\.\d+)?$/u.test(firstRow[excelIndex][2]), firstRow[excelIndex]?.slice(1).join(' = '));
  }
}

await close();

// ======================================================================= languages
if (wanted('languages')) {
  console.log('\n== languages: en dark, ar, 390 px ==');
  for (const [language, locale, scheme, width] of [['en', 'en-US', 'dark', 1366], ['ar', 'ar-SA', 'light', 1366], ['fa', 'fa-IR', 'light', 390], ['fa', 'fa-IR', 'dark', 390]]) {
    const session = await openSession({ locale, colorScheme: scheme });
    const { page: lp, shot: lshot, close: lclose } = session;
    const tag = `${language} ${scheme} ${width}px`;
    try {
      await lp.addInitScript((lng) => localStorage.setItem('guardian.language', lng), language);
      await lp.setViewportSize({ width, height: 800 });
      const { price } = await openReservationSettings(lp);
      const slot = lp.locator('#rsvSlotPrice');
      const state = await lp.evaluate(() => ({ lang: document.documentElement.lang, dir: document.documentElement.dir, dark: document.documentElement.classList.contains('dark') }));
      check(`${tag}: the page is in ${language} (${language === 'en' ? 'ltr' : 'rtl'}, ${scheme})`, state.lang === language && state.dir === (language === 'en' ? 'ltr' : 'rtl') && state.dark === (scheme === 'dark'), JSON.stringify(state));
      check(`${tag}: the price is grouped`, await slot.inputValue() === group(price), await slot.inputValue());
      await slot.fill('1234567');
      check(`${tag}: a typed amount is grouped`, await slot.inputValue() === '1,234,567', await slot.inputValue());
      await setCaret(slot, 3);
      await slot.press('9');
      check(`${tag}: typing in the middle keeps the caret after the digit`, await slot.inputValue() === '12,934,567' && await caretOf(slot) === 4, `${await slot.inputValue()} @ ${await caretOf(slot)}`);
      // with the side menu open a 390 px screen leaves the page ~195 px (a wide button of the form scrolls <main> sideways, as before):
      // what this change owns is that the box stays inside its own section and the section does not overflow
      const section = slot.locator('xpath=ancestor::fieldset[1]');
      const box = await slot.boundingBox();
      const sectionBox = await section.boundingBox();
      const sectionScrolls = await section.evaluate((fieldset) => fieldset.scrollWidth > fieldset.clientWidth + 1);
      check(`${tag}: the box stays inside its section and the section does not overflow`, box.x >= sectionBox.x - 1 && box.x + box.width <= sectionBox.x + sectionBox.width + 1 && box.x >= 0 && box.x + box.width <= width + 1 && !sectionScrolls,
        `box ${Math.round(box.x)}…${Math.round(box.x + box.width)}, section ${Math.round(sectionBox.x)}…${Math.round(sectionBox.x + sectionBox.width)} of ${width}`);
      const deposit = lp.locator('#rsvDeposit');
      await deposit.fill('0');
      const validity = await validityOf(lp, deposit);
      check(`${tag}: the min message is in ${language}`, validity.message === text(language, 'money.min').replace('{{min}}', '1'), validity.message);
      await shotOf(slot.locator('xpath=ancestor::fieldset[1]'), `money-reservation-billing-${language}-${scheme}-${width}`);
      await lshot(`money-reservation-settings-${language}-${scheme}-${width}`);
    } catch (error) {
      check(`${tag}: finished without an exception`, false, error.message.split('\n')[0]);
    } finally {
      await lclose();
    }
  }
}

// ======================================================================= permissions
if (wanted('permissions')) {
  console.log('\n== permissions: view-only, edit and no-menu users ==');
  const password = process.env.GUARDIAN_UI_TEST_PASSWORD;
  if (!password) {
    console.log('SKIP  permission users (GUARDIAN_UI_TEST_PASSWORD not set)');
  } else {
    const asUser = async (user, run) => {
      const session = await openSession({ user, password, locale: 'fa-IR' });
      try {
        await session.page.setViewportSize({ width: 1366, height: 800 });
        await run(session);
      } finally {
        await session.close();
      }
    };
    const [spaceId, price] = sql("SELECT TOP 1 CAST(BuildingSpaceId AS char(36)) + '|' + CAST(CAST(SlotPrice AS bigint) AS varchar(20)) FROM rsv.ReservationSetting WHERE SlotPrice >= 1000 ORDER BY SlotPrice DESC").split('|');
    const openForUser = async (up) => {
      await up.goto(`${BASE_URL}/reservation-settings`, { waitUntil: 'commit' });
      await waitForOptions(up, '#rsvSettingsSpace');
      await chooseOption(up, '#rsvSettingsSpace', { value: spaceId.toLowerCase() });
      await up.locator('#rsvSlotPrice').waitFor({ timeout: 15000 });
    };

    await asUser('pw_view_4', async ({ page: up, shot: ushot }) => {
      await openForUser(up);
      const slot = up.locator('#rsvSlotPrice');
      check('view-only: the price is shown grouped', await slot.inputValue() === group(price), await slot.inputValue());
      check('view-only: the amount box cannot be edited', await slot.isDisabled());
      check('view-only: the deposit box cannot be edited', await up.locator('#rsvDeposit').isDisabled());
      await shotOf(slot.locator('xpath=ancestor::fieldset[1]'), 'money-reservation-billing-view-only-fa');
      await ushot('money-reservation-settings-view-only-fa');
    });
    await asUser('pw_edit_4', async ({ page: up }) => {
      await openForUser(up);
      const slot = up.locator('#rsvSlotPrice');
      check('edit user: the amount box is enabled', await slot.isEnabled());
      await slot.fill('1234567');
      check('edit user: a typed amount is grouped', await slot.inputValue() === '1,234,567', await slot.inputValue());
      check('edit user: the save button is there', await saveButton(up).count() === 1);
    });
    await asUser('pw_view_8008', async ({ page: up }) => {
      await up.goto(`${BASE_URL}/fin/receipts`, { waitUntil: 'commit' });
      await up.locator('tr.grid-view-row').first().waitFor({ timeout: 20000 });
      const headers = (await up.locator('thead tr.grid-view-headings th').allTextContents()).map(squash);
      const index = headers.findIndex((header) => header.includes(text('fa', 'receipts.fields.amount')));
      const cells = (await up.locator(`tr.grid-view-row td:nth-child(${index + 1})`).allTextContents()).map((cell) => asciiDigits(squash(cell)));
      check('view-only finance user: the receipts amounts are grouped', index >= 0 && cells.length > 0 && cells.every((cell) => cell === '—' || GROUPED.test(cell)), cells.join(' | '));
      check('view-only finance user: no «new receipt» button', await up.getByRole('button', { name: text('fa', 'receipts.addButton'), exact: true }).count() === 0);
    });
    await asUser('pw_none', async ({ page: up, shot: ushot }) => {
      await up.goto(`${BASE_URL}/reservation-settings`, { waitUntil: 'commit' });
      await up.getByRole('heading', { name: text('fa', 'noAccess.title'), exact: true }).waitFor({ timeout: 15000 });
      check('user without the menu: the «no access» card instead of the settings', await up.locator('#rsvSlotPrice').count() === 0);
      await ushot('money-reservation-settings-no-access-fa');
    });
  }
}

summary();
