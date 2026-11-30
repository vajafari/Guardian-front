import { AxiosError } from 'axios';
import { httpClient } from './httpClient';
import { GUARDIAN_CONTROLLER_EASY_ACCESS_CAR_ENDPOINTS, GUARDIAN_CONTROLLER_EASY_ACCESS_PERSON_ENDPOINTS } from './config';
import { extractErrorCodes } from './errorCodes';
import {
  EasyAccessCarError,
  EasyAccessPersonError,
  type EasyAccessCarFullInfo,
  type EasyAccessCarSavePayload,
  type EasyAccessPersonFullInfo,
  type EasyAccessPersonSavePayload,
} from '../types/guardianControllerEasyAccess';

const GUARDIAN_CONTROLLER_STATUS_EASY_ACCESS_NOT_FOUND = 36226;
const GUARDIAN_CONTROLLER_STATUS_EASY_ACCESS_ACCESS_LEVEL_IS_NOT_VALID = 36227;
const GUARDIAN_CONTROLLER_STATUS_EASY_ACCESS_CALENDAR_IS_NOT_VALID = 36228;
const GUARDIAN_CONTROLLER_STATUS_EASY_ACCESS_DATE_RANGE_IS_NOT_VALID = 36229;
const GUARDIAN_CONTROLLER_STATUS_EASY_ACCESS_ATTENDANCE_COUNT_IS_NOT_VALID = 36230;
const GUARDIAN_CONTROLLER_STATUS_EASY_ACCESS_CAR_ROW_NOT_FOUND = 36233;
const GUARDIAN_CONTROLLER_STATUS_EASY_ACCESS_HAS_NO_DOOR_ON_ANY_DEVICE = 36234;
const GUARDIAN_CONTROLLER_STATUS_EASY_ACCESS_NEEDS_END_DATE_OR_ATTENDANCE_COUNT = 36257;
const PERSON_STATUS_PERSON_NOT_FOUND_AUTHORIZED_TO_ACCESS_TO_IT = 6001;
const CAR_STATUS_CAR_NOT_FOUND_IN_DATABASE = 19000;

function mapEasyAccessPersonError(err: unknown): EasyAccessPersonError {
  if (!(err instanceof AxiosError)) return new EasyAccessPersonError('unknown');
  if (!err.response) return new EasyAccessPersonError('network-error');
  const errorCodes = extractErrorCodes(err.response.data);
  if (errorCodes.includes(GUARDIAN_CONTROLLER_STATUS_EASY_ACCESS_NEEDS_END_DATE_OR_ATTENDANCE_COUNT)) return new EasyAccessPersonError('needs-end-or-attendance-count');
  if (errorCodes.includes(GUARDIAN_CONTROLLER_STATUS_EASY_ACCESS_DATE_RANGE_IS_NOT_VALID)) return new EasyAccessPersonError('date-range-invalid');
  if (errorCodes.includes(GUARDIAN_CONTROLLER_STATUS_EASY_ACCESS_ATTENDANCE_COUNT_IS_NOT_VALID)) return new EasyAccessPersonError('attendance-count-invalid');
  if (errorCodes.includes(GUARDIAN_CONTROLLER_STATUS_EASY_ACCESS_CALENDAR_IS_NOT_VALID)) return new EasyAccessPersonError('calendar-invalid');
  if (errorCodes.includes(GUARDIAN_CONTROLLER_STATUS_EASY_ACCESS_ACCESS_LEVEL_IS_NOT_VALID)) return new EasyAccessPersonError('access-level-invalid');
  if (errorCodes.includes(PERSON_STATUS_PERSON_NOT_FOUND_AUTHORIZED_TO_ACCESS_TO_IT)) return new EasyAccessPersonError('person-invalid');
  if (errorCodes.includes(GUARDIAN_CONTROLLER_STATUS_EASY_ACCESS_HAS_NO_DOOR_ON_ANY_DEVICE)) return new EasyAccessPersonError('no-door-on-any-device');
  if (errorCodes.includes(GUARDIAN_CONTROLLER_STATUS_EASY_ACCESS_NOT_FOUND)) return new EasyAccessPersonError('not-found');
  return new EasyAccessPersonError('unknown');
}

function mapEasyAccessCarError(err: unknown): EasyAccessCarError {
  if (!(err instanceof AxiosError)) return new EasyAccessCarError('unknown');
  if (!err.response) return new EasyAccessCarError('network-error');
  const errorCodes = extractErrorCodes(err.response.data);
  if (errorCodes.includes(GUARDIAN_CONTROLLER_STATUS_EASY_ACCESS_NEEDS_END_DATE_OR_ATTENDANCE_COUNT)) return new EasyAccessCarError('needs-end-or-attendance-count');
  if (errorCodes.includes(GUARDIAN_CONTROLLER_STATUS_EASY_ACCESS_DATE_RANGE_IS_NOT_VALID)) return new EasyAccessCarError('date-range-invalid');
  if (errorCodes.includes(GUARDIAN_CONTROLLER_STATUS_EASY_ACCESS_ATTENDANCE_COUNT_IS_NOT_VALID)) return new EasyAccessCarError('attendance-count-invalid');
  if (errorCodes.includes(GUARDIAN_CONTROLLER_STATUS_EASY_ACCESS_CALENDAR_IS_NOT_VALID)) return new EasyAccessCarError('calendar-invalid');
  if (errorCodes.includes(GUARDIAN_CONTROLLER_STATUS_EASY_ACCESS_ACCESS_LEVEL_IS_NOT_VALID)) return new EasyAccessCarError('access-level-invalid');
  if (errorCodes.includes(CAR_STATUS_CAR_NOT_FOUND_IN_DATABASE)) return new EasyAccessCarError('car-invalid');
  if (errorCodes.includes(GUARDIAN_CONTROLLER_STATUS_EASY_ACCESS_CAR_ROW_NOT_FOUND)) return new EasyAccessCarError('not-found');
  return new EasyAccessCarError('unknown');
}

export async function getEasyAccessPersonById(id: string): Promise<EasyAccessPersonFullInfo | null> {
  const { data } = await httpClient.get<EasyAccessPersonFullInfo | null>(GUARDIAN_CONTROLLER_EASY_ACCESS_PERSON_ENDPOINTS.getById(id));
  return data ?? null;
}

export async function saveEasyAccessPerson(payload: EasyAccessPersonSavePayload, isEdit: boolean): Promise<void> {
  if (!payload.personId || !payload.accessLevelId) {
    throw new EasyAccessPersonError('person-invalid');
  }
  if (!payload.endDateTime && !payload.attendanceCount) {
    throw new EasyAccessPersonError('needs-end-or-attendance-count');
  }
  try {
    await httpClient.post(GUARDIAN_CONTROLLER_EASY_ACCESS_PERSON_ENDPOINTS.save(isEdit ? 1 : 0), payload);
  } catch (err) {
    throw mapEasyAccessPersonError(err);
  }
}

export async function deleteEasyAccessPerson(id: string): Promise<void> {
  try {
    await httpClient.post(GUARDIAN_CONTROLLER_EASY_ACCESS_PERSON_ENDPOINTS.delete(id));
  } catch (err) {
    throw mapEasyAccessPersonError(err);
  }
}

export async function syncEasyAccessPersons(easyAccessIds: string[]): Promise<void> {
  try {
    await httpClient.post(GUARDIAN_CONTROLLER_EASY_ACCESS_PERSON_ENDPOINTS.sync, easyAccessIds);
  } catch (err) {
    throw mapEasyAccessPersonError(err);
  }
}

export async function deleteEasyAccessPersonsFromDevices(easyAccessIds: string[]): Promise<void> {
  try {
    await httpClient.post(GUARDIAN_CONTROLLER_EASY_ACCESS_PERSON_ENDPOINTS.deleteFromDevices, easyAccessIds);
  } catch (err) {
    throw mapEasyAccessPersonError(err);
  }
}

export async function getEasyAccessCarById(id: string): Promise<EasyAccessCarFullInfo | null> {
  const { data } = await httpClient.get<EasyAccessCarFullInfo | null>(GUARDIAN_CONTROLLER_EASY_ACCESS_CAR_ENDPOINTS.getById(id));
  return data ?? null;
}

export async function saveEasyAccessCar(payload: EasyAccessCarSavePayload, isEdit: boolean): Promise<void> {
  if (!payload.carId || !payload.accessLevelId) {
    throw new EasyAccessCarError('car-invalid');
  }
  if (!payload.endDateTime && !payload.attendanceCount) {
    throw new EasyAccessCarError('needs-end-or-attendance-count');
  }
  try {
    await httpClient.post(GUARDIAN_CONTROLLER_EASY_ACCESS_CAR_ENDPOINTS.save(isEdit ? 1 : 0), payload);
  } catch (err) {
    throw mapEasyAccessCarError(err);
  }
}

export async function deleteEasyAccessCar(id: string): Promise<void> {
  try {
    await httpClient.post(GUARDIAN_CONTROLLER_EASY_ACCESS_CAR_ENDPOINTS.delete(id));
  } catch (err) {
    throw mapEasyAccessCarError(err);
  }
}
