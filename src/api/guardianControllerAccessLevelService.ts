import { AxiosError } from 'axios';
import { httpClient } from './httpClient';
import { GUARDIAN_CONTROLLER_ACCESS_LEVEL_ENDPOINTS } from './config';
import { extractErrorCodes } from './errorCodes';
import {
  AccessLevelError,
  type AccessLevelDoorFullInfo,
  type AccessLevelFullInfo,
  type AccessLevelListItem,
  type AccessLevelSavePayload,
} from '../types/guardianControllerAccessLevel';

const GUARDIAN_CONTROLLER_STATUS_ACCESS_LEVEL_NOT_FOUND_IN_DATABASE = 36000;
const GUARDIAN_CONTROLLER_STATUS_ACCESS_LEVEL_TITLE_IS_NOT_VALID = 36001;
const GUARDIAN_CONTROLLER_STATUS_ACCESS_LEVEL_NUMBER_IS_NOT_VALID = 36002;
const GUARDIAN_CONTROLLER_STATUS_ACCESS_LEVEL_DETAILS_AT_LEASE_ONE_ACCESS_DATA_SHOULD_BE_DEFINED = 36003;
const GUARDIAN_CONTROLLER_STATUS_ACCESS_LEVEL_DOOR_ID_IS_NOT_VALID = 36004;
const GUARDIAN_CONTROLLER_STATUS_ACCESS_LEVEL_NUMBER_MUST_BE_UNIQUE = 36202;
const GUARDIAN_CONTROLLER_STATUS_ACCESS_LEVEL_IS_USED_IN_ACCESS_GROUP = 36203;
const GUARDIAN_CONTROLLER_STATUS_ACCESS_LEVEL_IS_USED_IN_TEMP_ACCESS = 36231;
const GUARDIAN_CONTROLLER_STATUS_ACCESS_LEVEL_IS_USED_IN_BUILDING_UNIT_OR_SPACE = 36258;
const GUARDIAN_CONTROLLER_STATUS_ACCESS_LEVEL_CHANGE_REMOVES_COUNTING_DOOR_OF_BUILDING_SPACE = 36262;
/** Also returned for a unit or space the user has no access to. */
const BUILDING_STATUS_BUILDING_UNIT_NOT_FOUND = 4506;
const BUILDING_STATUS_BUILDING_SPACE_NOT_FOUND = 4510;

function mapAccessLevelError(err: unknown): AccessLevelError {
  if (!(err instanceof AxiosError)) {
    return new AccessLevelError('unknown');
  }
  if (!err.response) {
    return new AccessLevelError('network-error');
  }
  const errorCodes = extractErrorCodes(err.response.data);
  if (errorCodes.includes(GUARDIAN_CONTROLLER_STATUS_ACCESS_LEVEL_IS_USED_IN_ACCESS_GROUP)) {
    return new AccessLevelError('used-in-access-group');
  }
  if (errorCodes.includes(GUARDIAN_CONTROLLER_STATUS_ACCESS_LEVEL_IS_USED_IN_TEMP_ACCESS)) {
    return new AccessLevelError('used-in-temp-access');
  }
  if (errorCodes.includes(GUARDIAN_CONTROLLER_STATUS_ACCESS_LEVEL_IS_USED_IN_BUILDING_UNIT_OR_SPACE)) {
    return new AccessLevelError('used-in-building-place');
  }
  if (errorCodes.includes(GUARDIAN_CONTROLLER_STATUS_ACCESS_LEVEL_CHANGE_REMOVES_COUNTING_DOOR_OF_BUILDING_SPACE)) {
    return new AccessLevelError('removes-counting-door');
  }
  if (errorCodes.includes(BUILDING_STATUS_BUILDING_UNIT_NOT_FOUND) || errorCodes.includes(BUILDING_STATUS_BUILDING_SPACE_NOT_FOUND)) {
    return new AccessLevelError('place-invalid');
  }
  if (errorCodes.includes(GUARDIAN_CONTROLLER_STATUS_ACCESS_LEVEL_NUMBER_MUST_BE_UNIQUE)) {
    return new AccessLevelError('number-duplicate');
  }
  if (errorCodes.includes(GUARDIAN_CONTROLLER_STATUS_ACCESS_LEVEL_NUMBER_IS_NOT_VALID)) {
    return new AccessLevelError('number-invalid');
  }
  if (errorCodes.includes(GUARDIAN_CONTROLLER_STATUS_ACCESS_LEVEL_DOOR_ID_IS_NOT_VALID)) {
    return new AccessLevelError('door-invalid');
  }
  if (errorCodes.includes(GUARDIAN_CONTROLLER_STATUS_ACCESS_LEVEL_DETAILS_AT_LEASE_ONE_ACCESS_DATA_SHOULD_BE_DEFINED)) {
    return new AccessLevelError('details-required');
  }
  if (errorCodes.includes(GUARDIAN_CONTROLLER_STATUS_ACCESS_LEVEL_TITLE_IS_NOT_VALID)) {
    return new AccessLevelError('title-invalid');
  }
  if (errorCodes.includes(GUARDIAN_CONTROLLER_STATUS_ACCESS_LEVEL_NOT_FOUND_IN_DATABASE)) {
    return new AccessLevelError('not-found');
  }
  return new AccessLevelError('unknown');
}

export async function getAccessLevelById(id: string): Promise<AccessLevelFullInfo | null> {
  const { data } = await httpClient.get<AccessLevelFullInfo | null>(GUARDIAN_CONTROLLER_ACCESS_LEVEL_ENDPOINTS.getById(id));
  return data ?? null;
}

/** The doors of a level that the user may see, by board and door number. Open to the menus that choose counting doors too (temporary access, spaces). */
export async function getAccessLevelDoors(id: string): Promise<AccessLevelDoorFullInfo[]> {
  const { data } = await httpClient.get<AccessLevelDoorFullInfo[]>(GUARDIAN_CONTROLLER_ACCESS_LEVEL_ENDPOINTS.getDoors(id));
  return data;
}

export async function getAllAccessLevels(): Promise<AccessLevelListItem[]> {
  const { data } = await httpClient.get<AccessLevelListItem[]>(GUARDIAN_CONTROLLER_ACCESS_LEVEL_ENDPOINTS.getAll);
  return data;
}

export async function getFirstUnusedAccessLevelNumber(): Promise<number> {
  const { data } = await httpClient.get<number>(GUARDIAN_CONTROLLER_ACCESS_LEVEL_ENDPOINTS.getFirstUnusedNumber);
  return data;
}

export async function saveAccessLevel(payload: AccessLevelSavePayload, isEdit: boolean): Promise<void> {
  if (!payload.title.trim() || payload.accessLevelDoors.length === 0) {
    throw new AccessLevelError('details-required');
  }
  try {
    await httpClient.post(GUARDIAN_CONTROLLER_ACCESS_LEVEL_ENDPOINTS.save(isEdit ? 1 : 0), payload);
  } catch (err) {
    throw mapAccessLevelError(err);
  }
}

export async function deleteAccessLevel(id: string): Promise<void> {
  try {
    await httpClient.post(GUARDIAN_CONTROLLER_ACCESS_LEVEL_ENDPOINTS.delete(id));
  } catch (err) {
    throw mapAccessLevelError(err);
  }
}

export async function sendAccessLevelToDevice(deviceId: string, id: string): Promise<void> {
  try {
    await httpClient.post(GUARDIAN_CONTROLLER_ACCESS_LEVEL_ENDPOINTS.sendToDevice(deviceId, id));
  } catch (err) {
    throw mapAccessLevelError(err);
  }
}
