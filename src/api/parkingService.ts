import { AxiosError } from 'axios';
import { httpClient } from './httpClient';
import { PARKING_ENDPOINTS } from './config';
import { extractErrorCodes } from './errorCodes';
import { ParkingError, type Parking, type ParkingFullInfo } from '../types/parking';

/** Deleting: a door or a recorded traffic points to the parking. */
const RECORD_IS_IN_USE = 10;
const BUILDING_STATUS_BUILDING_NOT_FOUND = 4500;
const PARKING_STATUS_PARKING_MUST_HAVE_TITLE = 21000;
const PARKING_STATUS_PARKING_NOT_FOUND_IN_DATABASE = 21001;
const PARKING_STATUS_PARKING_HAS_PARK_PLACE_GROUP = 21019;

/**
 * GridViewData rows come back PascalCase (unlike every other endpoint in this
 * app, which is camelCase) and use "" instead of null for empty nvarchar
 * fields — same convention as every other GridView row.
 */
export interface ParkingGridRow {
  Id: string;
  BuildingId: string;
  Title: string;
  BuildingTitle: string;
}

export function mapParkingGridRow(row: ParkingGridRow): ParkingFullInfo {
  return {
    id: row.Id,
    buildingId: row.BuildingId,
    title: row.Title,
    buildingTitle: row.BuildingTitle,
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
  if (errorCodes.includes(BUILDING_STATUS_BUILDING_NOT_FOUND)) {
    return new ParkingError('building-not-found');
  }
  if (errorCodes.includes(PARKING_STATUS_PARKING_HAS_PARK_PLACE_GROUP)) {
    return new ParkingError('has-park-place-group');
  }
  if (errorCodes.includes(PARKING_STATUS_PARKING_NOT_FOUND_IN_DATABASE)) {
    return new ParkingError('not-found');
  }
  if (errorCodes.includes(RECORD_IS_IN_USE)) {
    return new ParkingError('in-use');
  }
  return new ParkingError('unknown');
}

export async function getParkingById(id: string): Promise<ParkingFullInfo | null> {
  const { data } = await httpClient.get<ParkingFullInfo | null>(PARKING_ENDPOINTS.getById(id));
  return data ?? null;
}

/** The parkings of the buildings the current user may see — used by pickers (the parking of a door or a park place group, title lookups). */
export async function listParkings(): Promise<ParkingFullInfo[]> {
  const { data } = await httpClient.get<ParkingFullInfo[]>(PARKING_ENDPOINTS.getAll);
  return data;
}

export async function addParking(payload: Parking): Promise<void> {
  if (!payload.title.trim() || !payload.buildingId) {
    throw new ParkingError('missing-fields');
  }
  try {
    await httpClient.post(PARKING_ENDPOINTS.add, payload);
  } catch (err) {
    throw mapParkingError(err);
  }
}

export async function updateParking(payload: Parking): Promise<void> {
  if (!payload.title.trim() || !payload.buildingId) {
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
