/** Row shape from GET /api/core/ParkPlaceGroup/GetById/{id} and GetAll — body for Add/Update too (DtoParkPlaceGroup directly, no SaveModel). */
export interface ParkPlaceGroup {
  id: string;
  parkingId: string;
  title: string;
  simultaneousCarCount: number;
  priority: number;
}

export type ParkPlaceGroupErrorCode = 'missing-fields' | 'parking-not-found' | 'in-use' | 'not-found' | 'network-error' | 'unknown';

export class ParkPlaceGroupError extends Error {
  code: ParkPlaceGroupErrorCode;

  constructor(code: ParkPlaceGroupErrorCode) {
    super(code);
    this.code = code;
    this.name = 'ParkPlaceGroupError';
  }
}
