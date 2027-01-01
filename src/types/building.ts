/** Row shape from POST /api/core/Building/Search. */
export interface Building {
  id: string;
  buildingNumber: number;
  title: string;
  /** Guest requests of this building's residents wait for a manager. */
  isVisitorApprovalRequired: boolean;
}

/** POST /api/core/Building/Add and /Update body. */
export interface BuildingPayload {
  id: string;
  buildingNumber: number;
  title: string;
  /** Guest requests of this building's residents wait for a manager. */
  isVisitorApprovalRequired: boolean;
}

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

export type BuildingErrorCode = 'missing-fields' | 'not-found' | 'in-use' | 'network-error' | 'unknown';

export class BuildingError extends Error {
  code: BuildingErrorCode;

  constructor(code: BuildingErrorCode) {
    super(code);
    this.code = code;
    this.name = 'BuildingError';
  }
}
