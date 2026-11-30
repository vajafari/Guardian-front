import type { ReservationFullInfo } from './reservation';

/** CalendarAudienceEnumeration — only set (and only required) on a space calendar/template's rows. */
export type CalendarAudience = 1 | 2 | 3; // 1 Men, 2 Women, 3 Both

/** CalendarPurposeEnumeration — only set (and only required) on a space calendar/template's rows. */
export type CalendarPurpose = 1 | 2; // 1 Membership, 2 Reservation

/** CalendarUsageEnumeration — fixed at creation, never changes after. */
export type CalendarUsage = 1 | 2; // 1 General, 2 Space

/** CalendarTypeEnumeration. */
export type CalendarType = 1 | 2; // 1 Specific (dated days), 2 Template (cycle + start date)

/** One hour range within a CalendarTemplate's day cycle — camelCase (plain GET actions), matches DtoCalendarTemplateDetails. */
export interface CalendarTemplateDetailRow {
  id: string;
  dayIndex: number;
  startTime: number;
  endTime: number;
  audience: CalendarAudience | null;
  purpose: CalendarPurpose | null;
}

/** GET CalendarTemplate/GetById and /GetAll response — camelCase, matches DtoCalendarTemplate. */
export interface CalendarTemplateFullInfo {
  id: string;
  calendarTemplateNumber: number;
  title: string;
  dayCount: number;
  calendarUsage: CalendarUsage;
  calendarTemplateDetails: CalendarTemplateDetailRow[];
}

/** GET CalendarTemplate/GridViewData row — PascalCase, matches DtoCalendarTemplate (no nested details in a flat grid row). */
export interface CalendarTemplateGridRow {
  Id: string;
  CalendarTemplateNumber: number;
  Title: string;
  DayCount: number;
  CalendarUsage: CalendarUsage;
}

/** POST CalendarTemplate/Save body — matches CalendarTemplateSaveModel. */
export interface CalendarTemplateDetailSaveModel {
  id: string;
  dayIndex: number;
  startTime: number;
  endTime: number;
  audience: CalendarAudience | null;
  purpose: CalendarPurpose | null;
}

export interface CalendarTemplateSavePayload {
  id: string;
  calendarTemplateNumber: number;
  title: string;
  dayCount: number;
  calendarUsage: CalendarUsage;
  calendarTemplateDetails: CalendarTemplateDetailSaveModel[];
}

export type CalendarTemplateErrorCode =
  | 'title-invalid'
  | 'details-required'
  | 'day-count-invalid'
  | 'day-index-invalid'
  | 'start-time-invalid'
  | 'end-time-invalid'
  | 'overlap'
  | 'number-invalid'
  | 'number-duplicate'
  | 'usage-invalid'
  | 'general-can-not-have-labels'
  | 'space-labels-invalid'
  | 'used-in-calendar'
  | 'not-found'
  | 'hits-reservations'
  | 'network-error'
  | 'unknown';

export class CalendarTemplateError extends Error {
  code: CalendarTemplateErrorCode;
  /** Future reservations the change would hit (only for 'hits-reservations'). */
  conflicts: ReservationFullInfo[];
  constructor(code: CalendarTemplateErrorCode, conflicts: ReservationFullInfo[] = []) {
    super(code);
    this.code = code;
    this.conflicts = conflicts;
    this.name = 'CalendarTemplateError';
  }
}

/** One date's hour range within a Calendar's own (Specific-type) days — camelCase, matches DtoCalendarDetails. */
export interface CalendarDetailRow {
  id: string;
  date: string;
  startTime: number;
  endTime: number;
  audience: CalendarAudience | null;
  purpose: CalendarPurpose | null;
}

/** Nested in GET Calendar/GetById when IncludeCalendarTemplate is set — camelCase, matches DtoCalendarTemplate. */
export interface CalendarTemplateRef {
  id: string;
  calendarTemplateNumber: number;
  title: string;
  dayCount: number;
  calendarUsage: CalendarUsage;
}

/** GET Calendar/GetById response — camelCase, matches DtoCalendar (IncludeCalendarDetails + IncludeCalendarTemplate). */
export interface CalendarFullInfo {
  id: string;
  calendarNumber: number;
  title: string;
  isActive: boolean;
  calendarType: CalendarType;
  calendarTemplateId: string | null;
  cycleStartDate: string | null;
  buildingSpaceId: string | null;
  calendarDetails: CalendarDetailRow[];
  calendarTemplate: CalendarTemplateRef | null;
}

/** GET Calendar/GetAll response item — camelCase, matches DtoCalendar (no FullInfo extras; used for plain pickers). */
export interface CalendarListItem {
  id: string;
  calendarNumber: number;
  title: string;
  isActive: boolean;
  calendarType: CalendarType;
  buildingSpaceId: string | null;
}

/** GET Calendar/GridViewData row — PascalCase, matches DtoCalendarFullInfo. */
export interface CalendarGridRow {
  Id: string;
  CalendarNumber: number;
  Title: string;
  IsActive: boolean;
  CalendarType: CalendarType;
  CalendarTemplateId: string | null;
  CycleStartDate: string | null;
  BuildingSpaceId: string | null;
  CalendarTemplateNumber: number | null;
  CalendarTemplateTitle: string | null;
  BuildingSpaceNumber: string | null;
  BuildingSpaceTitle: string | null;
}

/** POST Calendar/Save/{editMode} body — matches CalendarSaveModel. */
export interface CalendarDetailSaveModel {
  id: string;
  date: string;
  startTime: number;
  endTime: number;
  audience: CalendarAudience | null;
  purpose: CalendarPurpose | null;
}

export interface CalendarSavePayload {
  id: string;
  calendarNumber: number;
  title: string;
  isActive: boolean;
  calendarType: CalendarType;
  calendarTemplateId: string | null;
  cycleStartDate: string | null;
  buildingSpaceId: string | null;
  calendarDetails: CalendarDetailSaveModel[];
}

export type CalendarErrorCode =
  | 'title-invalid'
  | 'details-required'
  | 'start-time-invalid'
  | 'end-time-invalid'
  | 'overlap'
  | 'number-invalid'
  | 'number-duplicate'
  | 'type-invalid'
  | 'template-needs-cycle-start-date'
  | 'template-can-not-have-details'
  | 'specific-can-not-have-template'
  | 'template-usage-mismatch'
  | 'space-not-reservable-or-membership'
  | 'space-already-has-calendar'
  | 'general-can-not-have-labels'
  | 'space-labels-invalid'
  | 'label-does-not-fit-space'
  | 'used-in-access-group'
  | 'used-in-door'
  | 'used-in-easy-access'
  | 'not-found'
  | 'hits-reservations'
  | 'network-error'
  | 'unknown';

export class CalendarError extends Error {
  code: CalendarErrorCode;
  /** Future reservations the change would hit (only for 'hits-reservations'). */
  conflicts: ReservationFullInfo[];
  constructor(code: CalendarErrorCode, conflicts: ReservationFullInfo[] = []) {
    super(code);
    this.code = code;
    this.conflicts = conflicts;
    this.name = 'CalendarError';
  }
}
