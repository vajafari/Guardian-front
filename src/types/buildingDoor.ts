import type { InstallPlace, InstallPlaceTitles } from './building';
import type { Device, DevicePayload } from './device';

/** IoTypeEnumeration of a door: 1 entry, 2 exit, 3 both. Every pass of the door gets this direction. */
export type DoorIoType = 1 | 2 | 3;
export const DOOR_IO_TYPE_OPTIONS: readonly DoorIoType[] = [1, 2, 3];

/** DoorUsageEnumeration: 1 people entering and leaving, 2 elevator, 3 parking. The board's own logic differs per usage. */
export type DoorUsage = 1 | 2 | 3;
export const DOOR_USAGE_OPTIONS: readonly DoorUsage[] = [1, 2, 3];
export const NORMAL_DOOR: DoorUsage = 1;
export const ELEVATOR_DOOR: DoorUsage = 2;
export const PARKING_DOOR: DoorUsage = 3;

/** BuildingDoorCalendarModeEnumeration: 1 open, 2 close. */
export type DoorCalendarMode = 1 | 2;

/** GuardianControllerMasterPrimerResetPeriodEnumeration. */
export type MasterAccessPrimerResetPeriod = 1 | 2 | 3 | 4; // 1 Never, 2 Duration, 3 Daily, 4 Weekly

/** Nested in GET BuildingDoor/GetById. */
export interface MasterAccessPrimerGroupFullInfo {
  accessGroupId: string;
  accessGroupNumber: number;
  accessGroupTitle: string;
}

/** Nested in GET BuildingDoor/GetById. */
export interface DoorCalendarCodeFullInfo {
  calendarMode: DoorCalendarMode;
  calendarId: string;
  calendarNumber: number;
  calendarTitle: string;
  accessGroupId: string | null;
  accessGroupNumber: number | null;
  accessGroupTitle: string | null;
}

/** Nested in GET BuildingDoor/GetById — an access level this door is in, by level number. */
export interface DoorAccessLevelFullInfo {
  accessLevelId: string;
  accessLevelNumber: number;
  accessLevelTitle: string;
  accessLevelIsActive: boolean;
}

/** The own fields of a door. A door is always on a Guardian board (`deviceId`). */
export interface BuildingDoorBase {
  id: string;
  deviceId: string;
  doorNumber: number;
  title: string;
  isActive: boolean;
  ioType: DoorIoType;
  doorUsage: DoorUsage;
  /** Only (and always) of an elevator door. */
  elevatorId: string | null;
  /** Only (and always) of a parking door. */
  parkingId: string | null;
  /** The plate recognition camera that reads for a parking door. */
  readerCameraId: string | null;
  openDoorDelay: number;
  doorHeldTimeoutInSecond: number | null;
  masterAccessPrimerToggleMode: boolean;
  masterAccessPrimerResetPeriod: MasterAccessPrimerResetPeriod;
  masterAccessPrimerResetTime: number;
  masterAccessPrimerApplyToEnterOnly: boolean;
}

/**
 * The titles of what a door points to, also of a board, elevator, parking or camera that the user may not see. The place of a door is
 * the place of its reader: of the reader device, or of the camera of a door without one.
 */
export interface BuildingDoorTitles extends InstallPlace, InstallPlaceTitles {
  /** The board of the door. */
  deviceTitle: string;
  elevatorTitle: string | null;
  parkingTitle: string | null;
  readerDeviceTitle: string | null;
  readerDeviceTypeTitle: string | null;
  readerCameraTitle: string | null;
}

/** Row of POST /api/core/BuildingDoor/SearchFullInfo. */
export interface BuildingDoorFullInfo extends BuildingDoorBase, BuildingDoorTitles {
  readerDeviceId: string | null;
}

/** A door for its form: GET /api/core/BuildingDoor/GetById/{id} with the titles of SearchFullInfo. */
export interface BuildingDoor extends BuildingDoorBase, BuildingDoorTitles {
  readerDeviceId: string | null;
  /** The device that reads for the door; empty for a parking door with only a camera. */
  readerDevice: Device | null;
  /** Calendar codes and master access primer groups are mutually exclusive on one door (the backend refuses both). */
  calendarCodesFullInfo: DoorCalendarCodeFullInfo[];
  masterAccessPrimerGroupsFullInfo: MasterAccessPrimerGroupFullInfo[];
  /** Read-only: the doors of a level are chosen in the access level form. */
  accessLevelDoorsFullInfo: DoorAccessLevelFullInfo[];
}

/** POST /api/core/BuildingDoor/Save/{editMode} body. The lists replace the stored ones. */
export interface BuildingDoorSavePayload extends BuildingDoorBase {
  /**
   * The reader device, saved together with the door. A door that has a reader keeps that device: whatever is sent changes it in
   * place (another type, IP, ...), so its past traffics stay its own. `null` leaves a parking door with its camera only.
   */
  readerDevice: DevicePayload | null;
  calendarCodes: { calendarMode: DoorCalendarMode; calendarId: string; accessGroupId: string | null }[];
  masterAccessPrimerGroups: { accessGroupId: string }[];
}

export type BuildingDoorErrorCode =
  | 'title-invalid'
  | 'door-number-invalid'
  | 'door-number-duplicate'
  | 'door-number-out-of-board-model'
  | 'io-type-invalid'
  | 'usage-invalid'
  | 'elevator-required'
  | 'elevator-not-found'
  | 'parking-required'
  | 'parking-not-found'
  | 'held-timeout-invalid'
  | 'board-not-found'
  | 'device-not-board'
  | 'reader-required'
  | 'reader-is-board'
  | 'camera-only-for-parking'
  | 'camera-not-found'
  | 'camera-not-plate-recognition'
  | 'camera-used-by-another-door'
  | 'readers-not-in-same-place'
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
  | 'used-in-access-level'
  | 'connected-to-port'
  | 'in-use'
  | 'not-found'
  | 'network-error'
  | 'unknown';

export class BuildingDoorError extends Error {
  code: BuildingDoorErrorCode;

  constructor(code: BuildingDoorErrorCode) {
    super(code);
    this.code = code;
    this.name = 'BuildingDoorError';
  }
}
