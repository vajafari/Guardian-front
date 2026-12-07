/** Row shape from GET /api/core/Parking/GetById/{id} and /GetAll — body for Add/Update too (DtoParking directly, no SaveModel). */
export interface Parking {
  id: string;
  locationId: string;
  title: string;
}

/** GridViewData row, with joined display titles. */
export interface ParkingFullInfo extends Parking {
  locationTitle: string;
}

export type ParkingErrorCode =
  | 'missing-fields'
  | 'title-required'
  | 'not-found'
  | 'location-already-has-parking'
  | 'has-park-place-group'
  | 'network-error'
  | 'unknown';

export class ParkingError extends Error {
  code: ParkingErrorCode;

  constructor(code: ParkingErrorCode) {
    super(code);
    this.code = code;
    this.name = 'ParkingError';
  }
}
