import type { InstallPlace, InstallPlaceTitles } from './building';

/** IoTypeEnumeration of a door: 0 none, 1 entry, 2 exit, 3 both. Every pass of the door gets this direction. */
export type DoorIoType = 0 | 1 | 2 | 3;
/** A door that is neither an entry nor an exit, for example the door of an elevator. */
export const NO_DIRECTION: DoorIoType = 0;
export const DOOR_IO_TYPE_OPTIONS: readonly DoorIoType[] = [1, 2, 3, NO_DIRECTION];

/** DoorUsageEnumeration: 1 people entering and leaving, 2 elevator, 3 parking. The board's own logic differs per usage. */
export type DoorUsage = 1 | 2 | 3;
export const DOOR_USAGE_OPTIONS: readonly DoorUsage[] = [1, 2, 3];
export const NORMAL_DOOR: DoorUsage = 1;
export const ELEVATOR_DOOR: DoorUsage = 2;
export const PARKING_DOOR: DoorUsage = 3;

/**
 * What the active doors of a board are. An elevator door needs a separate board, because the board works differently for it: it turns floor buttons on
 * instead of opening a lock. Doors for people and parking doors can be together on one board (`passage`). `mixed` is an older board that still has
 * both. It takes no new door until they are separated.
 */
export type BoardKind = 'elevator' | 'passage' | 'mixed';

function boardKindFor(doorUsage: DoorUsage): BoardKind {
  return doorUsage === ELEVATOR_DOOR ? 'elevator' : 'passage';
}

/**
 * The kind of the board that has these doors. An inactive door does not count, because the board does not get it. The answer is null when no door is
 * active: such a board takes every door.
 */
export function boardKindOf(doors: readonly Pick<BuildingDoorBase, 'doorUsage' | 'isActive'>[]): BoardKind | null {
  const [kind = null, ...others] = new Set(doors.filter(({ isActive }) => isActive).map(({ doorUsage }) => boardKindFor(doorUsage)));
  return others.length ? 'mixed' : kind;
}

/** Whether a board of this kind takes a new door of this usage. */
export function fitsBoard(doorUsage: DoorUsage, boardKind: BoardKind | null): boolean {
  return boardKind === null || boardKind === boardKindFor(doorUsage);
}

/** The directions that a door of this usage can have. A parking door always has one: it tells the server whether a car comes in or goes out. */
export function doorIoTypeOptions(doorUsage: DoorUsage): readonly DoorIoType[] {
  return doorUsage === PARKING_DOOR ? DOOR_IO_TYPE_OPTIONS.filter((ioType) => ioType !== NO_DIRECTION) : DOOR_IO_TYPE_OPTIONS;
}

/** The direction that a new door of this usage starts with. */
export function defaultDoorIoType(doorUsage: DoorUsage): DoorIoType {
  return doorUsage === ELEVATOR_DOOR ? NO_DIRECTION : 1;
}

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
  /**
   * The reader device of the door, one of the readers of the devices page. A reader reads for one door; only a parking door with a
   * camera can be without it.
   */
  readerDeviceId: string | null;
  /** The plate recognition camera that reads for a parking door. */
  readerCameraId: string | null;
  /** How many seconds the lock of the door stays open after an allowed pass. A relay of the door may have a time of its own. */
  doorUnlockDuration: number;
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
export type BuildingDoorFullInfo = BuildingDoorBase & BuildingDoorTitles;

/** A door for its form: GET /api/core/BuildingDoor/GetById/{id} with the titles of SearchFullInfo. */
export interface BuildingDoor extends BuildingDoorBase, BuildingDoorTitles {
  /** Calendar codes and master access primer groups are mutually exclusive on one door (the backend refuses both). */
  calendarCodesFullInfo: DoorCalendarCodeFullInfo[];
  masterAccessPrimerGroupsFullInfo: MasterAccessPrimerGroupFullInfo[];
  /** Read-only: the doors of a level are chosen in the access level form. */
  accessLevelDoorsFullInfo: DoorAccessLevelFullInfo[];
}

/** POST /api/core/BuildingDoor/Save/{editMode} body. The lists replace the stored ones. */
export interface BuildingDoorSavePayload extends BuildingDoorBase {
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
  | 'elevator-needs-separate-board'
  | 'elevator-required'
  | 'elevator-not-found'
  | 'parking-required'
  | 'parking-not-found'
  | 'held-timeout-invalid'
  | 'board-or-reader-not-found'
  | 'device-not-board'
  | 'reader-required'
  | 'reader-is-board'
  | 'reader-used-by-another-door'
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
