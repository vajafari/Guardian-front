import { AxiosError } from 'axios';
import { httpClient } from './httpClient';
import { GUARDIAN_CONTROLLER_TEMP_ACCESS_PERSON_ENDPOINTS } from './config';
import { extractErrorCodes } from './errorCodes';
import {
  TempAccessPersonError,
  type TempAccessPersonFullInfo,
  type TempAccessPersonSavePayload,
} from '../types/guardianControllerTempAccess';

const GUARDIAN_CONTROLLER_STATUS_TEMP_ACCESS_NOT_FOUND = 36226;
const GUARDIAN_CONTROLLER_STATUS_TEMP_ACCESS_ACCESS_LEVEL_IS_NOT_VALID = 36227;
const GUARDIAN_CONTROLLER_STATUS_TEMP_ACCESS_CALENDAR_IS_NOT_VALID = 36228;
const GUARDIAN_CONTROLLER_STATUS_TEMP_ACCESS_DATE_RANGE_IS_NOT_VALID = 36229;
const GUARDIAN_CONTROLLER_STATUS_TEMP_ACCESS_ATTENDANCE_COUNT_IS_NOT_VALID = 36230;
const GUARDIAN_CONTROLLER_STATUS_TEMP_ACCESS_HAS_NO_DOOR_ON_ANY_DEVICE = 36234;
const GUARDIAN_CONTROLLER_STATUS_TEMP_ACCESS_NEEDS_END_DATE_OR_ATTENDANCE_COUNT = 36257;
const GUARDIAN_CONTROLLER_STATUS_COUNTING_IO_TYPE_IS_NOT_VALID = 36259;
const GUARDIAN_CONTROLLER_STATUS_TEMP_ACCESS_ATTENDANCE_COUNT_NEEDS_COUNTING_DOOR = 36260;
const GUARDIAN_CONTROLLER_STATUS_COUNTING_DOOR_IS_NOT_IN_ACCESS_LEVEL = 36261;
const PERSON_STATUS_PERSON_NOT_FOUND_AUTHORIZED_TO_ACCESS_TO_IT = 6001;

function mapTempAccessPersonError(err: unknown): TempAccessPersonError {
  if (!(err instanceof AxiosError)) return new TempAccessPersonError('unknown');
  if (!err.response) return new TempAccessPersonError('network-error');
  const errorCodes = extractErrorCodes(err.response.data);
  if (errorCodes.includes(GUARDIAN_CONTROLLER_STATUS_TEMP_ACCESS_NEEDS_END_DATE_OR_ATTENDANCE_COUNT)) return new TempAccessPersonError('needs-end-or-attendance-count');
  if (errorCodes.includes(GUARDIAN_CONTROLLER_STATUS_TEMP_ACCESS_DATE_RANGE_IS_NOT_VALID)) return new TempAccessPersonError('date-range-invalid');
  if (errorCodes.includes(GUARDIAN_CONTROLLER_STATUS_TEMP_ACCESS_ATTENDANCE_COUNT_IS_NOT_VALID)) return new TempAccessPersonError('attendance-count-invalid');
  if (errorCodes.includes(GUARDIAN_CONTROLLER_STATUS_COUNTING_IO_TYPE_IS_NOT_VALID)) return new TempAccessPersonError('counting-io-type-invalid');
  if (errorCodes.includes(GUARDIAN_CONTROLLER_STATUS_TEMP_ACCESS_ATTENDANCE_COUNT_NEEDS_COUNTING_DOOR)) return new TempAccessPersonError('counting-door-required');
  if (errorCodes.includes(GUARDIAN_CONTROLLER_STATUS_COUNTING_DOOR_IS_NOT_IN_ACCESS_LEVEL)) return new TempAccessPersonError('counting-door-not-in-level');
  if (errorCodes.includes(GUARDIAN_CONTROLLER_STATUS_TEMP_ACCESS_CALENDAR_IS_NOT_VALID)) return new TempAccessPersonError('calendar-invalid');
  if (errorCodes.includes(GUARDIAN_CONTROLLER_STATUS_TEMP_ACCESS_ACCESS_LEVEL_IS_NOT_VALID)) return new TempAccessPersonError('access-level-invalid');
  if (errorCodes.includes(PERSON_STATUS_PERSON_NOT_FOUND_AUTHORIZED_TO_ACCESS_TO_IT)) return new TempAccessPersonError('person-invalid');
  if (errorCodes.includes(GUARDIAN_CONTROLLER_STATUS_TEMP_ACCESS_HAS_NO_DOOR_ON_ANY_DEVICE)) return new TempAccessPersonError('no-door-on-any-device');
  if (errorCodes.includes(GUARDIAN_CONTROLLER_STATUS_TEMP_ACCESS_NOT_FOUND)) return new TempAccessPersonError('not-found');
  return new TempAccessPersonError('unknown');
}

export async function getTempAccessPersonById(id: string): Promise<TempAccessPersonFullInfo | null> {
  const { data } = await httpClient.get<TempAccessPersonFullInfo | null>(GUARDIAN_CONTROLLER_TEMP_ACCESS_PERSON_ENDPOINTS.getById(id));
  return data ?? null;
}

export async function saveTempAccessPerson(payload: TempAccessPersonSavePayload, isEdit: boolean): Promise<void> {
  if (!payload.personId || !payload.accessLevelId) {
    throw new TempAccessPersonError('person-invalid');
  }
  if (!payload.endDateTime && !payload.attendanceCount) {
    throw new TempAccessPersonError('needs-end-or-attendance-count');
  }
  try {
    await httpClient.post(GUARDIAN_CONTROLLER_TEMP_ACCESS_PERSON_ENDPOINTS.save(isEdit ? 1 : 0), payload);
  } catch (err) {
    throw mapTempAccessPersonError(err);
  }
}

export async function deleteTempAccessPerson(id: string): Promise<void> {
  try {
    await httpClient.post(GUARDIAN_CONTROLLER_TEMP_ACCESS_PERSON_ENDPOINTS.delete(id));
  } catch (err) {
    throw mapTempAccessPersonError(err);
  }
}

export async function syncTempAccessPersons(tempAccessIds: string[]): Promise<void> {
  try {
    await httpClient.post(GUARDIAN_CONTROLLER_TEMP_ACCESS_PERSON_ENDPOINTS.sync, tempAccessIds);
  } catch (err) {
    throw mapTempAccessPersonError(err);
  }
}

export async function deleteTempAccessPersonsFromDevices(tempAccessIds: string[]): Promise<void> {
  try {
    await httpClient.post(GUARDIAN_CONTROLLER_TEMP_ACCESS_PERSON_ENDPOINTS.deleteFromDevices, tempAccessIds);
  } catch (err) {
    throw mapTempAccessPersonError(err);
  }
}
