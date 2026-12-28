export interface ElevatorFloor {
  id: string;
  elevatorId: string;
  title: string;
  actualFloorNumber: number;
  /** The number of the floor's button output on the board. */
  hardwareFloorNumber: number;
  /** The button of the floor works for everyone, without a card. */
  isAlwaysFree: boolean;
}

/** Full-info row (also used by GridView, which fetches this shape). */
export interface ElevatorFloorFullInfo extends ElevatorFloor {
  elevatorTitle: string;
  buildingUnitElevatorFloorsFullInfo: { buildingUnitId: string; buildingUnitTitle: string }[];
  buildingSpaceElevatorFloorsFullInfo: { buildingSpaceId: string; buildingSpaceTitle: string }[];
}

/** Row shape from GET /api/core/Elevator/GetById/{id} and POST Search. */
export interface Elevator {
  id: string;
  title: string;
  buildingId: string;
  floorCount: number;
  elevatorFloors: ElevatorFloor[];
}

/** An elevator with the title of its building: a GridViewData row, and an item of GetAll. */
export interface ElevatorFullInfo extends Elevator {
  buildingTitle: string;
}

export interface ElevatorFloorPayload {
  id: string;
  title: string;
  actualFloorNumber: number;
  hardwareFloorNumber: number;
  isAlwaysFree: boolean;
}

/** POST /api/core/Elevator/Save/{editMode} body. */
export interface ElevatorPayload {
  id: string;
  title: string;
  buildingId: string;
  floorCount: number;
  elevatorFloors: ElevatorFloorPayload[];
}

/** GuardianControllerElevatorFloorStateEnumeration: 2 free for everyone, 3 locked for everyone, 4 back to normal. */
export type ElevatorFloorState = 2 | 3 | 4;

export type ElevatorErrorCode =
  | 'missing-fields'
  | 'not-found'
  | 'building-not-found'
  | 'in-use'
  | 'no-active-door'
  | 'number-invalid'
  | 'title-invalid'
  | 'floors-invalid'
  | 'floor-title-invalid'
  | 'floor-number-must-be-unique'
  | 'network-error'
  | 'unknown';

export class ElevatorError extends Error {
  code: ElevatorErrorCode;

  constructor(code: ElevatorErrorCode) {
    super(code);
    this.code = code;
    this.name = 'ElevatorError';
  }
}
