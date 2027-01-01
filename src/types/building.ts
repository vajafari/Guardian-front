/** VisitorCarModeEnumeration: where a guest may bring a car: 1 nowhere, 2 every unit and space, 3 only those with the mark of their own. */
export type VisitorCarMode = 1 | 2 | 3;
export const VISITOR_CAR_MODES: readonly VisitorCarMode[] = [1, 2, 3];

/** Row shape from POST /api/core/Building/Search. */
export interface Building {
  id: string;
  buildingNumber: number;
  title: string;
  /** Guest requests of this building's residents wait for a manager. */
  isVisitorApprovalRequired: boolean;
  visitorCarMode: VisitorCarMode;
  /** A request waits for a manager when the guest comes with a car. */
  isVisitorCarApprovalRequired: boolean;
  /** The park place group that the cars of guests get when nobody chooses another one. null = the capacity is not controlled. */
  visitorParkPlaceGroupId: string | null;
}

/** POST /api/core/Building/Add and /Update body: the building itself. */
export type BuildingPayload = Building;

/** Where a board, a reader device or a camera is installed. Its building decides which users see it; the floor may be unknown. */
export interface InstallPlace {
  buildingId: string;
  buildingFloorId: string | null;
}

/** The names of an install place, joined by the backend. */
export interface InstallPlaceTitles {
  buildingTitle: string;
  buildingFloorTitle: string | null;
}

export type BuildingErrorCode = 'missing-fields' | 'not-found' | 'park-place-group-not-found' | 'in-use' | 'network-error' | 'unknown';

export class BuildingError extends Error {
  code: BuildingErrorCode;

  constructor(code: BuildingErrorCode) {
    super(code);
    this.code = code;
    this.name = 'BuildingError';
  }
}
