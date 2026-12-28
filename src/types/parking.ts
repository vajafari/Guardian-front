/** A parking of a building; the body of Add and Update (DtoParking directly, no SaveModel). */
export interface Parking {
  id: string;
  buildingId: string;
  title: string;
}

/** Row shape from GET /api/core/Parking/GetById/{id}, /GetAll and GridViewData: with the title of its building. */
export interface ParkingFullInfo extends Parking {
  buildingTitle: string;
}

export type ParkingErrorCode =
  | 'missing-fields'
  | 'title-required'
  | 'building-not-found'
  | 'not-found'
  | 'has-park-place-group'
  | 'in-use'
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
