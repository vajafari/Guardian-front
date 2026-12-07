import { AxiosError } from 'axios';
import { httpClient } from './httpClient';
import { PARKING_ENDPOINTS } from './config';
import { extractErrorCodes } from './errorCodes';
import { ParkingError, type Parking, type ParkingFullInfo } from '../types/parking';

const PARKING_STATUS_PARKING_MUST_HAVE_TITLE = 21000;
const PARKING_STATUS_PARKING_NOT_FOUND_IN_DATABASE = 21001;
const PARKING_STATUS_LOCATION_IS_ASSIGNED_TO_ANOTHER_PARKING = 21002;
const PARKING_STATUS_PARKING_HAS_PARK_PLACE_GROUP = 21019;

/**
 * GridViewData rows come back PascalCase (unlike every other endpoint in this
 * app, which is camelCase) and use "" instead of null for empty nvarchar
 * fields — same convention as every other GridView row.
 */
export interface ParkingGridRow {
  Id: string;
  LocationId: string;
  Title: string;
  LocationTitle: string;
}

export function mapParkingGridRow(row: ParkingGridRow): ParkingFullInfo {
  return {
    id: row.Id,
    locationId: row.LocationId,
    title: row.Title,
    locationTitle: row.LocationTitle,
  };
}

function mapParkingError(err: unknown): ParkingError {
  if (!(err instanceof AxiosError)) {
    return new ParkingError('unknown');
  }
  if (!err.response) {
    return new ParkingError('network-error');
  }
  const errorCodes = extractErrorCodes(err.response.data);
  if (errorCodes.includes(PARKING_STATUS_PARKING_MUST_HAVE_TITLE)) {
    return new ParkingError('title-required');
  }
  if (errorCodes.includes(PARKING_STATUS_LOCATION_IS_ASSIGNED_TO_ANOTHER_PARKING)) {
    return new ParkingError('location-already-has-parking');
  }
  if (errorCodes.includes(PARKING_STATUS_PARKING_HAS_PARK_PLACE_GROUP)) {
    return new ParkingError('has-park-place-group');
  }
  if (errorCodes.includes(PARKING_STATUS_PARKING_NOT_FOUND_IN_DATABASE)) {
    return new ParkingError('not-found');
  }
  return new ParkingError('unknown');
}

export async function getParkingById(id: string): Promise<Parking | null> {
  const { data } = await httpClient.get<Parking | null>(PARKING_ENDPOINTS.getById(id));
  return data ?? null;
}

/** All parkings the current user can see — used by pickers (ParkPlaceGroup's parking select, title lookups). */
export async function listParkings(): Promise<Parking[]> {
  const { data } = await httpClient.get<Parking[]>(PARKING_ENDPOINTS.getAll);
  return data;
}

export async function addParking(payload: Parking): Promise<void> {
  if (!payload.title.trim() || !payload.locationId) {
    throw new ParkingError('missing-fields');
  }
  try {
    await httpClient.post(PARKING_ENDPOINTS.add, payload);
  } catch (err) {
    throw mapParkingError(err);
  }
}

export async function updateParking(payload: Parking): Promise<void> {
  if (!payload.title.trim() || !payload.locationId) {
    throw new ParkingError('missing-fields');
  }
  try {
    await httpClient.post(PARKING_ENDPOINTS.update, payload);
  } catch (err) {
    throw mapParkingError(err);
  }
}

export async function deleteParking(id: string): Promise<void> {
  try {
    await httpClient.post(PARKING_ENDPOINTS.delete(id));
  } catch (err) {
    throw mapParkingError(err);
  }
}
