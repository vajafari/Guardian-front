import type { DoorIoType, DoorUsage } from './buildingDoor';

/** Nested in GET AccessLevel/GetById and the items of AccessLevel/GetDoors — camelCase, matches DtoGuardianControllerAccessLevelDoorFullInfo. */
export interface AccessLevelDoorFullInfo {
  doorId: string;
  doorNumber: number;
  doorTitle: string;
  doorIsActive: boolean;
  doorIoType: DoorIoType;
  doorUsage: DoorUsage;
  /** Only (and always) of an elevator door. */
  elevatorId: string | null;
  deviceId: string;
  deviceNumber: number;
  deviceTitle: string;
}

/** GET GuardianControllerAccessLevel/GetById response — camelCase, matches DtoGuardianControllerAccessLevel with its doors, units and spaces. */
export interface AccessLevelFullInfo {
  id: string;
  accessLevelNumber: number;
  title: string;
  isActive: boolean;
  accessLevelDoorsFullInfo: AccessLevelDoorFullInfo[];
  /** The units and the spaces whose level it is, as far as the user may see them. */
  buildingUnitsFullInfo: { id: string }[];
  buildingSpacesFullInfo: { id: string }[];
}

/** GET GuardianControllerAccessLevel/GetAll item — camelCase, matches bare DtoGuardianControllerAccessLevel (no lists). Used by the level pickers of the access group, unit and space forms. */
export interface AccessLevelListItem {
  id: string;
  accessLevelNumber: number;
  title: string;
  isActive: boolean;
}

/** GET GuardianControllerAccessLevel/GridViewData row — PascalCase, matches DtoGuardianControllerAccessLevelFullInfo. */
export interface AccessLevelGridRow {
  Id: string;
  AccessLevelNumber: number;
  Title: string;
  IsActive: boolean;
  DoorsCount: number;
}

/** POST GuardianControllerAccessLevel/Save/{editMode} body — matches GuardianControllerAccessLevelSaveModel. Full-replace lists. */
export interface AccessLevelSavePayload {
  id: string;
  accessLevelNumber: number;
  title: string;
  isActive: boolean;
  accessLevelDoors: { doorId: string }[];
  /** A unit or space has one level: one that is new here leaves its previous level. `null` leaves the units (spaces) as they are. */
  buildingUnitIds: string[] | null;
  buildingSpaceIds: string[] | null;
}

export type AccessLevelErrorCode =
  | 'title-invalid'
  | 'number-invalid'
  | 'number-duplicate'
  | 'details-required'
  | 'door-invalid'
  | 'used-in-access-group'
  | 'used-in-temp-access'
  | 'place-invalid'
  | 'used-in-building-place'
  | 'removes-counting-door'
  | 'not-found'
  | 'network-error'
  | 'unknown';

export class AccessLevelError extends Error {
  code: AccessLevelErrorCode;
  constructor(code: AccessLevelErrorCode) {
    super(code);
    this.code = code;
    this.name = 'AccessLevelError';
  }
}
