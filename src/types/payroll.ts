/** FinDocumentStatusEnumeration. Every payroll created by this form is posted directly (Status=2). */
export type PayrollStatus = 1 | 2 | 3;

export interface PayrollLineFullInfo {
  id: string;
  partyId: string;
  partyDisplayName: string;
  salary: number;
  insurance: number;
  bonusAccrual: number;
  description: string | null;
}

/** Row shape from GET /api/fin/Payroll/GetById/{id}. */
export interface PayrollFullInfo {
  id: string;
  accountingEntityId: string;
  accountingEntityTitle: string;
  documentNumber: string;
  documentDate: string;
  status: PayrollStatus;
  periodStart: string;
  fundId: string;
  fundTitle: string;
  buildingId: string | null;
  buildingTitle: string | null;
  totalSalary: number;
  totalInsurance: number;
  totalBonusAccrual: number;
  description: string | null;
  cancelReason: string | null;
  linesFullInfo: PayrollLineFullInfo[];
}

export interface PayrollLinePayload {
  partyId: string;
  salary: number;
  insurance: number;
  bonusAccrual: number;
  description: string | null;
}

export interface PayrollRequestPayload {
  accountingEntityId: string;
  documentDate: string;
  periodStart: string;
  fundId: string;
  buildingId: string | null;
  description: string | null;
  lines: PayrollLinePayload[];
}

export type PayrollErrorCode =
  | 'missing-fields'
  | 'not-found'
  | 'already-paid-can-not-cancel'
  | 'already-exists-for-month'
  | 'cancel-reason-required'
  | 'network-error'
  | 'unknown';

export class PayrollError extends Error {
  code: PayrollErrorCode;

  constructor(code: PayrollErrorCode) {
    super(code);
    this.code = code;
    this.name = 'PayrollError';
  }
}
