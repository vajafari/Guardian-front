/** CarTypeEnumeration. */
export type CarType = 1 | 2; // 1 Person, 2 Visitor

/** CarPlateTypeEnumeration. */
export type CarPlateType = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;

/** CarVerificationStyleEnumeration — [Flags]. */
export type CarVerificationStyle = 1 | 2 | 3; // 1 Tag, 2 Plate, 3 Tag|Plate

/**
 * Row shape from GET /api/core/Car/GetById/{id} and /GetByPersonId/{personId} — body for AddPersonCar/UpdatePersonCar too (DtoCar
 * directly). GetById sends the groups in carParkPlaceGroupsFullInfo instead (getCarById moves them here).
 */
export interface Car {
  id: string;
  title: string;
  carType: CarType;
  plateString: string;
  plateType: CarPlateType;
  modelName: string | null;
  color: string | null;
  tagNumber: string | null;
  autoOpenDoor: boolean;
  carDescription: string | null;
  startDateTime: string | null;
  endDateTime: string | null;
  verificationStyle: CarVerificationStyle;
  isActive: boolean;
  carParkPlaceGroups: { parkPlaceGroupId: string }[];
}

/** GridViewData row, with joined person display fields. */
export interface CarFullInfo extends Car {
  /** The owning Person's id — backend field is (sic) "PersinId", a typo for PersonId. */
  personId: string | null;
  personNumberOnDevice: number | null;
  firstName: string | null;
  lastName: string | null;
  nationalId: string | null;
}

export type CarErrorCode =
  | 'missing-fields'
  | 'plate-string-required'
  | 'tag-number-must-be-unique'
  | 'plate-string-must-be-unique'
  | 'car-type-invalid'
  | 'car-type-cannot-change'
  | 'plate-type-invalid'
  | 'start-date-after-end-date'
  | 'not-found'
  | 'network-error'
  | 'unknown';

export class CarError extends Error {
  code: CarErrorCode;

  constructor(code: CarErrorCode) {
    super(code);
    this.code = code;
    this.name = 'CarError';
  }
}
