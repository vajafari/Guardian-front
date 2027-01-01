/** LoginRetryModeEnumeration: what follows after too many wrong passwords — 1 nothing, 2 this browser is locked for a while, 3 a captcha. */
export const LOGIN_RETRY_NOTHING = 1;
export const LOGIN_RETRY_LOCK = 2;
export const LOGIN_RETRY_CAPTCHA = 3;

/** GET /api/core/Config/GetSystemConfig and the body of SaveSystemConfig: rows of core.SystemConfig. Every field is always sent. */
export interface SystemSetting {
  passwordMinLength: number;
  passwordUppercase: boolean;
  passwordLowercase: boolean;
  passwordNumbers: boolean;
  passwordSymbols: boolean;
  /** 0 = no limit. */
  passwordValidDuplicateCharacterCount: number;
  /** 0 = never. */
  passwordChangeDateIntervalInDays: number;
  loginRetryMode: number;
  loginMaxRetryCount: number;
  /** Only for `LOGIN_RETRY_LOCK`. */
  loginInactiveTimeInMinutes: number;
  /** 0 = never. */
  disableInactiveUserIntervalInDays: number;
  personUniqueIdentificationCodeIsMandatory: boolean;
  validatePersonNationalCodeOnSave: boolean;
  /** 0 = every traffic is saved. */
  attendanceRegisterIntervalInSeconds: number;
  saveInvalidAttendance: boolean;
  /** 0 = every traffic is saved. */
  attendanceRegisterIntervalForParkingInSeconds: number;
  isParkingAntiPassbackActive: boolean;
  addInvalidAttendanceOnInvalidCarVerificationStyle: boolean;
  openDoorEventProcessIntervalInSecond: number;
  isAutoSyncActive: boolean;
  hardwareEventSendIntervalInMinute: number;
}

type FieldOfType<T> = { [K in keyof SystemSetting]: SystemSetting[K] extends T ? K : never }[keyof SystemSetting];
export type SystemSettingFlag = FieldOfType<boolean>;
export type SystemSettingNumber = Exclude<FieldOfType<number>, 'loginRetryMode'>;

const MAX_INT = 2147483647;

/** The limits of the server (ServiceConstants). */
export const SYSTEM_SETTING_LIMITS: Record<SystemSettingNumber, [min: number, max: number]> = {
  passwordMinLength: [3, 100],
  passwordValidDuplicateCharacterCount: [0, 100],
  passwordChangeDateIntervalInDays: [0, 3650],
  loginMaxRetryCount: [1, MAX_INT],
  loginInactiveTimeInMinutes: [1, MAX_INT],
  disableInactiveUserIntervalInDays: [0, 3650],
  attendanceRegisterIntervalInSeconds: [0, MAX_INT],
  attendanceRegisterIntervalForParkingInSeconds: [0, MAX_INT],
  openDoorEventProcessIntervalInSecond: [1, 3600],
  hardwareEventSendIntervalInMinute: [1, 1440],
};

/** GET /api/fin/FinSetup/NumberFormats: the number of a kind of financial form, e.g. "R-{yy}-{00000}". */
export interface FinNumberFormat {
  /** FinFormTypeEnumeration. */
  formType: number;
  format: string;
}

export const FIN_NUMBER_FORMAT_MAX_LENGTH = 40;
/** One counter ({0000}), and only {yy} / {yyyy} beside it (DocumentNumberHelper.IsValid). */
export const FIN_NUMBER_FORMAT_PATTERN = String.raw`[^\{\}]*(\{yy(yy)?\}[^\{\}]*)*\{0+\}[^\{\}]*(\{yy(yy)?\}[^\{\}]*)*`;

export type SystemSettingErrorCode =
  | 'load-failed'
  | 'password-min-length-invalid'
  | 'password-duplicate-invalid'
  | 'password-change-days-invalid'
  | 'login-retry-mode-invalid'
  | 'login-max-retry-invalid'
  | 'login-inactive-time-invalid'
  | 'disable-inactive-days-invalid'
  | 'attendance-interval-invalid'
  | 'parking-interval-invalid'
  | 'open-door-interval-invalid'
  | 'event-send-interval-invalid'
  | 'number-format-invalid'
  | 'network-error'
  | 'unknown';

export class SystemSettingError extends Error {
  code: SystemSettingErrorCode;

  constructor(code: SystemSettingErrorCode) {
    super(code);
    this.code = code;
    this.name = 'SystemSettingError';
  }
}
