/**
 * GET GuardianControllerEasyAccessPerson/GetById or GridViewData — camelCase/PascalCase per the usual split,
 * matches DtoGuardianControllerEasyAccessPersonFullInfo. PersonId is immutable after creation.
 */
export interface EasyAccessPersonFullInfo {
  id: string;
  personId: string;
  personNumberOnDevice: number;
  firstName: string;
  lastName: string;
  nationalId: string;
  accessLevelId: string;
  accessLevelNumber: number;
  accessLevelTitle: string;
  calendarId: string | null;
  calendarNumber: number | null;
  calendarTitle: string | null;
  startDateTime: string;
  endDateTime: string | null;
  attendanceCount: number | null;
  description: string | null;
}

export interface EasyAccessPersonGridRow {
  Id: string;
  PersonId: string;
  PersonNumberOnDevice: number;
  FirstName: string;
  LastName: string;
  NationalId: string;
  AccessLevelId: string;
  AccessLevelNumber: number;
  AccessLevelTitle: string;
  CalendarId: string | null;
  CalendarNumber: number | null;
  CalendarTitle: string | null;
  StartDateTime: string;
  EndDateTime: string | null;
  AttendanceCount: number | null;
  Description: string | null;
}

/** POST GuardianControllerEasyAccessPerson/Save/{editMode} body — matches GuardianControllerEasyAccessPersonSaveModel. */
export interface EasyAccessPersonSavePayload {
  id: string;
  personId: string;
  accessLevelId: string;
  calendarId: string | null;
  startDateTime: string | null;
  endDateTime: string | null;
  attendanceCount: number | null;
  description: string | null;
}

export type EasyAccessPersonErrorCode =
  | 'person-invalid'
  | 'access-level-invalid'
  | 'calendar-invalid'
  | 'date-range-invalid'
  | 'attendance-count-invalid'
  | 'needs-end-or-attendance-count'
  | 'no-door-on-any-device'
  | 'not-found'
  | 'network-error'
  | 'unknown';

export class EasyAccessPersonError extends Error {
  code: EasyAccessPersonErrorCode;
  constructor(code: EasyAccessPersonErrorCode) {
    super(code);
    this.code = code;
    this.name = 'EasyAccessPersonError';
  }
}

/** Matches DtoGuardianControllerEasyAccessCarFullInfo. CarId is immutable after creation. No device-sync actions exist for cars yet (pending a parking design). */
export interface EasyAccessCarFullInfo {
  id: string;
  carId: string;
  carTitle: string;
  plateString: string;
  accessLevelId: string;
  accessLevelNumber: number;
  accessLevelTitle: string;
  calendarId: string | null;
  calendarNumber: number | null;
  calendarTitle: string | null;
  startDateTime: string;
  endDateTime: string | null;
  attendanceCount: number | null;
  description: string | null;
}

export interface EasyAccessCarGridRow {
  Id: string;
  CarId: string;
  CarTitle: string;
  PlateString: string;
  AccessLevelId: string;
  AccessLevelNumber: number;
  AccessLevelTitle: string;
  CalendarId: string | null;
  CalendarNumber: number | null;
  CalendarTitle: string | null;
  StartDateTime: string;
  EndDateTime: string | null;
  AttendanceCount: number | null;
  Description: string | null;
}

export interface EasyAccessCarSavePayload {
  id: string;
  carId: string;
  accessLevelId: string;
  calendarId: string | null;
  startDateTime: string | null;
  endDateTime: string | null;
  attendanceCount: number | null;
  description: string | null;
}

export type EasyAccessCarErrorCode =
  | 'car-invalid'
  | 'access-level-invalid'
  | 'calendar-invalid'
  | 'date-range-invalid'
  | 'attendance-count-invalid'
  | 'needs-end-or-attendance-count'
  | 'not-found'
  | 'network-error'
  | 'unknown';

export class EasyAccessCarError extends Error {
  code: EasyAccessCarErrorCode;
  constructor(code: EasyAccessCarErrorCode) {
    super(code);
    this.code = code;
    this.name = 'EasyAccessCarError';
  }
}
