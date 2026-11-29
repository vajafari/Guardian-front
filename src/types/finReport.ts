/** FinDebtorReportModeEnumeration. */
export type DebtorMode = 1 | 2 | 3; // 1 OverdueDebtors, 2 AllDebtors, 3 Creditors

/** FinStatementRowGroupEnumeration. */
export type StatementRowGroup = 1 | 2; // 1 Debt (1210 receivable), 2 Deposit (2150)

/** GET DebtorGridView row — PascalCase, matches DtoFinReportDebtorRow. */
export interface DebtorGridRow {
  PartyId: string;
  PartyDisplayName: string;
  BuildingUnitId: string | null;
  BuildingUnitTitle: string;
  BuildingSpaceId: string | null;
  BuildingSpaceTitle: string;
  BuildingId: string | null;
  BuildingTitle: string;
  OpenAmount: number;
  OverdueAmount: number;
  OldestDueDate: string | null;
  OldestPeriodStart: string | null;
  OpenChargeMonths: number;
  OpenLateFeeAmount: number;
  LateFeeUntilAsOfDate: string | null;
}

/** GET StatementGridView row — PascalCase, flattened subset of DtoFinReportStatementRow rendered this pass. */
export interface StatementGridRow {
  JournalLineId: string;
  EntryDate: string;
  SourceDocumentNumber: string;
  RowGroup: StatementRowGroup;
  Description: string;
  Debit: number;
  Credit: number;
  Balance: number;
  DepositBalance: number;
  HasPendingCheque: boolean;
}

/** GET StatementSummary party breakdown row — camelCase, matches DtoFinReportStatementParty. */
export interface StatementSummaryParty {
  partyId: string;
  partyDisplayName: string;
  openAmount: number;
  overdueAmount: number;
}

/** GET StatementSummary response — camelCase, matches DtoFinReportStatementSummary (PendingCheques omitted this pass). */
export interface StatementSummary {
  asOfDate: string;
  openAmount: number;
  overdueAmount: number;
  notDueAmount: number;
  creditAmount: number;
  depositHeldAmount: number;
  pendingChequeAmount: number;
  parties: StatementSummaryParty[];
}

import type { FinAccountType } from './finReferenceData';
import type { ExpenseInvoiceFullInfo } from './expenseInvoice';
import type { PartyPaymentFullInfo } from './partyPayment';
import type { ChequeFullInfo } from './cheque';
import type { ChargeTargetKind, ChargeModelKind, ChargeSplitMethod } from './chargeComponent';

/** FinExpenseReportGroupByEnumeration. */
export type ExpenseGroupByMode = 1 | 2 | 3 | 4; // 1 CostCategory, 2 Party, 3 FiscalPeriod, 4 BuildingSpace

/** GET ExpenseGroupGridView row — PascalCase, matches DtoFinReportExpenseGroupRow. */
export interface ExpenseGroupRow {
  GroupId: string | null;
  GroupTitle: string;
  GroupStartDate: string | null;
  Amount: number;
  LineCount: number;
}

/** GET BudgetGridView row — PascalCase, matches DtoFinReportBudgetRow. */
export interface BudgetRow {
  ChargeComponentId: string;
  ComponentTitle: string;
  CostCategoryId: string;
  CostCategoryTitle: string;
  FundId: string;
  FundTitle: string;
  BudgetAmount: number;
  IssuedAmount: number;
  ActualAmount: number;
  Difference: number;
}

/** GET SpaceProfitGridView row — PascalCase, matches DtoFinReportSpaceProfitRow. */
export interface SpaceProfitRow {
  BuildingSpaceId: string;
  BuildingSpaceTitle: string;
  IncomeAmount: number;
  ExpenseAmount: number;
  NetAmount: number;
}

/** FinFundTypeEnumeration. */
export type FundType = 1 | 2 | 3; // 1 Operating, 2 Reserve, 3 Other

/** Nested in GET Funds response — camelCase, matches DtoFinReportFundRow. */
export interface FundReportRow {
  fundId: string;
  fundTitle: string;
  fundType: FundType;
  openingBalance: number;
  inflow: number;
  outflow: number;
  closingBalance: number;
}

/** Nested in GET Funds response — camelCase, matches DtoFinReportCashAccountRow. */
export interface CashAccountReportRow {
  cashAccountId: string;
  title: string;
  cashAccountType: 1 | 2 | 3; // 1 Bank, 2 CashBox, 3 PettyCash
  balance: number;
}

/** GET Funds response — camelCase, matches DtoFinReportFunds. */
export interface FundsSummary {
  dateFrom: string | null;
  dateTo: string;
  funds: FundReportRow[];
  cashAccounts: CashAccountReportRow[];
  fundsTotal: number;
  assetsTotal: number;
  liabilitiesTotal: number;
  untaggedFundAmount: number;
  difference: number;
}

/** GET ChequeGridView row — PascalCase, matches DtoFinReportChequeRow. */
export interface ChequeReportRow {
  ChequeId: string;
  ChequeDirection: 1 | 2; // 1 Received, 2 Issued
  ChequeNumber: string;
  SayadId: string | null;
  BankName: string | null;
  PartyId: string;
  PartyDisplayName: string;
  CashAccountTitle: string | null;
  DueDate: string;
  DaysToDue: number;
  Amount: number;
  ClearedAmount: number | null;
  Status: 1 | 2 | 3 | 4 | 5 | 6;
  SourceDocumentType: number | null;
  SourceDocumentNumber: string;
}

/** GET PartyLedgerGridView row — PascalCase, matches DtoFinReportPartyRow. Negative Balance = we're owed. */
export interface PartyLedgerRow {
  JournalLineId: string;
  EntryDate: string;
  SourceDocumentType: number | null;
  SourceDocumentNumber: string;
  AccountCode: number;
  AccountTitle: string;
  Description: string;
  ChequeId: string | null;
  ChequeNumber: string;
  Debit: number;
  Credit: number;
  Balance: number;
}

/** GET PartyLedgerSummary response — camelCase, matches DtoFinReportPartySummary (always as-of-today). */
export interface PartyLedgerSummary {
  partyId: string;
  balance: number;
  openInvoiceAmount: number;
  unsettledPaymentAmount: number;
  pendingChequeAmount: number;
  openInvoices: ExpenseInvoiceFullInfo[];
  unsettledPayments: PartyPaymentFullInfo[];
  pendingCheques: ChequeFullInfo[];
}

/** Nested in GET ChargeIssue/{id} response — camelCase, matches DtoFinReportChargeIssueComponentRow. */
export interface ChargeIssueReportComponentRow {
  chargeComponentId: string;
  title: string;
  targetKind: ChargeTargetKind;
  modelKind: ChargeModelKind;
  splitMethod: ChargeSplitMethod;
  costCategoryTitle: string;
  fundTitle: string;
  effectiveAmount: number;
  issuedTotal: number;
  roundingDifference: number;
  itemCount: number;
  isOverridden: boolean;
}

/** Nested in GET ChargeIssue/{id} response — camelCase, matches DtoFinReportChargeIssueRentRow. */
export interface ChargeIssueReportRentRow {
  receivableId: string;
  buildingUnitTitle: string | null;
  buildingSpaceTitle: string | null;
  partyDisplayName: string;
  amount: number;
  dueDate: string;
  status: number;
}

/** Nested in GET ChargeIssue/{id} response — camelCase, matches DtoFinReportChargeIssueSkippedRow. */
export interface ChargeIssueReportSkippedRow {
  buildingUnitTitle: string | null;
  buildingSpaceTitle: string | null;
  skipReason: string;
}

/** GET ChargeIssue/{id} response — camelCase, matches DtoFinReportChargeIssue (ChargeIssue field omitted, already covered by ChargeIssueFullInfo). */
export interface ChargeIssueReportData {
  unitComponents: ChargeIssueReportComponentRow[];
  spaceComponents: ChargeIssueReportComponentRow[];
  rents: ChargeIssueReportRentRow[];
  skippedItems: ChargeIssueReportSkippedRow[];
  chargeTotal: number;
  rentTotal: number;
}

/** GET TrialBalanceGridView row — PascalCase, matches DtoFinReportTrialBalanceRow. No account picker — lists every account. */
export interface TrialBalanceRow {
  AccountId: string;
  AccountCode: number;
  AccountTitle: string;
  AccountType: FinAccountType;
  DebitTotal: number;
  CreditTotal: number;
  DebitBalance: number;
  CreditBalance: number;
}

/** FiscalYearStatusEnumeration. */
export type FiscalYearStatus = 1 | 2; // 1 Open, 2 Closed

/** Nested in GET Annual response — camelCase, matches DtoFiscalYear (subset used by the report). */
export interface AnnualFiscalYear {
  id: string;
  title: string;
  startDate: string;
  endDate: string;
  status: FiscalYearStatus;
}

/** Nested in GET Annual response — camelCase, matches DtoFinReportAmountRow. */
export interface AnnualAmountRow {
  title: string;
  amount: number;
}

/** Nested in GET Annual response — camelCase, matches DtoFinReportAnnualFund. */
export interface AnnualFundRow {
  fundId: string;
  fundTitle: string;
  fundType: FundType;
  openingBalance: number;
  incomes: AnnualAmountRow[];
  totalIncome: number;
  expenses: AnnualAmountRow[];
  totalExpense: number;
  transfersIn: number;
  transfersOut: number;
  closingBalance: number;
}

/** Nested in GET Annual response — camelCase, matches DtoFinReportServiceBillingTypeRow. */
export interface AnnualServiceBillingTypeRow {
  serviceBillingTypeId: string;
  serviceBillingTypeTitle: string;
  billingCount: number;
  amount: number;
}

/** Nested in GET Annual response — camelCase, matches DtoFinReportYearEndDebtorRow. */
export interface AnnualYearEndDebtorRow {
  partyId: string;
  partyDisplayName: string;
  buildingUnitId: string | null;
  buildingUnitTitle: string | null;
  buildingSpaceId: string | null;
  buildingSpaceTitle: string | null;
  balance: number;
}

/** Nested in GET Annual response — camelCase, matches DtoFinReportBudgetRow (same Dto as BudgetGridView's row, embedded here instead of paged). */
export interface AnnualBudgetRow {
  chargeComponentId: string;
  componentTitle: string;
  costCategoryId: string;
  costCategoryTitle: string;
  fundId: string;
  fundTitle: string;
  budgetAmount: number;
  issuedAmount: number;
  actualAmount: number;
  difference: number;
}

/** GET Annual response (Pa: fiscalYearId) — camelCase, matches DtoFinReportAnnual. */
export interface AnnualReportData {
  fiscalYear: AnnualFiscalYear;
  accountingEntityTitle: string;
  funds: AnnualFundRow[];
  untaggedFund: AnnualFundRow | null;
  budget: AnnualBudgetRow[];
  serviceBillingsByType: AnnualServiceBillingTypeRow[];
  debtors: AnnualYearEndDebtorRow[];
  debtorsTotal: number;
  reserveBalance: number;
}

/** GET LedgerGridView row — PascalCase, matches DtoFinReportLedgerRow. Requires a single accountId — same running-balance shape as Statement/PartyLedger. */
export interface LedgerRow {
  JournalLineId: string;
  JournalEntryId: string;
  EntryNumber: string | null;
  EntryDate: string;
  EntryKind: number;
  SourceDocumentType: number | null;
  SourceDocumentNumber: string;
  Description: string;
  PartyDisplayName: string;
  BuildingUnitTitle: string;
  BuildingSpaceTitle: string;
  FundTitle: string;
  CostCategoryTitle: string;
  BuildingTitle: string;
  CashAccountTitle: string;
  ChequeNumber: string;
  Debit: number;
  Credit: number;
  Balance: number;
}
