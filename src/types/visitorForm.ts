/** VisitorFormStatusEnumeration: 1 waiting for approval, 2 confirmed, 3 rejected, 4 cancelled, 5 expired (never approved in time), 6 finished. */
export type VisitorFormStatus = 1 | 2 | 3 | 4 | 5 | 6;
export const VISITOR_FORM_STATUSES: readonly VisitorFormStatus[] = [1, 2, 3, 4, 5, 6];

/** Only a form that is waiting or confirmed, and whose time has not passed, can be edited or cancelled. */
export const isVisitorFormOpen = (status: VisitorFormStatus): boolean => status === 1 || status === 2;

/** VisitorIdentificationTypeEnumeration 3: the guest shows a QR code to the reader of the door. */
const QR_CODE = 3;
/** The QR code of a request is there once it is confirmed, and until its time has passed. */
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
  /** VisitorIdentificationTypeEnumeration: 1 none, 2 card, 3 QR code, 4 face. */
  identificationType: 1 | 2 | 3 | 4;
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
  IdentificationType: 1 | 2 | 3 | 4;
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
}

/** One row of the history: one changed field of one edit, the cancellation, or the answer to the request of a resident. */
export interface VisitorFormLogRow {
  id: string;
  /** DetailedLogChangeDataFieldTypeEnumeration: 60 place, 61 name, 62 phone, 63 start, 64 end, 65 recurrence, 66 description, 67 cancelled, 68 approved, 69 rejected. */
  fieldType: number;
  prevValue: string | null;
  prevValueTitle: string | null;
  newValue: string | null;
  newValueTitle: string | null;
  /** Of a cancellation and of a rejection: the reason. */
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
