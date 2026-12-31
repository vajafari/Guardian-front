import { AxiosError } from 'axios';
import { httpClient } from './httpClient';
import { PAYROLL_ENDPOINTS } from './config';
import { extractErrorCodes } from './errorCodes';
import { PayrollError, type PayrollFullInfo, type PayrollRequestPayload, type PayrollStatus } from '../types/payroll';

const FIN_STATUS_PAYROLL_NOT_FOUND = 37770;
const FIN_STATUS_PAYROLL_MUST_HAVE_LINES = 37771;
const FIN_STATUS_PAYROLL_LINE_IS_NOT_VALID = 37772;
const FIN_STATUS_PAYROLL_IS_PAID_AND_CAN_NOT_BE_CANCELLED = 37773;
const FIN_STATUS_PAYROLL_FOR_THIS_MONTH_ALREADY_EXISTS = 37774;
const FIN_STATUS_CANCEL_REASON_IS_REQUIRED = 37612;

/** GridView row — PascalCase, same convention as every other GridView row. */
export interface PayrollGridRow {
  Id: string;
  DocumentNumber: string;
  DocumentDate: string;
  PeriodStart: string;
  FundTitle: string;
  /** The backend sends no title of the building. */
  BuildingId: string;
  TotalSalary: number;
  TotalInsurance: number;
  TotalBonusAccrual: number;
  Status: PayrollStatus;
}

function mapPayrollError(err: unknown): PayrollError {
  if (!(err instanceof AxiosError)) {
    return new PayrollError('unknown');
  }
  if (!err.response) {
    return new PayrollError('network-error');
  }
  const errorCodes = extractErrorCodes(err.response.data);
  if (errorCodes.includes(FIN_STATUS_CANCEL_REASON_IS_REQUIRED)) {
    return new PayrollError('cancel-reason-required');
  }
  if (errorCodes.includes(FIN_STATUS_PAYROLL_IS_PAID_AND_CAN_NOT_BE_CANCELLED)) {
    return new PayrollError('already-paid-can-not-cancel');
  }
  if (errorCodes.includes(FIN_STATUS_PAYROLL_FOR_THIS_MONTH_ALREADY_EXISTS)) {
    return new PayrollError('already-exists-for-month');
  }
  if (
    errorCodes.includes(FIN_STATUS_PAYROLL_MUST_HAVE_LINES) ||
    errorCodes.includes(FIN_STATUS_PAYROLL_LINE_IS_NOT_VALID)
  ) {
    return new PayrollError('missing-fields');
  }
  if (errorCodes.includes(FIN_STATUS_PAYROLL_NOT_FOUND)) {
    return new PayrollError('not-found');
  }
  return new PayrollError('unknown');
}

export async function getPayrollById(id: string): Promise<PayrollFullInfo | null> {
  const { data } = await httpClient.get<PayrollFullInfo | null>(PAYROLL_ENDPOINTS.getById(id));
  return data ?? null;
}

function validatePayload(payload: PayrollRequestPayload) {
  if (!payload.accountingEntityId || !payload.documentDate || !payload.periodStart || !payload.fundId || payload.lines.length === 0) {
    throw new PayrollError('missing-fields');
  }
  if (payload.lines.some((line) => !line.partyId || (!line.salary && !line.insurance && !line.bonusAccrual))) {
    throw new PayrollError('missing-fields');
  }
  const partyIds = payload.lines.map((line) => line.partyId);
  if (new Set(partyIds).size !== partyIds.length) {
    throw new PayrollError('missing-fields');
  }
}

export async function addPayroll(payload: PayrollRequestPayload): Promise<PayrollFullInfo> {
  validatePayload(payload);
  try {
    const { data } = await httpClient.post<PayrollFullInfo>(PAYROLL_ENDPOINTS.add, payload);
    return data;
  } catch (err) {
    throw mapPayrollError(err);
  }
}

export async function cancelPayroll(id: string, cancelReason: string, reversalDate: string | null): Promise<void> {
  if (!cancelReason.trim()) {
    throw new PayrollError('cancel-reason-required');
  }
  try {
    await httpClient.post(PAYROLL_ENDPOINTS.cancel, { id, cancelReason, reversalDate });
  } catch (err) {
    throw mapPayrollError(err);
  }
}
