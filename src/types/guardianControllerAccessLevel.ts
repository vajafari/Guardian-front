/** Nested in GET AccessLevel/GetById response — camelCase, matches DtoGuardianControllerAccessLevelDoorFullInfo. */
export interface AccessLevelDoorFullInfo {
  doorId: string;
  doorNumber: number;
  doorTitle: string;
  doorIsActive: boolean;
  deviceId: string;
  deviceNumber: number;
  deviceTitle: string;
}

/** GET GuardianControllerAccessLevel/GetById response — camelCase, matches DtoGuardianControllerAccessLevel (IncludeAccessLevelDoors + IncludeAccessLevelDoorsFullInfo). */
export interface AccessLevelFullInfo {
  id: string;
  accessLevelNumber: number;
  title: string;
  isActive: boolean;
  accessLevelDoorsFullInfo: AccessLevelDoorFullInfo[];
}

/** GET GuardianControllerAccessLevel/GetAll item — camelCase, matches bare DtoGuardianControllerAccessLevel (no door lists). Used by the AccessGroup form's level picker. */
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

/** POST GuardianControllerAccessLevel/Save/{editMode} body — matches GuardianControllerAccessLevelSaveModel. Full-replace door list. */
export interface AccessLevelSavePayload {
  id: string;
  accessLevelNumber: number;
  title: string;
  isActive: boolean;
  accessLevelDoors: { doorId: string }[];
}

export type AccessLevelErrorCode =
  | 'title-invalid'
  | 'number-invalid'
  | 'number-duplicate'
  | 'details-required'
  | 'door-invalid'
  | 'used-in-access-group'
  | 'used-in-easy-access'
  | 'used-in-building-space'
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
