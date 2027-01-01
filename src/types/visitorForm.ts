import type { CarPlateType } from './car';
import type { PersonAndDeviceOperationResult } from './guardianControllerBoard';
import type { VisitorIdentificationType } from './visitorSetting';

/** VisitorFormStatusEnumeration: 1 waiting for approval, 2 confirmed, 3 rejected, 4 cancelled, 5 expired (never approved in time), 6 finished. */
export type VisitorFormStatus = 1 | 2 | 3 | 4 | 5 | 6;
export const VISITOR_FORM_STATUSES: readonly VisitorFormStatus[] = [1, 2, 3, 4, 5, 6];

/** Only a form that is waiting or confirmed, and whose time has not passed, can be edited or cancelled. */
export const isVisitorFormOpen = (status: VisitorFormStatus): boolean => status === 1 || status === 2;

/** VisitorIdentificationTypeEnumeration: the guest gets nothing of the devices, a card that comes back, a QR code for the reader of the door, or is known by the face. */
export const NO_IDENTIFICATION = 1;
export const CARD = 2;
export const QR_CODE = 3;
export const FACE = 4;
/** The QR code of a form is there once it is confirmed, and until its time has passed. */
export const hasVisitorFormQrCode = ({ status, identificationType }: Pick<VisitorForm, 'status' | 'identificationType'>): boolean =>
  status === 2 && identificationType === QR_CODE;

/** A unit or a space that accepts guests: it has a guest access level. Exactly one of the two ids is filled. */
export interface VisitorFormPlace {
  buildingUnitId: string | null;
  buildingSpaceId: string | null;
  title: string;
  buildingId: string;
  buildingTitle: string;
  buildingFloorTitle: string | null;
  /** The guest may bring cars. */
  acceptsVisitorCars: boolean;
  /** The park place group of the building for the cars of guests; the cars get it when nobody chooses another one. */
  visitorParkPlaceGroupId: string | null;
  visitorParkPlaceGroupTitle: string | null;
  visitorParkingTitle: string | null;
}

/** A car of a guest is known by its plate only. */
export interface VisitorFormCar {
  plateString: string;
  plateType: CarPlateType;
}

/** GET /api/core/VisitorForm/GetById/{id}. The rows of the grids have the same fields, in Pascal case. */
export interface VisitorForm {
  id: string;
  buildingUnitId: string | null;
  buildingSpaceId: string | null;
  buildingId: string;
  buildingTitle: string;
  buildingFloorTitle: string | null;
  /** Title of the unit (its number) or of the space. */
  placeTitle: string;
  firstName: string | null;
  lastName: string | null;
  fullName: string;
  mobileNumber: string | null;
  startDateTime: string;
  endDateTime: string;
  isRecurring: boolean;
  /** First and last day on which a visit of a recurring form starts. */
  recurringStartDate: string | null;
  recurringEndDate: string | null;
  /** Sum of the day flags: Saturday 1, Sunday 2, … Friday 64 (`utils/visitorRecurrence`). */
  recurringWeekDays: number | null;
  /** hour*100+minute on the clock of the building; an end before the start is on the next morning. */
  recurringStartTime: number | null;
  recurringEndTime: number | null;
  status: VisitorFormStatus;
  identificationType: VisitorIdentificationType;
  /** Number of the card, or the text that the user gave the QR code (without one the number of the guest is the text). */
  identificationCardValue: string | null;
  /** Of a form with a card: whether it is back. null without a card. */
  isCardReturned: boolean | null;
  cardReturnedAt: string | null;
  cardReturnedByUsername: string | null;
  cardReturnedByPersonFullName: string | null;
  /** Only in `GetById`. */
  cars?: VisitorFormCar[];
  /** The plates, with «، » between them. */
  carPlates: string | null;
  /** The park place group that all cars of the guest count in. */
  parkPlaceGroupId: string | null;
  parkPlaceGroupTitle: string | null;
  parkingTitle: string | null;
  description: string | null;
  /** The resident who asked for the guest in «میهمان‌های من»; null for a form of the staff. */
  residentPersonId: string | null;
  residentPersonFullName: string | null;
  /** When and by whom the request was approved or rejected. */
  reviewedAt: string | null;
  reviewedByUsername: string | null;
  reviewedByPersonFullName: string | null;
  rejectReason: string | null;
  insertedAt: string;
  insertedByUsername: string | null;
  insertedByPersonFullName: string | null;
  cancelledAt: string | null;
  cancelledByUsername: string | null;
  cancelledByPersonFullName: string | null;
  cancelReason: string | null;
}

/** Row of GET /api/core/VisitorForm/GridViewData and of MyGridViewData, which leaves the user names out. */
export interface VisitorFormGridRow {
  Id: string;
  BuildingUnitId: string | null;
  BuildingSpaceId: string | null;
  FullName: string;
  BuildingTitle: string;
  BuildingFloorTitle: string | null;
  PlaceTitle: string;
  MobileNumber: string | null;
  StartDateTime: string;
  EndDateTime: string;
  IsRecurring: boolean;
  RecurringWeekDays: number | null;
  RecurringStartTime: number | null;
  RecurringEndTime: number | null;
  Status: VisitorFormStatus;
  IdentificationType: VisitorIdentificationType;
  /** Left out of the grid of a resident. */
  IdentificationCardValue?: string | null;
  IsCardReturned: boolean | null;
  CarPlates: string | null;
  ParkPlaceGroupId: string | null;
  ParkPlaceGroupTitle: string | null;
  ParkingTitle: string | null;
  ResidentPersonFullName: string | null;
  ReviewedAt: string | null;
  ReviewedByUsername: string | null;
  ReviewedByPersonFullName: string | null;
  RejectReason: string | null;
  InsertedByUsername: string | null;
  InsertedByPersonFullName: string | null;
  Description: string | null;
}

/** Body of POST /api/core/VisitorForm/Save/{editMode} and of MyAdd. A normal form has the two date-times, a recurring one the days and the hours. */
export interface VisitorFormSavePayload {
  id?: string;
  buildingUnitId: string | null;
  buildingSpaceId: string | null;
  firstName: string | null;
  lastName: string | null;
  mobileNumber: string | null;
  description: string | null;
  /** null = not asked: the only active method, or the one that the saved form has. Of a form of the staff only. */
  identificationType: VisitorIdentificationType | null;
  identificationCardValue: string | null;
  /** Answer of `uploadImage`: a new photo of the face. The server takes the file with the save, so each save needs its own upload. */
  faceImagePath?: string;
  /** All cars of the guest. Left out = the cars and their group stay as they are. */
  cars?: VisitorFormCar[];
  /** null = the group of the building. */
  parkPlaceGroupId?: string | null;
  isRecurring: boolean;
  /** Empty = now. */
  startDateTime: string | null;
  /** Empty = the default length of the settings after the start, unless the settings ask for it. */
  endDateTime: string | null;
  recurringStartDate: string | null;
  recurringEndDate: string | null;
  recurringWeekDays: number | null;
  recurringStartTime: number | null;
  recurringEndTime: number | null;
}

/** A message of the admin's query «خطاها و هشدارها»: 1 error (the form is not saved), 2 warning (it is saved once the user accepts it). */
export interface VisitorFormMessage {
  alarmType: 1 | 2;
  message: string;
}

export interface VisitorFormSaveResult {
  id: string | null;
  isSaved: boolean;
  /** Of a saved form: 1 while the request of a resident waits for approval, otherwise 2. */
  status: VisitorFormStatus | null;
  messages: VisitorFormMessage[];
  /** What each board and reader answered when the guest was sent to it; always empty for a resident. */
  deviceResults: PersonAndDeviceOperationResult[];
}

/** One row of the history: one changed field of one edit, the cancellation, or the answer to the request of a resident. */
export interface VisitorFormLogRow {
  id: string;
  /** DetailedLogChangeDataFieldTypeEnumeration: 60 place, 61 name, 62 phone, 63 start, 64 end, 65 recurrence, 66 description, 67 cancelled, 68 approved, 69 rejected,
   *  70 identification method (the card number is the description), 71 card returned (its number is the description), 72 a new photo of the face, 73 cars, 74 park place group. */
  fieldType: number;
  prevValue: string | null;
  prevValueTitle: string | null;
  newValue: string | null;
  newValueTitle: string | null;
  /** Of a cancellation and of a rejection the reason; of a method and of a returned card the number. */
  description: string | null;
  insertedAt: string;
  modifiedByUsername: string | null;
  modifiedByPersonFullName: string | null;
}

export type VisitorFormErrorCode =
  | 'load-failed'
  | 'place-required'
  | 'place-not-accepting'
  | 'place-not-found'
  | 'end-required'
  | 'end-before-start'
  | 'end-passed'
  | 'too-long'
  | 'recurrence-invalid'
  | 'recurrence-no-visit'
  | 'cannot-be-changed'
  | 'text-too-long'
  | 'query-failed'
  | 'not-found'
  | 'not-pending'
  | 'reject-reason-required'
  | 'place-of-resident'
  | 'not-principal'
  | 'no-qr-code'
  | 'identification-required'
  | 'identification-not-active'
  | 'identification-needs-approval'
  | 'card-number-required'
  | 'card-number-used'
  | 'face-required'
  | 'face-not-uploaded'
  | 'no-card-to-return'
  | 'cars-not-accepted'
  | 'plate-required'
  | 'plate-type-invalid'
  | 'plate-repeated'
  | 'park-place-group-not-found'
  | 'not-licensed'
  | 'network-error'
  | 'unknown';

export class VisitorFormError extends Error {
  code: VisitorFormErrorCode;

  constructor(code: VisitorFormErrorCode) {
    super(code);
    this.code = code;
    this.name = 'VisitorFormError';
  }
}
