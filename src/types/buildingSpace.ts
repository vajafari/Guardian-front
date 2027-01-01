import type { CountingDoorFullInfo, CountingIoType } from './countingDoor';

/** BuildingSpaceTypeEnumeration — display/list grouping only; rules hang on SpaceNature. */
export type SpaceType = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 99;

/** BuildingSpaceNatureEnumeration — the axis the business rules are built on. */
export type SpaceNature = 1 | 2;

/** Every value of the two enumerations, in the order the forms and filters list them. */
export const SPACE_TYPE_OPTIONS: readonly SpaceType[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 99];
export const SPACE_NATURE_OPTIONS: readonly SpaceNature[] = [1, 2];

/** Nobody is invited to a parking (1) or a storage room (2): they have no guest level and no guest floors. */
export const acceptsVisitors = (spaceType: SpaceType): boolean => spaceType !== 1 && spaceType !== 2;

/** Row shape from POST /api/core/BuildingSpace/Search and the GridView rows (mapped). */
export interface BuildingSpace {
  id: string;
  buildingId: string;
  buildingFloorId: string | null;
  ownerBuildingUnitId: string | null;
  spaceType: SpaceType;
  spaceNature: SpaceNature;
  spaceNumber: string;
  title: string;
  area: number | null;
  capacity: number | null;
  isChargeable: boolean;
  isReservable: boolean;
  /** Shared spaces only. */
  isMembershipEnabled: boolean;
  /** The space's one access level: the board doors its residents, reservations and memberships pass. */
  accessLevelId: string | null;
  /** The access level of its guests. null = nobody can be invited to it. */
  visitorAccessLevelId: string | null;
  /** Its guests may bring a car. Used only when the building limits guest cars to the marked units and spaces. */
  isVisitorCarAllowed: boolean;
  isActive: boolean;
  description: string | null;
}

/**
 * GET /api/core/BuildingSpace/GetById/{id} — the space with its elevator-floor map and its counting doors.
 * The GridView rows come without these lists, while Update replaces them with the lists it is sent.
 */
export interface BuildingSpaceDetails extends BuildingSpace {
  /** Elevator floors this space's users may call the elevator to. */
  buildingSpaceElevatorFloors: { elevatorFloorId: string }[];
  buildingSpaceElevatorFloorsFullInfo: BuildingSpaceElevatorFloorFullInfo[];
  /** Elevator floors its guests may go to, a list of their own. Filled only by BuildingSpace/GetById. */
  buildingSpaceVisitorElevatorFloors: { elevatorFloorId: string }[];
  buildingSpaceVisitorElevatorFloorsFullInfo: BuildingSpaceElevatorFloorFullInfo[];
  /** The doors of the space's access level on which the traffic count of its memberships is taken. */
  buildingSpaceCountingDoorsFullInfo: CountingDoorFullInfo[];
  /** Which passes of the counting doors are counted. null without counting doors. */
  countingIoType: CountingIoType | null;
}

export interface BuildingSpaceElevatorFloorFullInfo {
  elevatorFloorId: string;
  elevatorId: string;
  elevatorTitle: string;
  elevatorFloorTitle: string;
  actualFloorNumber: number;
  hardwareFloorNumber: number;
}

/** A space with the titles of what it belongs to: a GridViewData row (mapped) and the spaces of a building, floor or unit. */
export interface BuildingSpaceFullInfo extends BuildingSpace {
  buildingTitle: string;
  buildingNumber: number;
  buildingFloorTitle: string | null;
  ownerBuildingUnitTitle: string | null;
  accessLevelTitle: string | null;
  visitorAccessLevelTitle: string | null;
}

/** POST /api/core/BuildingSpace/Add and /Update body. */
export interface BuildingSpacePayload {
  id: string;
  buildingId: string;
  buildingFloorId: string | null;
  ownerBuildingUnitId: string | null;
  spaceType: SpaceType;
  spaceNature: SpaceNature;
  spaceNumber: string;
  title: string;
  area: number | null;
  capacity: number | null;
  isChargeable: boolean;
  isReservable: boolean;
  isMembershipEnabled: boolean;
  accessLevelId: string | null;
  /** The access level of its guests. null = nobody can be invited to it. */
  visitorAccessLevelId: string | null;
  /** Its guests may bring a car. Used only when the building limits guest cars to the marked units and spaces. */
  isVisitorCarAllowed: boolean;
  /** Complete list: Update replaces the space's elevator floors (set on the elevator page) with it. */
  buildingSpaceElevatorFloors: { elevatorFloorId: string }[];
  /** Complete list: Update replaces the guest floors with it. */
  buildingSpaceVisitorElevatorFloors: { elevatorFloorId: string }[];
  /** Complete list, doors of the access level only. A saved counting door that the user may not see stays without being sent. */
  buildingSpaceCountingDoors: { doorId: string }[];
  /** The backend clears it when the space has no counting door. */
  countingIoType: CountingIoType;
  isActive: boolean;
  description: string | null;
  settingsInJson: string | null;
}

/** POST /api/core/BuildingSpace/Search body (also used for pickers elsewhere, e.g. Contract's target). */
export interface BuildingSpaceSearchFilter {
  buildingIds?: string[];
  buildingFloorIds?: string[];
  spaceNatures?: SpaceNature[];
  isActive?: boolean;
}

export type BuildingSpaceErrorCode =
  | 'missing-fields'
  | 'title-invalid'
  | 'number-invalid'
  | 'not-found'
  | 'building-required'
  | 'type-invalid'
  | 'nature-invalid'
  | 'number-already-exists'
  | 'floor-not-in-building'
  | 'owner-unit-not-in-building'
  | 'owner-unit-only-for-exclusive'
  | 'chargeable-only-for-exclusive'
  | 'reservable-only-for-shared'
  | 'membership-only-for-shared'
  | 'calendar-uses-disabled-usage'
  | 'has-calendar'
  | 'has-dependents'
  | 'area-invalid'
  | 'capacity-invalid'
  | 'access-level-not-found'
  | 'counting-io-type-invalid'
  | 'counting-door-not-in-level'
  | 'elevator-floor-not-found'
  | 'no-visitors'
  | 'load-failed'
  | 'network-error'
  | 'unknown';

export class BuildingSpaceError extends Error {
  code: BuildingSpaceErrorCode;

  constructor(code: BuildingSpaceErrorCode) {
    super(code);
    this.code = code;
    this.name = 'BuildingSpaceError';
  }
}
