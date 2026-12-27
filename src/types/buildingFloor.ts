import type { Building } from './building';
import type { BuildingSpaceFullInfo } from './buildingSpace';
import type { BuildingUnit } from './buildingUnit';

/** Nested inside GET /api/core/Building/GetById/{id}'s floorsFullInfo. */
export interface BuildingFloor {
  id: string;
  buildingId: string;
  title: string;
  floorActualNumber: number;
  floorHardwareNumber: number;
}

/** GET /api/core/Building/GetById/{id} response. */
export interface BuildingFullInfo extends Building {
  floorsFullInfo: BuildingFloorFullInfo[];
  /** Every space of the building, with or without a floor and an owner unit. */
  spacesFullInfo?: BuildingSpaceFullInfo[];
}

/** GET /api/core/BuildingFloor/GetById/{id} response. */
export interface BuildingFloorFullInfo extends BuildingFloor {
  buildingNumber: number;
  buildingTitle: string;
  unitsFullInfo: BuildingUnit[];
  /** The spaces on this floor, those a unit owns included. */
  spacesFullInfo?: BuildingSpaceFullInfo[];
}

/** POST /api/core/BuildingFloor/Add and /Update body. */
export interface BuildingFloorPayload {
  id: string;
  buildingId: string;
  title: string;
  floorActualNumber: number;
  floorHardwareNumber: number;
}

export type BuildingFloorErrorCode = 'missing-fields' | 'not-found' | 'in-use' | 'network-error' | 'unknown';

export class BuildingFloorError extends Error {
  code: BuildingFloorErrorCode;

  constructor(code: BuildingFloorErrorCode) {
    super(code);
    this.code = code;
    this.name = 'BuildingFloorError';
  }
}
