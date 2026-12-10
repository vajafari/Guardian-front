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
  /** Access-control locations this unit's occupants get into. Filled only by BuildingUnit/GetById. */
  buildingUnitLocations: { locationId: string }[];
  buildingUnitLocationsFullInfo: { locationId: string; locationTitle: string }[];
  /** Elevator floors this unit's occupants may call the elevator to. Filled only by BuildingUnit/GetById. */
  buildingUnitElevatorFloors: { elevatorFloorId: string }[];
  buildingUnitElevatorFloorsFullInfo: BuildingUnitElevatorFloorFullInfo[];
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
