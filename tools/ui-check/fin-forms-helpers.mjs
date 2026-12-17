// Shared helpers of the finance form checks (fin-forms*.mjs): the sql / api plumbing, the pass-fail log, the locale texts,
// the test building the finance data hangs on, and readers of an open form dialog (its titled sections, the pinned frame).
// Needs: dev server, backend, GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD (admin).
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
export const API = process.env.GUARDIAN_API_URL ?? 'https://localhost:44318';
export const locales = Object.fromEntries(['fa', 'en', 'ar'].map((language) => [language,
  JSON.parse(readFileSync(new URL(`../../src/i18n/locales/${language}.json`, import.meta.url), 'utf8'))]));

/** A text of the UI in a language, by its i18n path (`receipts.fields.amount`). */
export function text(language, path) {
  let node = locales[language];
  for (const part of path.split('.')) node = node?.[part];
  if (typeof node !== 'string') throw new Error(`no ${language} text for ${path}`);
  return node;
}

export const results = [];
export function check(name, ok, detail = '') {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`);
}
export function summary() {
  const failed = results.filter((result) => !result.ok);
  console.log(`\n${results.length - failed.length}/${results.length} passed`);
  for (const result of failed) console.log(`  FAILED: ${result.name}`);
  if (failed.length) process.exitCode = 1;
}

export function sql(query) {
  return execFileSync('sqlcmd', ['-S', '.', '-U', 'sa', '-P', 'master', '-d', 'Guardian', '-C', '-h', '-1', '-W', '-f', '65001',
    '-Q', `SET NOCOUNT ON; ${query}`], { encoding: 'utf8' }).trim();
}
export const lines = (query) => sql(query).split(/\r?\n/).filter(Boolean);
export const idOf = (query) => sql(query).toLowerCase();

export async function api(path, token, body) {
  const response = await fetch(`${API}${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const bodyText = await response.text();
  if (!response.ok) throw new Error(`${path} ${response.status} ${bodyText.slice(0, 300)}`);
  return bodyText ? JSON.parse(bodyText) : null;
}
export async function login() {
  const { token } = await api('/api/core/Auth/Token', null, { userId: process.env.GUARDIAN_UI_USER, secret: process.env.GUARDIAN_UI_PASSWORD });
  return token;
}

// ---------- the test building the finance data hangs on (created once; never deleted: the accounting entity links to it) ----------
export const FIN_BUILDING = { number: 9401, title: 'PW Fin Building', floorTitle: 'PW Fin Floor 1', unitTitles: [9411, 9412], spaceNumber: 'PW-F1' };

export async function ensureFinBuilding(token) {
  const { number, title, floorTitle, unitTitles, spaceNumber } = FIN_BUILDING;
  let buildingId = idOf(`SELECT CAST(Id AS char(36)) FROM core.Building WHERE BuildingNumber = ${number}`);
  if (!buildingId) {
    await api('/api/core/Building/Add', token, { id: crypto.randomUUID(), buildingNumber: number, title });
    buildingId = idOf(`SELECT CAST(Id AS char(36)) FROM core.Building WHERE BuildingNumber = ${number}`);
  }
  let floorId = idOf(`SELECT CAST(Id AS char(36)) FROM core.BuildingFloor WHERE BuildingId = '${buildingId}' AND Title = N'${floorTitle}'`);
  if (!floorId) {
    await api('/api/core/BuildingFloor/Add', token, { id: crypto.randomUUID(), buildingId, title: floorTitle, floorActualNumber: 1, floorHardwareNumber: 1 });
    floorId = idOf(`SELECT CAST(Id AS char(36)) FROM core.BuildingFloor WHERE BuildingId = '${buildingId}' AND Title = N'${floorTitle}'`);
  }
  const [locationId] = lines('SELECT TOP 1 CAST(Id AS char(36)) FROM core.Location ORDER BY Title');
  const unitIds = [];
  for (const unitTitle of unitTitles) {
    let unitId = idOf(`SELECT CAST(Id AS char(36)) FROM core.BuildingUnit WHERE BuildingFloorId = '${floorId}' AND Title = ${unitTitle}`);
    if (!unitId) {
      const id = '00000000-0000-0000-0000-000000000000';
      await api('/api/core/BuildingUnit/Add', token, {
        id, buildingFloorId: floorId, title: unitTitle, description: null, telephoneNumbers: null, postalCode: null, isEmpty: false, unitType: 1,
        buildingArea: 80, residancePersons: 2, buildingUnitLocations: [{ buildingUnitId: id, locationId }], buildingUnitElevatorFloors: [],
      });
      unitId = idOf(`SELECT CAST(Id AS char(36)) FROM core.BuildingUnit WHERE BuildingFloorId = '${floorId}' AND Title = ${unitTitle}`);
    }
    unitIds.push(unitId);
  }
  let spaceId = idOf(`SELECT CAST(Id AS char(36)) FROM core.BuildingSpace WHERE BuildingId = '${buildingId}' AND SpaceNumber = N'${spaceNumber}'`);
  if (!spaceId) {
    await api('/api/core/BuildingSpace/Add', token, {
      id: crypto.randomUUID(), buildingId, buildingFloorId: floorId, ownerBuildingUnitId: unitIds[0], spaceType: 1, spaceNature: 1,
      spaceNumber, title: 'PW Fin Space', area: 10, capacity: null, isChargeable: true, isReservable: false, isMembershipEnabled: false,
      accessLevelId: null, buildingSpaceLocations: [], isActive: true, description: null, settingsInJson: null,
    });
    spaceId = idOf(`SELECT CAST(Id AS char(36)) FROM core.BuildingSpace WHERE BuildingId = '${buildingId}' AND SpaceNumber = N'${spaceNumber}'`);
  }
  return { buildingId, floorId, unitIds, spaceId };
}

// Every finance add dialog: its list page, the add button, its first field, and the sections it opens with (no data chosen yet).
export const ADD_DIALOGS = [
  { key: 'receipts', path: '/fin/receipts', first: '#receiptAccountingEntity' },
  { key: 'cashTransfers', path: '/fin/cash-transfers', first: '#cashTransferAccountingEntity' },
  { key: 'partyPayments', path: '/fin/party-payments', first: '#partyPaymentAccountingEntity' },
  { key: 'chargeIssues', path: '/fin/charge-issues', first: '#chargeIssueAccountingEntity' },
  { key: 'fundTransfers', path: '/fin/fund-transfers', first: '#fundTransferAccountingEntity' },
  { key: 'unidentifiedDeposits', path: '/fin/unidentified-deposits', first: '#unidentifiedDepositAccountingEntity' },
  { key: 'lateFeeRuns', path: '/fin/late-fee-runs', first: '#lateFeeRunAccountingEntity' },
  { key: 'buildingDeposits', path: '/fin/building-deposits', first: '#buildingDepositAccountingEntity' },
  { key: 'forgivenesses', path: '/fin/forgivenesses', first: '#forgivenessAccountingEntity' },
  { key: 'chargePlans', path: '/fin/charge-plans', first: '#chargePlanAccountingEntity' },
  { key: 'chequeFates', path: '/fin/cheque-fates', first: '#chequeFateAccountingEntity' },
  { key: 'expenseInvoices', path: '/fin/expense-invoices', first: '#expenseInvoiceAccountingEntity' },
  { key: 'payrolls', path: '/fin/payrolls', first: '#payrollAccountingEntity' },
  { key: 'serviceBillings', path: '/fin/service-billings', first: '#serviceBillingAccountingEntity' },
  { key: 'serviceBillingTypes', path: '/fin/service-billing-types', first: '#serviceBillingTypeAccountingEntity' },
  { key: 'cashAccounts', path: '/fin/cash-accounts', first: '#cashAccountAccountingEntity' },
  { key: 'cheques', path: '/fin/cheques', first: '#chequeAccountingEntity' },
];

// ---------- the open form dialog ----------
export const dialogOf = (page) => page.locator('.dialog-content').last();

/**
 * The titled sections inside a container (a dialog, or the card of a page): each fieldset with its legend, the labels of its
 * fields, the headers of its tables and its check tiles, plus the form items that sit outside every fieldset.
 */
export function readSections(container) {
  return container.evaluate((root) => {
    const clean = (element) => element?.textContent.replace(/\s+/g, ' ').trim() ?? '';
    const sections = [...root.querySelectorAll('fieldset')].map((fieldset) => {
      const box = fieldset.getBoundingClientRect();
      return {
        legend: clean(fieldset.querySelector(':scope > legend')),
        labels: [...fieldset.querySelectorAll('.form-item > label')].map(clean).filter(Boolean),
        headers: [...fieldset.querySelectorAll('th')].map(clean).filter(Boolean),
        tiles: [...fieldset.querySelectorAll('label.cursor-pointer')].map(clean).filter(Boolean),
        box: { top: Math.round(box.top), bottom: Math.round(box.bottom), left: Math.round(box.left), right: Math.round(box.right), width: Math.round(box.width), height: Math.round(box.height) },
      };
    });
    const loose = [...root.querySelectorAll('.form-item')].filter((item) => !item.closest('fieldset')).map((item) => clean(item.querySelector('label') ?? item));
    return { sections, loose };
  });
}

/** The frame of the open form dialog: title, scroll region, save button and the viewport, as pixel boxes. */
export function readFrame(page) {
  return dialogOf(page).evaluate((dialog) => {
    const clean = (element) => element?.textContent.replace(/\s+/g, ' ').trim() ?? '';
    const rect = (element) => {
      if (!element) return null;
      const box = element.getBoundingClientRect();
      return { top: Math.round(box.top), bottom: Math.round(box.bottom), left: Math.round(box.left), right: Math.round(box.right), width: Math.round(box.width), height: Math.round(box.height) };
    };
    const scroller = dialog.querySelector('.form-container');
    const submit = [...dialog.querySelectorAll('button[type=submit]')].at(-1);
    return {
      title: clean(dialog.querySelector('h4')),
      dialog: rect(dialog),
      titleBox: rect(dialog.querySelector('h4')),
      scroller: rect(scroller),
      scrollHeight: scroller?.scrollHeight ?? 0,
      clientHeight: scroller?.clientHeight ?? 0,
      scrollTop: scroller?.scrollTop ?? 0,
      submit: rect(submit),
      submitText: clean(submit),
      submitDisabled: submit?.disabled ?? null,
      innerHeight: window.innerHeight,
      innerWidth: window.innerWidth,
      overflowX: dialog.scrollWidth > dialog.clientWidth + 1,
      scrollerOverflowX: scroller ? scroller.scrollWidth > scroller.clientWidth + 1 : false,
    };
  });
}
