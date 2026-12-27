import { AxiosError } from 'axios';
import { httpClient } from './httpClient';
import { GUARDIAN_CONTROLLER_DEVICE_DOOR_ENDPOINTS } from './config';
import { extractErrorCodes } from './errorCodes';
import {
  GuardianControllerDeviceDoorError,
  type GuardianControllerDeviceDoor,
  type GuardianControllerDeviceDoorSavePayload,
} from '../types/guardianControllerDeviceDoor';

// Shared with the generic door form (same underlying DeviceDoorBase validation path).
const DEVICE_STATUS_DOOR_MUST_HAVE_TITLE = 13509;
const DEVICE_STATUS_DOOR_NUMBER_IS_NOT_VALID = 13510;
const DEVICE_STATUS_DEVICE_DOOR_NOT_FOUND = 13519;
const DEVICE_STATUS_DOOR_NUMBER_MUST_BE_UNIQUE = 13539;
const DEVICE_STATUS_DEVICE_DOOR_READER_IS_NOT_VALID = 13542;

const CALENDAR_STATUS_CALENDAR_NOT_FOUND_IN_DATABASE = 32008;
const GUARDIAN_CONTROLLER_STATUS_DEVICE_IS_NOT_GUARDIAN_CONTROLLER = 36205;
const GUARDIAN_CONTROLLER_STATUS_DOOR_TYPE_IS_NOT_VALID = 36218;
const GUARDIAN_CONTROLLER_STATUS_DOOR_NUMBER_IS_OUT_OF_BOARD_MODEL = 36239;
const GUARDIAN_CONTROLLER_STATUS_DOOR_CONFLICTING_FEATURES_ARE_ENABLED = 36043;
const GUARDIAN_CONTROLLER_STATUS_DOOR_CALENDAR_OPEN_AND_CLOSE_CODES_MUST_BE_DIFFERENT = 36044;
const GUARDIAN_CONTROLLER_STATUS_DOOR_CALENDAR_CLOSE_ACCESS_GROUP_IS_REQUIRED = 36046;
const GUARDIAN_CONTROLLER_STATUS_DOOR_CALENDAR_MODE_IS_NOT_VALID = 36071;
const GUARDIAN_CONTROLLER_STATUS_DOOR_CALENDAR_OPEN_ACCESS_GROUP_IS_NOT_ALLOWED = 36244;
const GUARDIAN_CONTROLLER_STATUS_DOOR_CALENDAR_CAN_NOT_BE_SPACE_CALENDAR = 36256;
const GUARDIAN_CONTROLLER_STATUS_ACCESS_GROUP_NOT_FOUND_IN_DATABASE = 32022;
const GUARDIAN_CONTROLLER_STATUS_MASTER_ACCESS_PRIMER_RESET_PERIOD_IS_NOT_VALID = 36049;
const GUARDIAN_CONTROLLER_STATUS_MASTER_ACCESS_PRIMER_RESET_TIME_IS_NOT_VALID = 36050;

function mapGuardianControllerDeviceDoorError(err: unknown): GuardianControllerDeviceDoorError {
  if (!(err instanceof AxiosError)) return new GuardianControllerDeviceDoorError('unknown');
  if (!err.response) return new GuardianControllerDeviceDoorError('network-error');
  const errorCodes = extractErrorCodes(err.response.data);
  if (errorCodes.includes(GUARDIAN_CONTROLLER_STATUS_DOOR_CONFLICTING_FEATURES_ARE_ENABLED)) return new GuardianControllerDeviceDoorError('conflicting-features');
  if (errorCodes.includes(GUARDIAN_CONTROLLER_STATUS_DOOR_CALENDAR_OPEN_AND_CLOSE_CODES_MUST_BE_DIFFERENT)) return new GuardianControllerDeviceDoorError('open-close-same-calendar');
  if (errorCodes.includes(GUARDIAN_CONTROLLER_STATUS_DOOR_CALENDAR_CLOSE_ACCESS_GROUP_IS_REQUIRED)) return new GuardianControllerDeviceDoorError('close-needs-access-group');
  if (errorCodes.includes(GUARDIAN_CONTROLLER_STATUS_DOOR_CALENDAR_OPEN_ACCESS_GROUP_IS_NOT_ALLOWED)) return new GuardianControllerDeviceDoorError('open-can-not-have-access-group');
  if (errorCodes.includes(GUARDIAN_CONTROLLER_STATUS_DOOR_CALENDAR_CAN_NOT_BE_SPACE_CALENDAR)) return new GuardianControllerDeviceDoorError('space-calendar-not-allowed');
  if (errorCodes.includes(GUARDIAN_CONTROLLER_STATUS_DOOR_CALENDAR_MODE_IS_NOT_VALID)) return new GuardianControllerDeviceDoorError('calendar-mode-invalid');
  if (errorCodes.includes(GUARDIAN_CONTROLLER_STATUS_MASTER_ACCESS_PRIMER_RESET_PERIOD_IS_NOT_VALID)) return new GuardianControllerDeviceDoorError('master-access-primer-reset-period-invalid');
  if (errorCodes.includes(GUARDIAN_CONTROLLER_STATUS_MASTER_ACCESS_PRIMER_RESET_TIME_IS_NOT_VALID)) return new GuardianControllerDeviceDoorError('master-access-primer-reset-time-invalid');
  if (errorCodes.includes(GUARDIAN_CONTROLLER_STATUS_ACCESS_GROUP_NOT_FOUND_IN_DATABASE)) return new GuardianControllerDeviceDoorError('access-group-not-found');
  if (errorCodes.includes(CALENDAR_STATUS_CALENDAR_NOT_FOUND_IN_DATABASE)) return new GuardianControllerDeviceDoorError('calendar-not-found');
  if (errorCodes.includes(GUARDIAN_CONTROLLER_STATUS_DOOR_NUMBER_IS_OUT_OF_BOARD_MODEL)) return new GuardianControllerDeviceDoorError('door-number-out-of-board-model');
  if (errorCodes.includes(GUARDIAN_CONTROLLER_STATUS_DOOR_TYPE_IS_NOT_VALID)) return new GuardianControllerDeviceDoorError('door-type-invalid');
  if (errorCodes.includes(GUARDIAN_CONTROLLER_STATUS_DEVICE_IS_NOT_GUARDIAN_CONTROLLER)) return new GuardianControllerDeviceDoorError('device-not-guardian-controller');
  if (errorCodes.includes(DEVICE_STATUS_DEVICE_DOOR_READER_IS_NOT_VALID)) return new GuardianControllerDeviceDoorError('reader-invalid');
  if (errorCodes.includes(DEVICE_STATUS_DOOR_NUMBER_MUST_BE_UNIQUE)) return new GuardianControllerDeviceDoorError('door-number-duplicate');
  if (errorCodes.includes(DEVICE_STATUS_DOOR_NUMBER_IS_NOT_VALID)) return new GuardianControllerDeviceDoorError('door-number-invalid');
  if (errorCodes.includes(DEVICE_STATUS_DOOR_MUST_HAVE_TITLE)) return new GuardianControllerDeviceDoorError('title-invalid');
  if (errorCodes.includes(DEVICE_STATUS_DEVICE_DOOR_NOT_FOUND)) return new GuardianControllerDeviceDoorError('not-found');
  return new GuardianControllerDeviceDoorError('unknown');
}

export async function getGuardianControllerDeviceDoorById(id: string): Promise<GuardianControllerDeviceDoor | null> {
  const { data } = await httpClient.get<GuardianControllerDeviceDoor | null>(GUARDIAN_CONTROLLER_DEVICE_DOOR_ENDPOINTS.getById(id));
  return data ?? null;
}

/** The answer is the device results of the people who pass the door (`httpClient` shows them), not the door itself. */
export async function saveGuardianControllerDeviceDoor(payload: GuardianControllerDeviceDoorSavePayload, isEdit: boolean): Promise<void> {
  if (!payload.title.trim() || !payload.readerDeviceId) {
    throw new GuardianControllerDeviceDoorError('reader-invalid');
  }
  try {
    await httpClient.post(GUARDIAN_CONTROLLER_DEVICE_DOOR_ENDPOINTS.save(isEdit ? 1 : 0), payload);
  } catch (err) {
    throw mapGuardianControllerDeviceDoorError(err);
  }
}

export async function deleteGuardianControllerDeviceDoor(id: string): Promise<void> {
  try {
    await httpClient.post(GUARDIAN_CONTROLLER_DEVICE_DOOR_ENDPOINTS.delete(id));
  } catch (err) {
    throw mapGuardianControllerDeviceDoorError(err);
  }
}
