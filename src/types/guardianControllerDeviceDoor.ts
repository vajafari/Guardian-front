/** GuardianDoorTypeEnumeration — sent to the board as "door_type"; the board's own logic differs per type. */
export type GuardianDoorType = 1 | 2 | 3; // 1 Normal, 2 Elevator, 3 Parking

/** GuardianControllerDoorCalendarModeEnumeration. */
export type DoorCalendarMode = 1 | 2; // 1 Open, 2 Close

/** GuardianControllerMasterPrimerResetPeriodEnumeration. */
export type MasterAccessPrimerResetPeriod = 1 | 2 | 3 | 4; // 1 Never, 2 Duration, 3 Daily, 4 Weekly

/** Nested in GET GuardianControllerDeviceDoor/GetById — camelCase, matches DtoGuardianControllerDoorMasterAccessPrimerGroupFullInfo. */
export interface MasterAccessPrimerGroupFullInfo {
  accessGroupId: string;
  accessGroupNumber: number;
  accessGroupTitle: string;
}

/** Nested in GET GuardianControllerDeviceDoor/GetById — camelCase, matches DtoGuardianControllerDoorCalendarCodeFullInfo. */
export interface DoorCalendarCodeFullInfo {
  calendarMode: DoorCalendarMode;
  calendarId: string;
  calendarNumber: number;
  calendarTitle: string;
  accessGroupId: string | null;
  accessGroupNumber: number | null;
  accessGroupTitle: string | null;
}

/** Nested in GET GuardianControllerDeviceDoor/GetById — an access level this door is in, by level number. */
export interface DoorAccessLevelFullInfo {
  accessLevelId: string;
  accessLevelNumber: number;
  accessLevelTitle: string;
  accessLevelIsActive: boolean;
}

/**
 * GET GuardianControllerDeviceDoor/GetById response — camelCase, matches DtoGuardianControllerDeviceDoor (extends DtoDeviceDoorBase).
 * Calendar codes (open/close) and Master Access Primer groups are mutually exclusive on one door (backend rejects both non-empty).
 */
export interface GuardianControllerDeviceDoor {
  id: string;
  deviceId: string;
  doorNumber: number;
  title: string;
  isActive: boolean;
  readerDeviceId: string | null;
  readerCameraId: string | null;
  openDoorDelay: number;
  doorType: GuardianDoorType;
  doorHeldTimeoutInSecond: number | null;
  matchOnServerEnabled: boolean;
  masterAccessPrimerToggleMode: boolean;
  masterAccessPrimerResetPeriod: MasterAccessPrimerResetPeriod;
  masterAccessPrimerResetTime: number;
  masterAccessPrimerApplyToEnterOnly: boolean;
  calendarCodesFullInfo: DoorCalendarCodeFullInfo[];
  masterAccessPrimerGroupsFullInfo: MasterAccessPrimerGroupFullInfo[];
  /** Read-only: the doors of a level are chosen in the access level form. */
  accessLevelDoorsFullInfo: DoorAccessLevelFullInfo[];
}

/** POST GuardianControllerDeviceDoor/Save/{editMode} body — matches GuardianControllerDeviceDoorSaveModel. Full-replace lists. */
export interface GuardianControllerDeviceDoorSavePayload {
  id: string;
  deviceId: string;
  doorNumber: number;
  title: string;
  isActive: boolean;
  readerDeviceId: string | null;
  readerCameraId: string | null;
  openDoorDelay: number;
  doorType: GuardianDoorType;
  masterAccessPrimerToggleMode: boolean;
  masterAccessPrimerResetPeriod: MasterAccessPrimerResetPeriod;
  masterAccessPrimerResetTime: number;
  masterAccessPrimerApplyToEnterOnly: boolean;
  /** Only for a parking door; the server clears it on any other door type. */
  matchOnServerEnabled: boolean;
  doorHeldTimeoutInSecond: number | null;
  calendarCodes: { calendarMode: DoorCalendarMode; calendarId: string; accessGroupId: string | null }[];
  masterAccessPrimerGroups: { accessGroupId: string }[];
}

export type GuardianControllerDeviceDoorErrorCode =
  | 'title-invalid'
  | 'door-number-invalid'
  | 'door-number-duplicate'
  | 'door-number-out-of-board-model'
  | 'reader-invalid'
  | 'door-type-invalid'
  | 'device-not-guardian-controller'
  | 'calendar-not-found'
  | 'space-calendar-not-allowed'
  | 'calendar-mode-invalid'
  | 'open-close-same-calendar'
  | 'close-needs-access-group'
  | 'open-can-not-have-access-group'
  | 'conflicting-features'
  | 'access-group-not-found'
  | 'master-access-primer-reset-period-invalid'
  | 'master-access-primer-reset-time-invalid'
  | 'not-found'
  | 'network-error'
  | 'unknown';

export class GuardianControllerDeviceDoorError extends Error {
  code: GuardianControllerDeviceDoorErrorCode;
  constructor(code: GuardianControllerDeviceDoorErrorCode) {
    super(code);
    this.code = code;
    this.name = 'GuardianControllerDeviceDoorError';
  }
}
