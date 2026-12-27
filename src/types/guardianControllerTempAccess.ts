import type { CountingDoorFullInfo, CountingIoType } from './countingDoor';

/**
 * GET GuardianControllerTempAccessPerson/GetById or GridViewData — camelCase/PascalCase per the usual split,
 * matches DtoGuardianControllerTempAccessPersonFullInfo. PersonId is immutable after creation.
 */
export interface TempAccessPersonFullInfo {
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
  /** The most passes of the counting doors; null = no limit. */
  attendanceCount: number | null;
  /** Which passes of the counting doors are counted. null without a count. */
  countingIoType: CountingIoType | null;
  countingDoorsFullInfo: CountingDoorFullInfo[];
  description: string | null;
}

/** GET GuardianControllerTempAccessPerson/GridViewData row. An empty value comes as "", also for a number. */
export interface TempAccessPersonGridRow {
  Id: string;
  PersonId: string;
  PersonNumberOnDevice: number;
  FirstName: string;
  LastName: string;
  NationalId: string;
  AccessLevelId: string;
  AccessLevelNumber: number;
  AccessLevelTitle: string;
  CalendarId: string;
  CalendarNumber: number | '';
  CalendarTitle: string;
  StartDateTime: string;
  EndDateTime: string;
  AttendanceCount: number | '';
  CountingIoType: CountingIoType | '';
  /** Titles of the counting doors in one text. */
  CountingDoorTitles: string;
  Description: string;
}

/** POST GuardianControllerTempAccessPerson/Save/{editMode} body — matches GuardianControllerTempAccessPersonSaveModel. */
export interface TempAccessPersonSavePayload {
  id: string;
  personId: string;
  accessLevelId: string;
  calendarId: string | null;
  startDateTime: string | null;
  endDateTime: string | null;
  attendanceCount: number | null;
  /** The backend clears it when there is no count. */
  countingIoType: CountingIoType;
  /** Doors of the access level; a count needs at least one. A saved counting door that the user may not see stays without being sent. */
  countingDoors: { doorId: string }[];
  description: string | null;
}

export type TempAccessPersonErrorCode =
  | 'person-invalid'
  | 'access-level-invalid'
  | 'calendar-invalid'
  | 'date-range-invalid'
  | 'attendance-count-invalid'
  | 'counting-io-type-invalid'
  | 'counting-door-required'
  | 'counting-door-not-in-level'
  | 'needs-end-or-attendance-count'
  | 'no-door-on-any-device'
  | 'not-found'
  | 'network-error'
  | 'unknown';

export class TempAccessPersonError extends Error {
  code: TempAccessPersonErrorCode;
  constructor(code: TempAccessPersonErrorCode) {
    super(code);
    this.code = code;
    this.name = 'TempAccessPersonError';
  }
}
