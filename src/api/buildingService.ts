import { AxiosError } from 'axios';
import { httpClient } from './httpClient';
import { BUILDING_ENDPOINTS } from './config';
import { extractErrorCodes } from './errorCodes';
import { BuildingError, type BuildingPayload, type Building } from '../types/building';
import { sortBuildings, sortBuildingTree } from '../utils/buildingOrder';
import type { BuildingFullInfo } from '../types/buildingFloor';

/** Delete of a building that still has floors, spaces, user groups or financial documents. */
const GENERAL_OBJECT_HAS_FOREIGN_KEY_CONSTRAINT = 10;
const BUILDING_STATUS_BUILDING_NOT_FOUND = 4500;
/** The chosen park place group of the guests was deleted, or the user may not see its parking. */
const PARKING_STATUS_PARK_PLACE_GROUP_NOT_FOUND = 21018;

function mapBuildingError(err: unknown): BuildingError {
  if (!(err instanceof AxiosError)) {
    return new BuildingError('unknown');
  }
  if (!err.response) {
    return new BuildingError('network-error');
  }
  const errorCodes = extractErrorCodes(err.response.data);
  if (errorCodes.includes(BUILDING_STATUS_BUILDING_NOT_FOUND)) {
    return new BuildingError('not-found');
  }
  if (errorCodes.includes(PARKING_STATUS_PARK_PLACE_GROUP_NOT_FOUND)) {
    return new BuildingError('park-place-group-not-found');
  }
  if (errorCodes.includes(GENERAL_OBJECT_HAS_FOREIGN_KEY_CONSTRAINT)) {
    return new BuildingError('in-use');
  }
  return new BuildingError('unknown');
}

export async function searchBuildings(): Promise<Building[]> {
  const { data } = await httpClient.post<Building[]>(BUILDING_ENDPOINTS.search, {});
  return sortBuildings(data);
}

/** Every building the user may see with its floors, for the place of a device or a camera. */
export async function searchBuildingsWithFloors(): Promise<BuildingFullInfo[]> {
  const { data } = await httpClient.post<BuildingFullInfo[]>(BUILDING_ENDPOINTS.search, { includeFloorsFullInfo: true });
  return sortBuildings(data).map(sortBuildingTree);
}

/** Every building the user may see with its floors and their units. */
export async function searchBuildingsWithUnits(): Promise<BuildingFullInfo[]> {
  const { data } = await httpClient.post<BuildingFullInfo[]>(BUILDING_ENDPOINTS.search, { includeFloorsFullInfo: true, includeUnitsFullInfo: true });
  return sortBuildings(data).map(sortBuildingTree);
}

/** Every building the user may see with its floors, units and spaces, each unit and space with its access level: one call for the whole tree. */
export async function searchBuildingTrees(): Promise<BuildingFullInfo[]> {
  const { data } = await httpClient.post<BuildingFullInfo[]>(BUILDING_ENDPOINTS.search, {
    includeFloorsFullInfo: true, includeUnitsFullInfo: true, includeSpacesFullInfo: true,
  });
  return sortBuildings(data).map(sortBuildingTree);
}

export async function addBuilding(payload: BuildingPayload): Promise<void> {
  if (!payload.title.trim() || payload.buildingNumber <= 0) {
    throw new BuildingError('missing-fields');
  }

  try {
    await httpClient.post(BUILDING_ENDPOINTS.add, payload);
  } catch (err) {
    throw mapBuildingError(err);
  }
}

export async function updateBuilding(payload: BuildingPayload): Promise<void> {
  if (!payload.title.trim() || payload.buildingNumber <= 0) {
    throw new BuildingError('missing-fields');
  }

  try {
    await httpClient.post(BUILDING_ENDPOINTS.update, payload);
  } catch (err) {
    throw mapBuildingError(err);
  }
}

export async function deleteBuilding(id: string): Promise<void> {
  try {
    await httpClient.post(BUILDING_ENDPOINTS.delete(id));
  } catch (err) {
    throw mapBuildingError(err);
  }
}

export async function getBuildingById(id: string, signal?: AbortSignal): Promise<BuildingFullInfo | null> {
  const { data } = await httpClient.get<BuildingFullInfo | null>(BUILDING_ENDPOINTS.getById(id), { signal });
  return data ? sortBuildingTree(data) : null;
}
