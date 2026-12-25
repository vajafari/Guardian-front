import type { BuildingSpace } from './buildingSpace';

/** UnitTypeEnumeration — "ماهیت واحد". */
export type UnitType = 1 | 2 | 3 | 4 | 5;

/**
 * A space the unit owns, as BuildingUnit/GetById lists it in `spacesFullInfo`: the space with the titles of its building, floor
 * and access level, but not its location and elevator-floor maps (BuildingSpace/GetById has them).
 */
export interface BuildingUnitSpace extends Omit<BuildingSpace, 'buildingSpaceLocations'> {
  buildingTitle: string;
  buildingNumber: number;
  buildingFloorTitle: string | null;
  ownerBuildingUnitTitle: string | null;
  accessLevelNumber: number | null;
  accessLevelTitle: string | null;
}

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
  /** Access-control locations this unit's occupants get into. Filled only by BuildingUnit/GetById. */
  buildingUnitLocations: { locationId: string }[];
  buildingUnitLocationsFullInfo: { locationId: string; locationTitle: string }[];
  /** Elevator floors this unit's occupants may call the elevator to. Filled only by BuildingUnit/GetById. */
  buildingUnitElevatorFloors: { elevatorFloorId: string }[];
  buildingUnitElevatorFloorsFullInfo: BuildingUnitElevatorFloorFullInfo[];
  /** The spaces this unit owns (parking, storage, ...). Filled only by BuildingUnit/GetById; read-only here. */
  spacesFullInfo?: BuildingUnitSpace[];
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
  buildingUnitLocations: { buildingUnitId: string; locationId: string }[];
  buildingUnitElevatorFloors: { elevatorFloorId: string }[];
}

export type BuildingUnitErrorCode =
  | 'missing-fields'
  | 'not-found'
  | 'location-not-found'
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
