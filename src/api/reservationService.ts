import { AxiosError } from 'axios';
import { httpClient } from './httpClient';
import { RSV_RESERVATION_ENDPOINTS } from './config';
import { extractErrorCodes } from './errorCodes';
import type { PersonAndDeviceOperationResult } from '../types/guardianControllerBoard';
import {
  ReservationError,
  type ReservationErrorCode,
  type ReservationFullInfo,
  type ReservationSavePayload,
  type ReservationSearchFilter,
  type ReservationSlot,
} from '../types/reservation';

const CODE_TO_ERROR: Array<[number, ReservationErrorCode]> = [
  [39100, 'not-found'],
  [39101, 'setting-not-found'],
  [39102, 'space-not-active'],
  [39002, 'space-not-reservable'],
  [39103, 'slot-count-invalid'],
  [39104, 'slots-not-available'],
  [39105, 'in-the-past'],
  [39106, 'beyond-max-days-ahead'],
  [39107, 'overlaps-another'],
  [39108, 'reserver-not-resident'],
  [39109, 'person-not-in-contract'],
  [39110, 'person-not-active'],
  [39111, 'gender-does-not-fit'],
  [39112, 'cannot-be-cancelled'],
  [39113, 'cancel-deadline-passed'],
  [39114, 'slot-range-invalid'],
  [39115, 'not-pending'],
  [39116, 'start-passed'],
  [39117, 'reject-reason-required'],
  [39120, 'calendar-change-hits-reservations'],
];

export function mapReservationError(err: unknown): ReservationError {
  if (!(err instanceof AxiosError)) return new ReservationError('unknown');
  if (!err.response) return new ReservationError('network-error');
  const codes = extractErrorCodes(err.response.data);
  const match = CODE_TO_ERROR.find(([code]) => codes.includes(code));
  return new ReservationError(match ? match[1] : 'unknown');
}

export async function getReservationById(id: string): Promise<ReservationFullInfo | null> {
  const { data } = await httpClient.get<ReservationFullInfo | ''>(RSV_RESERVATION_ENDPOINTS.getById(id));
  return data || null;
}

export async function searchReservations(filter: ReservationSearchFilter): Promise<ReservationFullInfo[]> {
  const { data } = await httpClient.post<ReservationFullInfo[]>(RSV_RESERVATION_ENDPOINTS.search, { filter });
  return data;
}

/** Range is capped at 62 days by the backend (39114). */
export async function searchReservationSlots(buildingSpaceId: string, fromDate: string, toDate: string): Promise<ReservationSlot[]> {
  try {
    const { data } = await httpClient.post<ReservationSlot[]>(RSV_RESERVATION_ENDPOINTS.slotSearch, { buildingSpaceId, fromDate, toDate });
    return data;
  } catch (err) {
    throw mapReservationError(err);
  }
}

export async function addReservation(payload: ReservationSavePayload): Promise<PersonAndDeviceOperationResult[]> {
  try {
    const { data } = await httpClient.post<PersonAndDeviceOperationResult[]>(RSV_RESERVATION_ENDPOINTS.add, payload);
    return data ?? [];
  } catch (err) {
    throw mapReservationError(err);
  }
}

export async function cancelReservation(id: string, cancelReason: string | null): Promise<PersonAndDeviceOperationResult[]> {
  try {
    const { data } = await httpClient.post<PersonAndDeviceOperationResult[]>(RSV_RESERVATION_ENDPOINTS.cancel, { id, cancelReason });
    return data ?? [];
  } catch (err) {
    throw mapReservationError(err);
  }
}

export async function approveReservation(id: string): Promise<PersonAndDeviceOperationResult[]> {
  try {
    const { data } = await httpClient.post<PersonAndDeviceOperationResult[]>(RSV_RESERVATION_ENDPOINTS.approve(id));
    return data ?? [];
  } catch (err) {
    throw mapReservationError(err);
  }
}

export async function rejectReservation(id: string, rejectReason: string): Promise<void> {
  if (!rejectReason.trim()) throw new ReservationError('reject-reason-required');
  try {
    await httpClient.post(RSV_RESERVATION_ENDPOINTS.reject, { id, rejectReason });
  } catch (err) {
    throw mapReservationError(err);
  }
}
