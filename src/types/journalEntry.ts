/** JournalEntryKindEnumeration. */
export type JournalEntryKind = 1 | 2 | 3 | 4; // 1 Normal, 2 Opening, 3 Closing, 4 Reversal

/** JournalEntryStatusEnumeration. */
export type JournalEntryStatus = 1 | 2; // 1 Draft, 2 Posted

/** GET JournalEntry/GridView row — PascalCase, matches DtoJournalEntryFullInfo. No Pa param — plain C/S GridView filtering, scoped to the current user's accounting entities server-side. */
export interface JournalEntryGridRow {
  Id: string;
  AccountingEntityTitle: string;
  FiscalYearTitle: string;
  EntryNumber: number | null;
  EntryDate: string;
  EntryKind: JournalEntryKind;
  Status: JournalEntryStatus;
  Description: string;
  SourceDocumentType: number | null;
  PostingRuleTitle: string | null;
  TotalDebit: number;
  TotalCredit: number;
  LineCount: number;
  ReversedByEntryNumber: number | null;
}

/** Nested in GET JournalEntry/GetById response — camelCase, matches DtoJournalLineFullInfo. */
export interface JournalLineFullInfo {
  id: string;
  journalEntryId: string;
  lineNumber: number;
  accountId: string;
  accountCode: number;
  accountTitle: string;
  debit: number;
  credit: number;
  description: string;
  partyId: string | null;
  partyDisplayName: string | null;
  buildingUnitId: string | null;
  buildingUnitTitle: string | null;
  buildingSpaceId: string | null;
  buildingSpaceTitle: string | null;
  fundId: string | null;
  fundTitle: string | null;
  costCategoryId: string | null;
  costCategoryTitle: string | null;
  buildingId: string | null;
  buildingTitle: string | null;
  cashAccountId: string | null;
  cashAccountTitle: string | null;
  chequeId: string | null;
  chequeNumber: string | null;
}

/** GET JournalEntry/GetById response — camelCase, matches DtoJournalEntryFullInfo (includeLinesFullInfo: true). */
export interface JournalEntryDetail {
  id: string;
  accountingEntityId: string;
  accountingEntityTitle: string;
  fiscalYearId: string;
  fiscalYearTitle: string;
  entryNumber: number | null;
  entryDate: string;
  entryKind: JournalEntryKind;
  status: JournalEntryStatus;
  description: string;
  sourceDocumentType: number | null;
  sourceDocumentId: string | null;
  postingRuleId: string | null;
  postingRuleTitle: string | null;
  reversalOfJournalEntryId: string | null;
  postedAt: string | null;
  totalDebit: number;
  totalCredit: number;
  lineCount: number;
  reversedByJournalEntryId: string | null;
  reversedByEntryNumber: number | null;
  linesFullInfo: JournalLineFullInfo[];
}
