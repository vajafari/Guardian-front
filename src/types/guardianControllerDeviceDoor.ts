/** GuardianDoorTypeEnumeration — sent to the board as "door_type"; the board's own logic differs per type. */
export type GuardianDoorType = 1 | 2 | 3; // 1 Normal, 2 Elevator, 3 Parking

/** GuardianControllerDoorCalendarModeEnumeration. Only Open is exposed in this frontend today — Close needs an AccessGroup, which isn't built yet. */
export type DoorCalendarMode = 1 | 2; // 1 Open, 2 Close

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

/**
 * GET GuardianControllerDeviceDoor/GetById response — camelCase, matches DtoGuardianControllerDeviceDoor (extends DtoDeviceDoorBase).
 * MasterAccessPrimer* fields are tracked on the type for completeness but not exposed in the form yet — that whole feature
 * needs AccessGroup (not built), so this frontend always saves it "off" (empty MasterAccessPrimerGroups).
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
  matchOnServerLocalCheckEnabled: boolean;
  calendarCodesFullInfo: DoorCalendarCodeFullInfo[];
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
  masterAccessPrimerResetPeriod: number;
  masterAccessPrimerResetTime: number;
  masterAccessPrimerApplyToEnterOnly: boolean;
  matchOnServerEnabled: boolean;
  matchOnServerLocalCheckEnabled: boolean;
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
