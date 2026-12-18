import { AxiosError } from 'axios';
import { httpClient } from './httpClient';
import { GUARDIAN_CONTROLLER_ACCESS_GROUP_ENDPOINTS } from './config';
import { extractErrorCodes } from './errorCodes';
import {
  AccessGroupError,
  type AccessGroupFullInfo,
  type AccessGroupListItem,
  type AccessGroupSavePayload,
} from '../types/guardianControllerAccessGroup';

const GUARDIAN_CONTROLLER_STATUS_ACCESS_GROUP_NUMBER_IS_NOT_VALID = 32015;
const GUARDIAN_CONTROLLER_STATUS_ACCESS_GROUP_TITLE_IS_NOT_VALID = 32016;
const GUARDIAN_CONTROLLER_STATUS_ACCESS_GROUP_DETAILS_AT_LEASE_ONE_ACCESS_DATA_SHOULD_BE_DEFINED = 32017;
const GUARDIAN_CONTROLLER_STATUS_ACCESS_GROUP_CALENDAR_NUMBER_IS_NOT_VALID = 32021;
const GUARDIAN_CONTROLLER_STATUS_ACCESS_GROUP_NOT_FOUND_IN_DATABASE = 32022;
const GUARDIAN_CONTROLLER_STATUS_ACCESS_GROUP_ACCESS_LEVEL_NUMBERS_NOT_VALID = 36008;
const GUARDIAN_CONTROLLER_STATUS_ACCESS_GROUP_NUMBER_MUST_BE_UNIQUE = 36204;
const GUARDIAN_CONTROLLER_STATUS_ACCESS_GROUP_IS_USED_IN_DOOR = 36216;
const PERSON_STATUS_PERSON_NOT_FOUND_AUTHORIZED_TO_ACCESS_TO_IT = 6001;
const CAR_STATUS_CAR_NOT_FOUND_IN_DATABASE = 19000;
const BUILDING_STATUS_BUILDING_UNIT_NOT_FOUND = 4506;

function mapAccessGroupError(err: unknown): AccessGroupError {
  if (!(err instanceof AxiosError)) return new AccessGroupError('unknown');
  if (!err.response) return new AccessGroupError('network-error');
  const errorCodes = extractErrorCodes(err.response.data);
  if (errorCodes.includes(GUARDIAN_CONTROLLER_STATUS_ACCESS_GROUP_IS_USED_IN_DOOR)) return new AccessGroupError('used-in-door');
  if (errorCodes.includes(GUARDIAN_CONTROLLER_STATUS_ACCESS_GROUP_NUMBER_MUST_BE_UNIQUE)) return new AccessGroupError('number-duplicate');
  if (errorCodes.includes(CAR_STATUS_CAR_NOT_FOUND_IN_DATABASE)) return new AccessGroupError('car-invalid');
  if (errorCodes.includes(BUILDING_STATUS_BUILDING_UNIT_NOT_FOUND)) return new AccessGroupError('unit-invalid');
  if (errorCodes.includes(PERSON_STATUS_PERSON_NOT_FOUND_AUTHORIZED_TO_ACCESS_TO_IT)) return new AccessGroupError('person-invalid');
  if (errorCodes.includes(GUARDIAN_CONTROLLER_STATUS_ACCESS_GROUP_CALENDAR_NUMBER_IS_NOT_VALID)) return new AccessGroupError('calendar-invalid');
  if (errorCodes.includes(GUARDIAN_CONTROLLER_STATUS_ACCESS_GROUP_ACCESS_LEVEL_NUMBERS_NOT_VALID)) return new AccessGroupError('access-level-invalid');
  if (errorCodes.includes(GUARDIAN_CONTROLLER_STATUS_ACCESS_GROUP_NUMBER_IS_NOT_VALID)) return new AccessGroupError('number-invalid');
  if (errorCodes.includes(GUARDIAN_CONTROLLER_STATUS_ACCESS_GROUP_DETAILS_AT_LEASE_ONE_ACCESS_DATA_SHOULD_BE_DEFINED)) return new AccessGroupError('details-required');
  if (errorCodes.includes(GUARDIAN_CONTROLLER_STATUS_ACCESS_GROUP_TITLE_IS_NOT_VALID)) return new AccessGroupError('title-invalid');
  if (errorCodes.includes(GUARDIAN_CONTROLLER_STATUS_ACCESS_GROUP_NOT_FOUND_IN_DATABASE)) return new AccessGroupError('not-found');
  return new AccessGroupError('unknown');
}

export async function getAccessGroupById(id: string): Promise<AccessGroupFullInfo | null> {
  const { data } = await httpClient.get<AccessGroupFullInfo | null>(GUARDIAN_CONTROLLER_ACCESS_GROUP_ENDPOINTS.getById(id));
  return data ?? null;
}

export async function getAllAccessGroups(): Promise<AccessGroupListItem[]> {
  const { data } = await httpClient.get<AccessGroupListItem[]>(GUARDIAN_CONTROLLER_ACCESS_GROUP_ENDPOINTS.getAll);
  return data;
}

export async function getFirstUnusedAccessGroupNumber(): Promise<number> {
  const { data } = await httpClient.get<number>(GUARDIAN_CONTROLLER_ACCESS_GROUP_ENDPOINTS.getFirstUnusedNumber);
  return data;
}

export async function saveAccessGroup(payload: AccessGroupSavePayload, isEdit: boolean): Promise<void> {
  if (!payload.title.trim() || payload.accessGroupAccessData.length === 0) {
    throw new AccessGroupError('details-required');
  }
  try {
    await httpClient.post(GUARDIAN_CONTROLLER_ACCESS_GROUP_ENDPOINTS.save(isEdit ? 1 : 0), payload);
  } catch (err) {
    throw mapAccessGroupError(err);
  }
}

export async function deleteAccessGroup(id: string): Promise<void> {
  try {
    await httpClient.post(GUARDIAN_CONTROLLER_ACCESS_GROUP_ENDPOINTS.delete(id));
  } catch (err) {
    throw mapAccessGroupError(err);
  }
}

export async function sendAccessGroupToDevice(deviceId: string, id: string): Promise<void> {
  try {
    await httpClient.post(GUARDIAN_CONTROLLER_ACCESS_GROUP_ENDPOINTS.sendToDevice(deviceId, id));
  } catch (err) {
    throw mapAccessGroupError(err);
  }
}
