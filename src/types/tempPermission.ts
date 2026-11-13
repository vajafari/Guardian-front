/** POST /api/core/TempPermission/Save body — insert-only, no Id and no Update (a wrong permission is deleted and re-saved). */
export interface TempPermissionPayload {
  startDateTime: string;
  endDateTime: string;
  locationId: string;
  personId: string;
  description: string | null;
  /** JSON-serialized { elevatorFloorIds: string[] } — elevator floor picker not built this pass, always sent empty. */
  accessGroupDataInJson: string;
}

/** Row shape from GET /api/core/TempPermission/GetById/{id} and GridViewData. */
export interface TempPermissionFullInfo {
  id: string;
  personId: string;
  locationId: string;
  startDateTime: string;
  endDateTime: string;
  description: string | null;
  locationNumber: number;
  locationTitle: string;
  personNumberOnDevice: number;
  firstName: string | null;
  lastName: string | null;
  nationalId: string | null;
}

export type TempPermissionErrorCode =
  | 'missing-fields'
  | 'end-date-invalid'
  | 'already-has-access'
  | 'overlaps-other-permission'
  | 'not-found'
  | 'expired'
  | 'start-date-invalid'
  | 'person-has-unended-permission'
  | 'network-error'
  | 'unknown';

export class TempPermissionError extends Error {
  code: TempPermissionErrorCode;

  constructor(code: TempPermissionErrorCode) {
    super(code);
    this.code = code;
    this.name = 'TempPermissionError';
  }
}
