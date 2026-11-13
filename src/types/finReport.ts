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
