import { AxiosError } from 'axios';
import { httpClient } from './httpClient';
import { TEMP_PERMISSION_ENDPOINTS } from './config';
import { extractErrorCodes } from './errorCodes';
import { TempPermissionError, type TempPermissionPayload } from '../types/tempPermission';
import type { DtoPersonAndDeviceOperationResult } from '../types/personAndDeviceOperationResult';

const AC_ACCESS_PERMISSION_END_DATE_IS_NOT_VALID = 31500;
const AC_ACCESS_PERMISSION_PERSON_HAVE_ACCESS_TO_THIS_LOCATION_ALREADY = 31501;
const AC_ACCESS_PERMISSION_PERSON_PERMISSION_HAS_OVERLAP_WITH_OTHER_PERMISSIONS = 31502;
const AC_ACCESS_PERMISSION_PERSON_PERMISSION_NOT_FOUND = 31503;
const AC_ACCESS_PERMISSION_IS_EXPIRED = 31504;
const AC_ACCESS_PERMISSION_START_DATE_IS_NOT_VALID = 31505;
const AC_ACCESS_PERMISSION_PERSON_HAS_NOT_ENDED_PERMISSION_ON_THIS_LOCATION = 31506;

function mapTempPermissionError(err: unknown): TempPermissionError {
  if (!(err instanceof AxiosError)) {
    return new TempPermissionError('unknown');
  }
  if (!err.response) {
    return new TempPermissionError('network-error');
  }
  const errorCodes = extractErrorCodes(err.response.data);
  if (errorCodes.includes(AC_ACCESS_PERMISSION_END_DATE_IS_NOT_VALID)) {
    return new TempPermissionError('end-date-invalid');
  }
  if (errorCodes.includes(AC_ACCESS_PERMISSION_PERSON_HAVE_ACCESS_TO_THIS_LOCATION_ALREADY)) {
    return new TempPermissionError('already-has-access');
  }
  if (errorCodes.includes(AC_ACCESS_PERMISSION_PERSON_PERMISSION_HAS_OVERLAP_WITH_OTHER_PERMISSIONS)) {
    return new TempPermissionError('overlaps-other-permission');
  }
  if (errorCodes.includes(AC_ACCESS_PERMISSION_PERSON_PERMISSION_NOT_FOUND)) {
    return new TempPermissionError('not-found');
  }
  if (errorCodes.includes(AC_ACCESS_PERMISSION_IS_EXPIRED)) {
    return new TempPermissionError('expired');
  }
  if (errorCodes.includes(AC_ACCESS_PERMISSION_START_DATE_IS_NOT_VALID)) {
    return new TempPermissionError('start-date-invalid');
  }
  if (errorCodes.includes(AC_ACCESS_PERMISSION_PERSON_HAS_NOT_ENDED_PERMISSION_ON_THIS_LOCATION)) {
    return new TempPermissionError('person-has-unended-permission');
  }
  return new TempPermissionError('unknown');
}

function validatePayload(payload: TempPermissionPayload) {
  if (!payload.locationId || !payload.personId || !payload.startDateTime || !payload.endDateTime) {
    throw new TempPermissionError('missing-fields');
  }
}

export async function saveTempPermission(payload: TempPermissionPayload): Promise<void> {
  validatePayload(payload);
  try {
    await httpClient.post(TEMP_PERMISSION_ENDPOINTS.save, payload);
  } catch (err) {
    throw mapTempPermissionError(err);
  }
}

export async function sendTempPermission(id: string): Promise<DtoPersonAndDeviceOperationResult[]> {
  try {
    const { data } = await httpClient.post<DtoPersonAndDeviceOperationResult[]>(TEMP_PERMISSION_ENDPOINTS.send(id));
    return data;
  } catch (err) {
    throw mapTempPermissionError(err);
  }
}

export async function deleteTempPermission(id: string): Promise<void> {
  try {
    await httpClient.post(TEMP_PERMISSION_ENDPOINTS.delete(id));
  } catch (err) {
    throw mapTempPermissionError(err);
  }
}
