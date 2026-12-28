import { AxiosError } from 'axios';
import { httpClient } from './httpClient';
import { PARK_PLACE_GROUP_ENDPOINTS } from './config';
import { extractErrorCodes } from './errorCodes';
import { ParkPlaceGroupError, type ParkPlaceGroup } from '../types/parkPlaceGroup';

/** Deleting: a recorded traffic points to the group. A car that has it only loses it. */
const RECORD_IS_IN_USE = 10;
const PARKING_STATUS_PARKING_NOT_FOUND_IN_DATABASE = 21001;

/** GridViewData row — PascalCase, matches DtoParkPlaceGroup exactly (no joined titles; resolve ParkingTitle client-side). */
export interface ParkPlaceGroupGridRow {
  Id: string;
  ParkingId: string;
  Title: string;
  SimultaneousCarCount: number;
  Priority: number;
}

export function mapParkPlaceGroupGridRow(row: ParkPlaceGroupGridRow): ParkPlaceGroup {
  return {
    id: row.Id,
    parkingId: row.ParkingId,
    title: row.Title,
    simultaneousCarCount: row.SimultaneousCarCount,
    priority: row.Priority,
  };
}

function mapParkPlaceGroupError(err: unknown): ParkPlaceGroupError {
  if (!(err instanceof AxiosError)) {
    return new ParkPlaceGroupError('unknown');
  }
  if (!err.response) {
    return new ParkPlaceGroupError('network-error');
  }
  const errorCodes = extractErrorCodes(err.response.data);
  if (errorCodes.includes(PARKING_STATUS_PARKING_NOT_FOUND_IN_DATABASE)) {
    return new ParkPlaceGroupError('parking-not-found');
  }
  if (errorCodes.includes(RECORD_IS_IN_USE)) {
    return new ParkPlaceGroupError('in-use');
  }
  return new ParkPlaceGroupError('unknown');
}

export async function getParkPlaceGroupById(id: string): Promise<ParkPlaceGroup | null> {
  const { data } = await httpClient.get<ParkPlaceGroup | null>(PARK_PLACE_GROUP_ENDPOINTS.getById(id));
  return data ?? null;
}

/** All park place groups the current user can see — used by Car's multi-select. */
export async function listParkPlaceGroups(): Promise<ParkPlaceGroup[]> {
  const { data } = await httpClient.get<ParkPlaceGroup[]>(PARK_PLACE_GROUP_ENDPOINTS.getAll);
  return data;
}

function validatePayload(payload: ParkPlaceGroup) {
  if (!payload.title.trim() || !payload.parkingId) {
    throw new ParkPlaceGroupError('missing-fields');
  }
}

export async function addParkPlaceGroup(payload: ParkPlaceGroup): Promise<void> {
  validatePayload(payload);
  try {
    await httpClient.post(PARK_PLACE_GROUP_ENDPOINTS.add, payload);
  } catch (err) {
    throw mapParkPlaceGroupError(err);
  }
}

export async function updateParkPlaceGroup(payload: ParkPlaceGroup): Promise<void> {
  validatePayload(payload);
  try {
    await httpClient.post(PARK_PLACE_GROUP_ENDPOINTS.update, payload);
  } catch (err) {
    throw mapParkPlaceGroupError(err);
  }
}

export async function deleteParkPlaceGroup(id: string): Promise<void> {
  try {
    await httpClient.post(PARK_PLACE_GROUP_ENDPOINTS.delete(id));
  } catch (err) {
    throw mapParkPlaceGroupError(err);
  }
}
