/** Nested in GET AccessGroup/GetById response — camelCase, matches DtoGuardianControllerAccessGroupAccessDataFullInfo. One row = one AccessLevel in one Calendar. */
export interface AccessGroupAccessDataFullInfo {
  accessLevelId: string;
  accessLevelNumber: number;
  accessLevelTitle: string;
  calendarId: string;
  calendarNumber: number;
  calendarTitle: string;
}

/** Nested in GET AccessGroup/GetById response — camelCase, matches DtoGuardianControllerAccessGroupPersonFullInfo. */
export interface AccessGroupPersonFullInfo {
  personId: string;
  personNumberOnDevice: number;
  firstName: string;
  lastName: string;
  nationalId: string;
}

/** Nested in GET AccessGroup/GetById response — camelCase, matches DtoGuardianControllerAccessGroupElevatorFloorFullInfo. */
export interface AccessGroupElevatorFloorFullInfo {
  elevatorFloorId: string;
  elevatorId: string;
  elevatorTitle: string;
  elevatorFloorTitle: string;
  actualFloorNumber: number;
}

/** GET GuardianControllerAccessGroup/GetById response — camelCase, matches DtoGuardianControllerAccessGroup (all Include*FullInfo flags). */
export interface AccessGroupFullInfo {
  id: string;
  accessGroupNumber: number;
  title: string;
  isActive: boolean;
  accessGroupAccessDataFullInfo: AccessGroupAccessDataFullInfo[];
  /** The members the user may see; the others stay in the group whatever is saved. */
  accessGroupPersonsFullInfo: AccessGroupPersonFullInfo[];
  /** The elevator floors of the members, of the elevators the user may see; the others stay in the group whatever is saved. */
  accessGroupElevatorFloorsFullInfo: AccessGroupElevatorFloorFullInfo[];
}

/** GET GuardianControllerAccessGroup/GetAll item — camelCase, matches bare DtoGuardianControllerAccessGroup (no nested lists). */
export interface AccessGroupListItem {
  id: string;
  accessGroupNumber: number;
  title: string;
  isActive: boolean;
}

/** GET GuardianControllerAccessGroup/GridViewData row — PascalCase, matches DtoGuardianControllerAccessGroupFullInfo. */
export interface AccessGroupGridRow {
  Id: string;
  AccessGroupNumber: number;
  Title: string;
  IsActive: boolean;
  AccessDataCount: number;
  PersonCount: number;
}

/** POST GuardianControllerAccessGroup/Save/{editMode} body — matches GuardianControllerAccessGroupSaveModel. Full-replace lists. */
export interface AccessGroupSavePayload {
  id: string;
  accessGroupNumber: number;
  title: string;
  isActive: boolean;
  accessGroupAccessData: { accessLevelId: string; calendarId: string }[];
  accessGroupPersons: { personId: string }[];
  accessGroupElevatorFloors: { elevatorFloorId: string }[];
}

export type AccessGroupErrorCode =
  | 'title-invalid'
  | 'number-invalid'
  | 'number-duplicate'
  | 'details-required'
  | 'access-level-invalid'
  | 'calendar-invalid'
  | 'person-invalid'
  | 'elevator-floor-not-found'
  | 'used-in-door'
  | 'not-found'
  | 'network-error'
  | 'unknown';

export class AccessGroupError extends Error {
  code: AccessGroupErrorCode;
  constructor(code: AccessGroupErrorCode) {
    super(code);
    this.code = code;
    this.name = 'AccessGroupError';
  }
}
