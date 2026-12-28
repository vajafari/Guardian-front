import { AxiosError } from 'axios';
import { httpClient } from './httpClient';
import { RSV_RESERVATION_ENDPOINTS } from './config';
import { extractErrorCodes } from './errorCodes';
import type { PersonAndDeviceOperationResult } from '../types/guardianControllerBoard';
import {
  ReservationError,
  type ReservationErrorCode,
  type MyReservationSavePayload,
  type MyReservationSpace,
  type ReservationFullInfo,
  type ReservationSavePayload,
  type ReservationSearchFilter,
  type ReservationSlot,
  type ReservationStatus,
} from '../types/reservation';
import type { CalendarSavePayload, CalendarTemplateSavePayload } from '../types/calendar';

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
  [39119, 'not-principal'],
  [39120, 'calendar-change-hits-reservations'],
  [39023, 'unit-not-in-accounting-entity'],
  [4506, 'unit-not-found'],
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

export async function getMyReservationSpaces(): Promise<MyReservationSpace[]> {
  const { data } = await httpClient.get<MyReservationSpace[]>(RSV_RESERVATION_ENDPOINTS.mySpaces);
  return data;
}

/** Same as the manager slot search, but another household's reservation only shows its status (no id, no name). */
export async function searchMyReservationSlots(buildingSpaceId: string, fromDate: string, toDate: string): Promise<ReservationSlot[]> {
  try {
    const { data } = await httpClient.post<ReservationSlot[]>(RSV_RESERVATION_ENDPOINTS.mySlotSearch, { buildingSpaceId, fromDate, toDate });
    return data;
  } catch (err) {
    throw mapReservationError(err);
  }
}

/** Returns the created reservation's status: 1 = waiting for approval, 2 = confirmed. */
export async function addMyReservation(payload: MyReservationSavePayload): Promise<ReservationStatus> {
  try {
    const { data } = await httpClient.post<{ status: ReservationStatus }>(RSV_RESERVATION_ENDPOINTS.myAdd, payload);
    return data.status;
  } catch (err) {
    throw mapReservationError(err);
  }
}

export async function searchMyReservations(filter: ReservationSearchFilter): Promise<ReservationFullInfo[]> {
  const { data } = await httpClient.post<ReservationFullInfo[]>(RSV_RESERVATION_ENDPOINTS.mySearch, { filter });
  return data;
}

export async function cancelMyReservation(id: string, cancelReason: string | null): Promise<void> {
  try {
    await httpClient.post(RSV_RESERVATION_ENDPOINTS.myCancel, { id, cancelReason });
  } catch (err) {
    throw mapReservationError(err);
  }
}

/** Future reservations a space-calendar save would hit; for a delete send the calendar with isActive: false. */
export async function searchCalendarConflicts(calendar: CalendarSavePayload): Promise<ReservationFullInfo[]> {
  const { data } = await httpClient.post<ReservationFullInfo[]>(RSV_RESERVATION_ENDPOINTS.calendarConflictSearch, calendar);
  return data;
}

export async function searchCalendarTemplateConflicts(template: CalendarTemplateSavePayload): Promise<ReservationFullInfo[]> {
  const { data } = await httpClient.post<ReservationFullInfo[]>(RSV_RESERVATION_ENDPOINTS.calendarTemplateConflictSearch, template);
  return data;
}
