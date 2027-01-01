import type { BuildingSpaceFullInfo } from './buildingSpace';

/** UnitTypeEnumeration — "ماهیت واحد". */
export type UnitType = 1 | 2 | 3 | 4 | 5;

/** Nested inside GET /api/core/BuildingFloor/GetById/{id}'s unitsFullInfo. */
export interface BuildingUnit {
  id: string;
  buildingFloorId: string;
  title: number;
  description: string | null;
  telephoneNumbers: string | null;
  postalCode: string | null;
  isEmpty: boolean;
  unitType: UnitType;
  buildingArea: number;
  residancePersons: number;
  /** The unit's one access level: the board doors its residents pass. */
  accessLevelId: string | null;
  /** The access level of its guests. null = nobody can be invited to it. */
  visitorAccessLevelId: string | null;
  /** Its guests may bring a car. Used only when the building limits guest cars to the marked units and spaces. */
  isVisitorCarAllowed: boolean;
  /** Comes with the lists (grid, tree, floor); BuildingUnit/GetById gives only the id. */
  accessLevelTitle?: string | null;
  visitorAccessLevelTitle?: string | null;
  /** Elevator floors this unit's occupants may call the elevator to. Filled only by BuildingUnit/GetById. */
  buildingUnitElevatorFloors: { elevatorFloorId: string }[];
  buildingUnitElevatorFloorsFullInfo: BuildingUnitElevatorFloorFullInfo[];
  /** Elevator floors its guests may go to, a list of their own. Filled only by BuildingUnit/GetById. */
  buildingUnitVisitorElevatorFloors: { elevatorFloorId: string }[];
  buildingUnitVisitorElevatorFloorsFullInfo: BuildingUnitElevatorFloorFullInfo[];
  /**
   * The spaces this unit owns (parking, storage, ...), without their elevator-floor maps (BuildingSpace/GetById has them).
   * Filled by BuildingUnit/GetById and the building tree; read-only here.
   */
  spacesFullInfo?: BuildingSpaceFullInfo[];
}

/** A unit with where it is: a row of the units grid (mapped), which names the unit's building and floor. */
export interface BuildingUnitFullInfo extends BuildingUnit {
  buildingId: string;
  buildingTitle: string;
  buildingNumber: number;
  floorTitle: string;
  floorActualNumber: number;
}

export interface BuildingUnitElevatorFloorFullInfo {
  elevatorFloorId: string;
  elevatorId: string;
  elevatorTitle: string;
  elevatorFloorTitle: string;
  actualFloorNumber: number;
  hardwareFloorNumber: number;
}

/** POST /api/core/BuildingUnit/Add and /Update body. */
export interface BuildingUnitPayload {
  id: string;
  buildingFloorId: string;
  title: number;
  description: string | null;
  telephoneNumbers: string | null;
  postalCode: string | null;
  isEmpty: boolean;
  unitType: UnitType;
  buildingArea: number;
  residancePersons: number;
  accessLevelId: string | null;
  /** The access level of its guests. null = nobody can be invited to it. */
  visitorAccessLevelId: string | null;
  /** Its guests may bring a car. Used only when the building limits guest cars to the marked units and spaces. */
  isVisitorCarAllowed: boolean;
  buildingUnitElevatorFloors: { elevatorFloorId: string }[];
  /** Complete list: Update replaces the guest floors with it. */
  buildingUnitVisitorElevatorFloors: { elevatorFloorId: string }[];
}

export type BuildingUnitErrorCode =
  | 'missing-fields'
  | 'not-found'
  | 'access-level-not-found'
  | 'elevator-floor-not-found'
  | 'load-failed'
  | 'in-use'
  | 'network-error'
  | 'unknown';

export class BuildingUnitError extends Error {
  code: BuildingUnitErrorCode;

  constructor(code: BuildingUnitErrorCode) {
    super(code);
    this.code = code;
    this.name = 'BuildingUnitError';
  }
}
