import { AxiosError } from 'axios';
import { httpClient } from './httpClient';
import { LOCATION_ENDPOINTS } from './config';
import { extractErrorCodes } from './errorCodes';
import { LocationError, type Location, type LocationPayload, type LocationPeopleChanges } from '../types/location';

const LOCATION_NUMBER_ALREADY_EXISTS = 13001;
const LOCATION_PARENT_CAN_NOT_BE_IN_NODE_HIERARCHY = 13000;

interface LocationWithAccess extends Location {
  personLocations: LocationPayload['personLocations'];
  contractPersonLocationsFullInfo?: { personId: string }[];
  buildingUnitLocationsFullInfo: LocationPayload['buildingUnitLocations'];
  buildingSpaceLocationsFullInfo: LocationPayload['buildingSpaceLocations'];
}

async function getLocationWithAccess(id: string, signal?: AbortSignal): Promise<LocationWithAccess> {
  const { data } = await httpClient.get<LocationWithAccess>(LOCATION_ENDPOINTS.getWithAccess(id), { signal });
  if (data?.id !== id || !Array.isArray(data.personLocations) || !Array.isArray(data.buildingUnitLocationsFullInfo) ||
      !Array.isArray(data.buildingSpaceLocationsFullInfo)) throw new Error('Location access mappings are unavailable');
  return data;
}

function accessMappings(location: LocationWithAccess) {
  return {
    personLocations: location.personLocations.map(({ personId, locationId }) => ({ personId, locationId })),
    buildingUnitLocations: location.buildingUnitLocationsFullInfo.map(({ buildingUnitId, locationId }) => ({ buildingUnitId, locationId })),
    buildingSpaceLocations: location.buildingSpaceLocationsFullInfo.map(({ buildingSpaceId, locationId }) => ({ buildingSpaceId, locationId })),
  };
}

export interface LocationPeopleAccess {
  directIds: ReadonlySet<string>;
  contractIds: ReadonlySet<string>;
}

export async function getLocationPeopleAccess(id: string, signal?: AbortSignal): Promise<LocationPeopleAccess> {
  const location = await getLocationWithAccess(id, signal);
  const directIds = new Set(location.personLocations.map(({ personId }) => personId));
  const contractIds = new Set(location.contractPersonLocationsFullInfo?.map(({ personId }) => personId));
  return { directIds, contractIds };
}

function mapLocationError(err: unknown): LocationError {
  if (!(err instanceof AxiosError)) {
    return new LocationError('unknown');
  }
  if (!err.response) {
    return new LocationError('network-error');
  }
  const errorCodes = extractErrorCodes(err.response.data);
  if (errorCodes.includes(LOCATION_NUMBER_ALREADY_EXISTS)) {
    return new LocationError('number-already-exists');
  }
  if (errorCodes.includes(LOCATION_PARENT_CAN_NOT_BE_IN_NODE_HIERARCHY)) {
    return new LocationError('parent-cycle');
  }
  return new LocationError('unknown');
}

export async function listLocations(signal?: AbortSignal): Promise<Location[]> {
  const { data } = await httpClient.get<Location[]>(LOCATION_ENDPOINTS.getAll, { signal });
  return data;
}

export async function addLocation(payload: LocationPayload): Promise<void> {
  if (!payload.title.trim() || payload.locationNumber <= 0) {
    throw new LocationError('missing-fields');
  }

  try {
    await httpClient.post(LOCATION_ENDPOINTS.add, payload);
  } catch (err) {
    throw mapLocationError(err);
  }
}

export async function updateLocation(payload: LocationPayload, peopleChanges?: LocationPeopleChanges): Promise<void> {
  if (!payload.title.trim() || payload.locationNumber <= 0) {
    throw new LocationError('missing-fields');
  }

  try {
    // Merge the draft into the latest mappings because Update replaces all visible links.
    const location = await getLocationWithAccess(payload.id);
    const mappings = accessMappings(location);
    if (peopleChanges) {
      const links = new Map(mappings.personLocations.map((link) => [link.personId, link]));
      for (const personId of peopleChanges.removed) links.delete(personId);
      for (const personId of peopleChanges.added) links.set(personId, { personId, locationId: payload.id });
      mappings.personLocations = [...links.values()];
    }
    await httpClient.post(LOCATION_ENDPOINTS.update, { ...payload, ...mappings });
  } catch (err) {
    throw mapLocationError(err);
  }
}
