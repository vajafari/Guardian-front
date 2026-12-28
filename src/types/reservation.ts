import type { CalendarAudience } from './calendar';
import type { PersonAndDeviceOperationResult } from './guardianControllerBoard';
import type { ReservationSetting } from './rsvSetting';

/** ReservationStatusEnumeration. */
export type ReservationStatus = 1 | 2 | 3 | 4 | 5 | 6; // Pending, Confirmed, Rejected, Cancelled, Expired, Finished
/** ReservationRequestSourceEnumeration. */
export type ReservationRequestSource = 1 | 2; // Manager, Resident

export interface ReservationPersonFullInfo {
  personId: string;
  personFullName: string;
}

/** Matches DtoReservationFullInfo — camelCase. Persons are only filled by GetById/MySearch. */
export interface ReservationFullInfo {
  id: string;
  buildingSpaceId: string;
  buildingSpaceTitle: string;
  buildingSpaceNumber: string;
  buildingId: string;
  reserverPersonId: string;
  reserverFullName: string;
  buildingUnitId: string;
  buildingUnitTitle: string;
  contractId: string;
  startDateTime: string;
  endDateTime: string;
  slotCount: number;
  slotPrice: number;
  amount: number;
  status: ReservationStatus;
  requestSource: ReservationRequestSource;
  description: string | null;
  cancelReason: string | null;
  rejectReason: string | null;
  depositAmount: number | null;
  reservationPersonsFullInfo: ReservationPersonFullInfo[];
}

/** Matches DtoReservationSlot — a slot nobody holds has no reservationId. */
export interface ReservationSlot {
  startDateTime: string;
  endDateTime: string;
  audience: CalendarAudience | null;
  reservationId: string | null;
  reservationStatus: ReservationStatus | null;
  reserverFullName: string | null;
}

export interface ReservationSearchFilter {
  buildingSpaceIds?: string[];
  statuses?: ReservationStatus[];
  timeFrom?: string;
  timeTo?: string;
}

/** POST Reservation/Add body — a manager reservation is confirmed immediately. */
export interface ReservationSavePayload {
  buildingSpaceId: string;
  reserverPersonId: string;
  buildingUnitId: string;
  startDateTime: string;
  slotCount: number;
  personIds: string[];
  description: string | null;
}

export type ReservationErrorCode =
  | 'not-found'
  | 'setting-not-found'
  | 'space-not-active'
  | 'space-not-reservable'
  | 'slot-count-invalid'
  | 'slots-not-available'
  | 'in-the-past'
  | 'beyond-max-days-ahead'
  | 'overlaps-another'
  | 'reserver-not-resident'
  | 'person-not-in-contract'
  | 'person-not-active'
  | 'gender-does-not-fit'
  | 'cannot-be-cancelled'
  | 'cancel-deadline-passed'
  | 'slot-range-invalid'
  | 'not-pending'
  | 'start-passed'
  | 'reject-reason-required'
  | 'not-principal'
  | 'calendar-change-hits-reservations'
  | 'unit-not-in-accounting-entity'
  | 'unit-not-found'
  | 'network-error'
  | 'unknown';

export class ReservationError extends Error {
  code: ReservationErrorCode;
  constructor(code: ReservationErrorCode) {
    super(code);
    this.code = code;
    this.name = 'ReservationError';
  }
}

export type ReservationDeviceResults = PersonAndDeviceOperationResult[];

/** Reservation/MySpaces item — the space's setting joined with its titles (DtoReservationSettingFullInfo). */
export interface MyReservationSpace extends ReservationSetting {
  buildingSpaceTitle: string;
  buildingSpaceNumber: string;
  buildingId: string;
  buildingTitle: string;
}

/** POST Reservation/MyAdd body — the reserver is the current user's person. */
export type MyReservationSavePayload = Omit<ReservationSavePayload, 'reserverPersonId'>;
