import { AxiosError } from 'axios';
import { httpClient } from './httpClient';
import { FORGIVENESS_ENDPOINTS } from './config';
import { extractErrorCodes } from './errorCodes';
import { ForgivenessError, type ForgivenessFullInfo, type ForgivenessKind, type ForgivenessRequestPayload, type ForgivenessStatus } from '../types/forgiveness';

const FIN_STATUS_FORGIVENESS_NOT_FOUND = 37930;
const FIN_STATUS_FORGIVENESS_IS_NOT_VALID = 37931;
const FIN_STATUS_CANCEL_REASON_IS_REQUIRED = 37612;

/** GridView row — PascalCase, same convention as every other GridView row. */
export interface ForgivenessGridRow {
  Id: string;
  DocumentNumber: string;
  DocumentDate: string;
  PartyDisplayName: string;
  ForgivenessKind: ForgivenessKind;
  Amount: number;
  Status: ForgivenessStatus;
}

function mapForgivenessError(err: unknown): ForgivenessError {
  if (!(err instanceof AxiosError)) {
    return new ForgivenessError('unknown');
  }
  if (!err.response) {
    return new ForgivenessError('network-error');
  }
  const errorCodes = extractErrorCodes(err.response.data);
  if (errorCodes.includes(FIN_STATUS_CANCEL_REASON_IS_REQUIRED)) {
    return new ForgivenessError('cancel-reason-required');
  }
  if (errorCodes.includes(FIN_STATUS_FORGIVENESS_IS_NOT_VALID)) {
    return new ForgivenessError('missing-fields');
  }
  if (errorCodes.includes(FIN_STATUS_FORGIVENESS_NOT_FOUND)) {
    return new ForgivenessError('not-found');
  }
  return new ForgivenessError('unknown');
}

export async function getForgivenessById(id: string): Promise<ForgivenessFullInfo | null> {
  const { data } = await httpClient.get<ForgivenessFullInfo | null>(FORGIVENESS_ENDPOINTS.getById(id));
  return data ?? null;
}

function validatePayload(payload: ForgivenessRequestPayload) {
  if (!payload.accountingEntityId || !payload.documentDate || !payload.partyId || !payload.forgivenessKind || !payload.description.trim()) {
    throw new ForgivenessError('missing-fields');
  }
  if (payload.lines.length === 0 || payload.lines.some((line) => !line.receivableId || !line.amount)) {
    throw new ForgivenessError('missing-fields');
  }
}

export async function addForgiveness(payload: ForgivenessRequestPayload): Promise<ForgivenessFullInfo> {
  validatePayload(payload);
  try {
    const { data } = await httpClient.post<ForgivenessFullInfo>(FORGIVENESS_ENDPOINTS.add, payload);
    return data;
  } catch (err) {
    throw mapForgivenessError(err);
  }
}

export async function cancelForgiveness(id: string, cancelReason: string, reversalDate: string | null): Promise<void> {
  if (!cancelReason.trim()) {
    throw new ForgivenessError('cancel-reason-required');
  }
  try {
    await httpClient.post(FORGIVENESS_ENDPOINTS.cancel, { id, cancelReason, reversalDate });
  } catch (err) {
    throw mapForgivenessError(err);
  }
}
