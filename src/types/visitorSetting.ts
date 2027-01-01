/** VisitorIdentificationTypeEnumeration: 1 none, 2 card, 3 QR code, 4 face. */
export type VisitorIdentificationType = 1 | 2 | 3 | 4;
export const VISITOR_IDENTIFICATION_TYPES: readonly VisitorIdentificationType[] = [1, 2, 3, 4];

/** GET /api/core/VisitorSetting/Get and the body of Save: the guest settings of the whole system. */
export interface VisitorSetting {
  /** The methods in use, at least one. With only one the entry form does not ask for it. */
  identificationTypes: VisitorIdentificationType[];
  isEndDateTimeRequired: boolean;
  /** Hours from the start to the end that the system sets when the user enters none; never longer than `maxDurationInDays`. */
  defaultDurationInHours: number;
  maxDurationInDays: number;
  /** For an entry on fixed days of the week. */
  recurringMaxDurationInDays: number;
}

/** The limits of the server (ServiceConstants, region Visitor). */
export const VISITOR_MAX_DEFAULT_DURATION_IN_HOURS = 8760;
export const VISITOR_MAX_DURATION_IN_DAYS = 365;

/** The values of a guest form that the query «خطاها و هشدارها» can use (VisitorFormRepository.ValidationQueryRunAsync). */
export const VISITOR_QUERY_PARAMETERS = [
  '@Id', '@BuildingId', '@BuildingUnitId', '@BuildingSpaceId', '@FirstName', '@LastName', '@MobileNumber',
  '@StartDateTimeUtc', '@EndDateTimeUtc', '@StartDateTimeLocal', '@EndDateTimeLocal',
  '@IsRecurring', '@RecurringWeekDays', '@RecurringStartTime', '@RecurringEndTime', '@Description', '@ResidentPersonId', '@UserId',
  '@IdentificationType', '@IdentificationCardValue',
] as const;
export const VISITOR_QUERY_MAX_LENGTH = 20000;

/** Answer of SaveValidationQuery: a query that the database refuses is not saved and its message comes back. */
export interface VisitorValidationQuerySaveResult {
  isSaved: boolean;
  errorMessage: string | null;
}

export type VisitorSettingErrorCode =
  | 'load-failed'
  | 'identification-required'
  | 'default-duration-invalid'
  | 'max-duration-invalid'
  | 'recurring-max-duration-invalid'
  | 'default-longer-than-max'
  | 'query-too-long'
  | 'not-licensed'
  | 'network-error'
  | 'unknown';

export class VisitorSettingError extends Error {
  code: VisitorSettingErrorCode;

  constructor(code: VisitorSettingErrorCode) {
    super(code);
    this.code = code;
    this.name = 'VisitorSettingError';
  }
}
