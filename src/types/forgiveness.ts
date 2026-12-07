/** ForgivenessKindEnumeration. 1 = Forgiveness, 2 = WriteOff. */
export type ForgivenessKind = 1 | 2;

/** FinDocumentStatusEnumeration. Every forgiveness created by this form is posted directly (Status=2). */
export type ForgivenessStatus = 1 | 2 | 3;

export interface ForgivenessLineFullInfo {
  id: string;
  receivableId: string;
  receivableTitle: string;
  receivableDueDate: string;
  amount: number;
}

/** Row shape from GET /api/fin/Forgiveness/GetById/{id}. */
export interface ForgivenessFullInfo {
  id: string;
  accountingEntityId: string;
  accountingEntityTitle: string;
  documentNumber: string;
  documentDate: string;
  status: ForgivenessStatus;
  forgivenessKind: ForgivenessKind;
  partyId: string;
  partyDisplayName: string;
  amount: number;
  description: string | null;
  cancelReason: string | null;
  linesFullInfo: ForgivenessLineFullInfo[];
}

export interface ForgivenessLinePayload {
  receivableId: string;
  amount: number;
}

export interface ForgivenessRequestPayload {
  accountingEntityId: string;
  documentDate: string;
  forgivenessKind: ForgivenessKind;
  partyId: string;
  description: string;
  lines: ForgivenessLinePayload[];
}

export type ForgivenessErrorCode =
  | 'missing-fields'
  | 'not-found'
  | 'cancel-reason-required'
  | 'network-error'
  | 'unknown';

export class ForgivenessError extends Error {
  code: ForgivenessErrorCode;

  constructor(code: ForgivenessErrorCode) {
    super(code);
    this.code = code;
    this.name = 'ForgivenessError';
  }
}
