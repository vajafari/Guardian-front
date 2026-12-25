/** BuildingSpaceTypeEnumeration — display/list grouping only; rules hang on SpaceNature. */
export type SpaceType = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 99;

/** BuildingSpaceNatureEnumeration — the axis the business rules are built on. */
export type SpaceNature = 1 | 2;

/** Every value of the two enumerations, in the order the forms and filters list them. */
export const SPACE_TYPE_OPTIONS: readonly SpaceType[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 99];
export const SPACE_NATURE_OPTIONS: readonly SpaceNature[] = [1, 2];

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
  /** Guardian-controller access level whose doors reservations/memberships open — optional, shared spaces only. */
  accessLevelId: string | null;
  /** Access-control locations this space's occupants get into — replaces the old single locationId. */
  buildingSpaceLocations: { locationId: string }[];
  isActive: boolean;
  description: string | null;
}

/**
 * GET /api/core/BuildingSpace/GetById/{id} — the space with its location and elevator-floor maps.
 * The GridView rows come without these maps, while Update replaces both with the lists it is sent.
 */
export interface BuildingSpaceDetails extends BuildingSpace {
  buildingSpaceLocationsFullInfo: { locationId: string; locationTitle: string }[];
  /** Elevator floors this space's users may call the elevator to. */
  buildingSpaceElevatorFloors: { elevatorFloorId: string }[];
  buildingSpaceElevatorFloorsFullInfo: BuildingSpaceElevatorFloorFullInfo[];
}

export interface BuildingSpaceElevatorFloorFullInfo {
  elevatorFloorId: string;
  elevatorId: string;
  elevatorTitle: string;
  elevatorFloorTitle: string;
  actualFloorNumber: number;
  hardwareFloorNumber: number;
}

/** GridViewData row, with joined display titles. */
export interface BuildingSpaceFullInfo extends BuildingSpace {
  buildingTitle: string;
  buildingNumber: number;
  buildingFloorTitle: string | null;
  ownerBuildingUnitTitle: string | null;
  accessLevelTitle: string | null;
  buildingSpaceLocationsFullInfo: { locationId: string; locationTitle: string }[];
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
  buildingSpaceLocations: { buildingSpaceId: string; locationId: string }[];
  /** Complete list: Update replaces the space's elevator floors (set on the elevator page) with it. */
  buildingSpaceElevatorFloors: { elevatorFloorId: string }[];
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
  | 'access-level-only-for-shared'
  | 'calendar-uses-disabled-usage'
  | 'has-calendar'
  | 'has-dependents'
  | 'area-invalid'
  | 'capacity-invalid'
  | 'location-not-found'
  | 'elevator-floor-not-found'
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
