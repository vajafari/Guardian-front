/** FinDocumentStatusEnumeration. Every deposit created by this form is posted directly (Status=2). */
export type UnidentifiedDepositStatus = 1 | 2 | 3;

/** Row shape from GET /api/fin/UnidentifiedDeposit/GetById/{id}. */
export interface UnidentifiedDepositFullInfo {
  id: string;
  accountingEntityId: string;
  accountingEntityTitle: string;
  documentNumber: string;
  documentDate: string;
  status: UnidentifiedDepositStatus;
  cashAccountId: string;
  cashAccountTitle: string;
  amount: number;
  bankReference: string | null;
  description: string | null;
  identifiedByReceiptId: string | null;
  cancelReason: string | null;
}

export interface UnidentifiedDepositRequestPayload {
  accountingEntityId: string;
  documentDate: string;
  cashAccountId: string;
  amount: number;
  bankReference: string | null;
  description: string | null;
}

export type UnidentifiedDepositErrorCode =
  | 'missing-fields'
  | 'not-found'
  | 'identified-can-not-cancel'
  | 'cancel-reason-required'
  | 'network-error'
  | 'unknown';

export class UnidentifiedDepositError extends Error {
  code: UnidentifiedDepositErrorCode;

  constructor(code: UnidentifiedDepositErrorCode) {
    super(code);
    this.code = code;
    this.name = 'UnidentifiedDepositError';
  }
}
