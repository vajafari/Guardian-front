import { AxiosError } from 'axios';
import { httpClient } from './httpClient';
import { UNIDENTIFIED_DEPOSIT_ENDPOINTS } from './config';
import { extractErrorCodes } from './errorCodes';
import {
  UnidentifiedDepositError,
  type UnidentifiedDepositFullInfo,
  type UnidentifiedDepositRequestPayload,
  type UnidentifiedDepositStatus,
} from '../types/unidentifiedDeposit';

const FIN_STATUS_UNIDENTIFIED_DEPOSIT_NOT_FOUND = 37920;
const FIN_STATUS_UNIDENTIFIED_DEPOSIT_IS_IDENTIFIED_AND_CAN_NOT_BE_CANCELLED = 37921;
const FIN_STATUS_UNIDENTIFIED_DEPOSIT_IS_NOT_VALID = 37922;
const FIN_STATUS_CANCEL_REASON_IS_REQUIRED = 37612;

/** GridView row — PascalCase, same convention as every other GridView row. */
export interface UnidentifiedDepositGridRow {
  Id: string;
  DocumentNumber: string;
  DocumentDate: string;
  CashAccountTitle: string;
  Amount: number;
  IdentifiedByReceiptId: string;
  Status: UnidentifiedDepositStatus;
}

function mapUnidentifiedDepositError(err: unknown): UnidentifiedDepositError {
  if (!(err instanceof AxiosError)) {
    return new UnidentifiedDepositError('unknown');
  }
  if (!err.response) {
    return new UnidentifiedDepositError('network-error');
  }
  const errorCodes = extractErrorCodes(err.response.data);
  if (errorCodes.includes(FIN_STATUS_CANCEL_REASON_IS_REQUIRED)) {
    return new UnidentifiedDepositError('cancel-reason-required');
  }
  if (errorCodes.includes(FIN_STATUS_UNIDENTIFIED_DEPOSIT_IS_IDENTIFIED_AND_CAN_NOT_BE_CANCELLED)) {
    return new UnidentifiedDepositError('identified-can-not-cancel');
  }
  if (errorCodes.includes(FIN_STATUS_UNIDENTIFIED_DEPOSIT_IS_NOT_VALID)) {
    return new UnidentifiedDepositError('missing-fields');
  }
  if (errorCodes.includes(FIN_STATUS_UNIDENTIFIED_DEPOSIT_NOT_FOUND)) {
    return new UnidentifiedDepositError('not-found');
  }
  return new UnidentifiedDepositError('unknown');
}

export async function getUnidentifiedDepositById(id: string): Promise<UnidentifiedDepositFullInfo | null> {
  const { data } = await httpClient.get<UnidentifiedDepositFullInfo | null>(UNIDENTIFIED_DEPOSIT_ENDPOINTS.getById(id));
  return data ?? null;
}

function validatePayload(payload: UnidentifiedDepositRequestPayload) {
  if (!payload.accountingEntityId || !payload.documentDate || !payload.cashAccountId || !payload.amount) {
    throw new UnidentifiedDepositError('missing-fields');
  }
}

export async function addUnidentifiedDeposit(payload: UnidentifiedDepositRequestPayload): Promise<UnidentifiedDepositFullInfo> {
  validatePayload(payload);
  try {
    const { data } = await httpClient.post<UnidentifiedDepositFullInfo>(UNIDENTIFIED_DEPOSIT_ENDPOINTS.add, payload);
    return data;
  } catch (err) {
    throw mapUnidentifiedDepositError(err);
  }
}

export async function cancelUnidentifiedDeposit(id: string, cancelReason: string, reversalDate: string | null): Promise<void> {
  if (!cancelReason.trim()) {
    throw new UnidentifiedDepositError('cancel-reason-required');
  }
  try {
    await httpClient.post(UNIDENTIFIED_DEPOSIT_ENDPOINTS.cancel, { id, cancelReason, reversalDate });
  } catch (err) {
    throw mapUnidentifiedDepositError(err);
  }
}

/** Open (OnlyUnidentified) deposits for a given entity — used by Receipt's DepositIdentification picker. */
export async function searchUnidentifiedDepositsByEntity(accountingEntityId: string, onlyUnidentified: boolean): Promise<UnidentifiedDepositFullInfo[]> {
  const { data } = await httpClient.post<UnidentifiedDepositFullInfo[]>(UNIDENTIFIED_DEPOSIT_ENDPOINTS.searchFullInfo, {
    filter: { accountingEntityIds: [accountingEntityId], onlyUnidentified },
  });
  return data;
}
