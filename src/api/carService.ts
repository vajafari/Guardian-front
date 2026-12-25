import { AxiosError } from 'axios';
import { httpClient } from './httpClient';
import { CAR_ENDPOINTS } from './config';
import { extractErrorCodes } from './errorCodes';
import { CarError, type Car, type CarFullInfo } from '../types/car';

const CAR_STATUS_MUST_HAVE_PLATE_STRING = 19001;
const CAR_STATUS_TAG_NUMBER_MUST_BE_UNIQUE = 19003;
const CAR_STATUS_PLATE_STRING_MUST_BE_UNIQUE = 19004;
const CAR_STATUS_CAR_TYPE_NOT_VALID = 19018;
const CAR_STATUS_CAR_START_DATE_MUST_BE_LESS_THAN_END_DATE = 19024;
const CAR_STATUS_PLATE_TYPE_IS_NOT_VALID = 19032;
const CAR_STATUS_CAR_TYPE_CAN_NOT_BE_CHANGED = 19033;
const CAR_STATUS_CAR_NOT_FOUND_IN_DATABASE = 19000;

/**
 * GridViewData rows come back PascalCase (unlike every other endpoint in this
 * app, which is camelCase) and use "" instead of null for empty nvarchar
 * fields — same convention as every other GridView row.
 */
export interface CarGridRow {
  Id: string;
  Title: string;
  CarType: number;
  PlateString: string;
  PlateType: number;
  ModelName: string;
  Color: string;
  TagNumber: string;
  AutoOpenDoor: boolean;
  CarDescription: string;
  StartDateTime: string;
  EndDateTime: string;
  VerificationStyle: number;
  IsActive: boolean;
  /** (sic) backend field is "PersinId", a typo for PersonId. */
  PersinId: string | null;
  PersonNumberOnDevice: number | null;
  FirstName: string;
  LastName: string;
  NationalId: string;
}

function emptyToNull(value: string): string | null {
  return value === '' ? null : value;
}

export function mapCarGridRow(row: CarGridRow): CarFullInfo {
  return {
    id: row.Id,
    title: row.Title,
    carType: row.CarType as CarFullInfo['carType'],
    plateString: row.PlateString,
    plateType: row.PlateType as CarFullInfo['plateType'],
    modelName: emptyToNull(row.ModelName),
    color: emptyToNull(row.Color),
    tagNumber: emptyToNull(row.TagNumber),
    autoOpenDoor: row.AutoOpenDoor,
    carDescription: emptyToNull(row.CarDescription),
    startDateTime: emptyToNull(row.StartDateTime),
    endDateTime: emptyToNull(row.EndDateTime),
    verificationStyle: row.VerificationStyle as CarFullInfo['verificationStyle'],
    isActive: row.IsActive,
    carParkPlaceGroups: [],
    personId: row.PersinId,
    personNumberOnDevice: row.PersonNumberOnDevice,
    firstName: emptyToNull(row.FirstName),
    lastName: emptyToNull(row.LastName),
    nationalId: emptyToNull(row.NationalId),
  };
}

function mapCarError(err: unknown): CarError {
  if (!(err instanceof AxiosError)) {
    return new CarError('unknown');
  }
  if (!err.response) {
    return new CarError('network-error');
  }
  const errorCodes = extractErrorCodes(err.response.data);
  if (errorCodes.includes(CAR_STATUS_MUST_HAVE_PLATE_STRING)) {
    return new CarError('plate-string-required');
  }
  if (errorCodes.includes(CAR_STATUS_TAG_NUMBER_MUST_BE_UNIQUE)) {
    return new CarError('tag-number-must-be-unique');
  }
  if (errorCodes.includes(CAR_STATUS_PLATE_STRING_MUST_BE_UNIQUE)) {
    return new CarError('plate-string-must-be-unique');
  }
  if (errorCodes.includes(CAR_STATUS_CAR_TYPE_NOT_VALID)) {
    return new CarError('car-type-invalid');
  }
  if (errorCodes.includes(CAR_STATUS_CAR_TYPE_CAN_NOT_BE_CHANGED)) {
    return new CarError('car-type-cannot-change');
  }
  if (errorCodes.includes(CAR_STATUS_PLATE_TYPE_IS_NOT_VALID)) {
    return new CarError('plate-type-invalid');
  }
  if (errorCodes.includes(CAR_STATUS_CAR_START_DATE_MUST_BE_LESS_THAN_END_DATE)) {
    return new CarError('start-date-after-end-date');
  }
  if (errorCodes.includes(CAR_STATUS_CAR_NOT_FOUND_IN_DATABASE)) {
    return new CarError('not-found');
  }
  return new CarError('unknown');
}

/** GetById answer: its groups come in carParkPlaceGroupsFullInfo, while carParkPlaceGroups is empty there. */
interface CarByIdResponse extends Car {
  carParkPlaceGroupsFullInfo?: { parkPlaceGroupId: string }[] | null;
}

/**
 * The car with its park place groups, for its edit form: the GridView row has no groups, and UpdatePersonCar replaces the
 * car's groups with the list it is sent.
 */
export async function getCarById(id: string): Promise<Car | null> {
  const { data } = await httpClient.get<CarByIdResponse | null>(CAR_ENDPOINTS.getById(id));
  if (!data) return null;
  const { carParkPlaceGroupsFullInfo, ...car } = data;
  const groups = car.carParkPlaceGroups?.length ? car.carParkPlaceGroups : carParkPlaceGroupsFullInfo ?? [];
  return { ...car, carParkPlaceGroups: groups.map(({ parkPlaceGroupId }) => ({ parkPlaceGroupId })) };
}

export async function getCarsByPersonId(personId: string): Promise<Car[]> {
  const { data } = await httpClient.get<Car[]>(CAR_ENDPOINTS.getByPersonId(personId));
  return data;
}

/** No plain "search all" endpoint exists with normal admin auth — reuses GridViewData with a large page size (same convention as listAllDevices). */
export async function listAllCars(): Promise<CarFullInfo[]> {
  const { data } = await httpClient.get<{ rows: CarGridRow[] }>(CAR_ENDPOINTS.gridView, {
    params: { C: '', S: 'Title¤1', P: 1, I: 1000 },
  });
  return data.rows.map(mapCarGridRow);
}

function validatePayload(payload: Car) {
  if (!payload.title.trim() || !payload.plateString.trim()) {
    throw new CarError('missing-fields');
  }
}

export async function addPersonCar(personId: string, payload: Car): Promise<void> {
  validatePayload(payload);
  try {
    await httpClient.post(CAR_ENDPOINTS.addPersonCar(personId), payload);
  } catch (err) {
    throw mapCarError(err);
  }
}

export async function updatePersonCar(personId: string, payload: Car): Promise<void> {
  validatePayload(payload);
  try {
    await httpClient.post(CAR_ENDPOINTS.updatePersonCar(personId), payload);
  } catch (err) {
    throw mapCarError(err);
  }
}

export async function deleteCar(id: string): Promise<void> {
  try {
    await httpClient.post(CAR_ENDPOINTS.delete(id));
  } catch (err) {
    throw mapCarError(err);
  }
}
