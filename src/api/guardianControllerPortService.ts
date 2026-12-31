import { AxiosError } from 'axios';
import { httpClient } from './httpClient';
import {
  GUARDIAN_CONTROLLER_IO_PORT_ENDPOINTS,
  GUARDIAN_CONTROLLER_RELAY_ENDPOINTS,
  GUARDIAN_CONTROLLER_WIEGAND_ENDPOINTS,
} from './config';
import { extractErrorCodes } from './errorCodes';
import {
  IoPortError,
  RelayError,
  WiegandError,
  type IoPort,
  type IoPortFullInfo,
  type IoPortSavePayload,
  type Relay,
  type RelayFullInfo,
  type RelaySavePayload,
  type Wiegand,
  type WiegandFullInfo,
  type WiegandSavePayload,
} from '../types/guardianControllerPort';

// A port cannot change which board it belongs to once saved (DeviceId is required but immutable in the UI, matching the backend doc comment).
const GUARDIAN_CONTROLLER_STATUS_PORT_DOOR_IS_REQUIRED = 36237;
const GUARDIAN_CONTROLLER_STATUS_DOOR_PORT_MUST_BELONG_TO_DOOR_DEVICE = 36209;

// --- IoPort ---
const IO_PORT_STATUS_TITLE_IS_NOT_VALID = 32023;
const IO_PORT_STATUS_IO_TYPE_IS_NOT_VALID = 32024;
const GUARDIAN_CONTROLLER_STATUS_IO_PORT_STATUS_CONTACT_TYPE_IS_NOT_VALID = 36039;
const GUARDIAN_CONTROLLER_STATUS_IO_PORT_STATUS_IO_PORT_NUMBER_IS_NOT_VALID = 36037;
const GUARDIAN_CONTROLLER_STATUS_IO_PORT_NUMBER_IS_OUT_OF_BOARD_MODEL = 36241;
const GUARDIAN_CONTROLLER_STATUS_IO_PORT_STATUS_IO_PORT_NUMBER_MUST_BE_UNIQUE = 36010;
const GUARDIAN_CONTROLLER_STATUS_IO_PORT_STATUS_GPIO_TYPE_MUST_BE_UNIQUE_PER_DOOR = 36038;
const GUARDIAN_CONTROLLER_IO_PORT_STATUS_GPIO_TYPE_CAN_NOT_HAVE_DOOR = 36275;
const IO_PORT_STATUS_IO_PORT_NOT_FOUND = 32026;

function mapIoPortError(err: unknown): IoPortError {
  if (!(err instanceof AxiosError)) return new IoPortError('unknown');
  if (!err.response) return new IoPortError('network-error');
  const errorCodes = extractErrorCodes(err.response.data);
  if (errorCodes.includes(GUARDIAN_CONTROLLER_STATUS_DOOR_PORT_MUST_BELONG_TO_DOOR_DEVICE)) return new IoPortError('door-wrong-board');
  if (errorCodes.includes(GUARDIAN_CONTROLLER_STATUS_PORT_DOOR_IS_REQUIRED)) return new IoPortError('door-required');
  if (errorCodes.includes(GUARDIAN_CONTROLLER_STATUS_IO_PORT_STATUS_GPIO_TYPE_MUST_BE_UNIQUE_PER_DOOR)) return new IoPortError('gpio-type-must-be-unique-per-door');
  if (errorCodes.includes(GUARDIAN_CONTROLLER_IO_PORT_STATUS_GPIO_TYPE_CAN_NOT_HAVE_DOOR)) return new IoPortError('gpio-type-can-not-have-door');
  if (errorCodes.includes(GUARDIAN_CONTROLLER_STATUS_IO_PORT_STATUS_IO_PORT_NUMBER_MUST_BE_UNIQUE)) return new IoPortError('number-duplicate');
  if (errorCodes.includes(GUARDIAN_CONTROLLER_STATUS_IO_PORT_NUMBER_IS_OUT_OF_BOARD_MODEL)) return new IoPortError('number-out-of-board-model');
  if (errorCodes.includes(GUARDIAN_CONTROLLER_STATUS_IO_PORT_STATUS_IO_PORT_NUMBER_IS_NOT_VALID)) return new IoPortError('number-invalid');
  if (errorCodes.includes(GUARDIAN_CONTROLLER_STATUS_IO_PORT_STATUS_CONTACT_TYPE_IS_NOT_VALID)) return new IoPortError('contact-type-invalid');
  if (errorCodes.includes(IO_PORT_STATUS_IO_TYPE_IS_NOT_VALID)) return new IoPortError('gpio-type-invalid');
  if (errorCodes.includes(IO_PORT_STATUS_TITLE_IS_NOT_VALID)) return new IoPortError('title-invalid');
  if (errorCodes.includes(IO_PORT_STATUS_IO_PORT_NOT_FOUND)) return new IoPortError('not-found');
  return new IoPortError('unknown');
}

export async function getIoPortById(id: string): Promise<IoPort | null> {
  const { data } = await httpClient.get<IoPort | null>(GUARDIAN_CONTROLLER_IO_PORT_ENDPOINTS.getById(id));
  return data ?? null;
}

export async function getIoPortsByDevice(deviceId: string): Promise<IoPortFullInfo[]> {
  const { data } = await httpClient.get<IoPortFullInfo[]>(GUARDIAN_CONTROLLER_IO_PORT_ENDPOINTS.getAllByDevice(deviceId));
  return data;
}

export async function saveIoPort(payload: IoPortSavePayload, isEdit: boolean): Promise<string | undefined> {
  if (!payload.title.trim()) throw new IoPortError('title-invalid');
  try {
    const { data } = await httpClient.post<{ id: string }>(GUARDIAN_CONTROLLER_IO_PORT_ENDPOINTS.save(isEdit ? 1 : 0), payload);
    return data?.id;
  } catch (err) {
    throw mapIoPortError(err);
  }
}

export async function deleteIoPort(id: string): Promise<void> {
  try {
    await httpClient.post(GUARDIAN_CONTROLLER_IO_PORT_ENDPOINTS.delete(id));
  } catch (err) {
    throw mapIoPortError(err);
  }
}

// --- Relay ---
const GUARDIAN_CONTROLLER_RELAY_STATUS_TITLE_IS_NOT_VALID = 32027;
const GUARDIAN_CONTROLLER_STATUS_RELAY_STATUS_RELAY_NUMBER_IS_NOT_VALID = 36026;
const GUARDIAN_CONTROLLER_RELAY_STATUS_RELAY_TYPE_IS_NOT_VALID = 32028;
const GUARDIAN_CONTROLLER_STATUS_RELAY_STATUS_CONTACT_TYPE_IS_NOT_VALID = 36028;
const GUARDIAN_CONTROLLER_STATUS_RELAY_NUMBER_IS_OUT_OF_BOARD_MODEL = 36240;
const GUARDIAN_CONTROLLER_STATUS_RELAY_STATUS_RELAY_NUMBER_MUST_BE_UNIQUE = 36011;
const GUARDIAN_CONTROLLER_STATUS_RELAY_STATUS_RELAY_TYPE_MUST_BE_UNIQUE_PER_DOOR = 36027;
const GUARDIAN_CONTROLLER_RELAY_STATUS_ACTIVATION_DURATION_IS_NOT_VALID = 36274;
const GUARDIAN_CONTROLLER_RELAY_STATUS_RELAY_NOT_FOUND = 32029;

function mapRelayError(err: unknown): RelayError {
  if (!(err instanceof AxiosError)) return new RelayError('unknown');
  if (!err.response) return new RelayError('network-error');
  const errorCodes = extractErrorCodes(err.response.data);
  if (errorCodes.includes(GUARDIAN_CONTROLLER_STATUS_DOOR_PORT_MUST_BELONG_TO_DOOR_DEVICE)) return new RelayError('door-wrong-board');
  if (errorCodes.includes(GUARDIAN_CONTROLLER_STATUS_PORT_DOOR_IS_REQUIRED)) return new RelayError('door-required');
  if (errorCodes.includes(GUARDIAN_CONTROLLER_STATUS_RELAY_STATUS_RELAY_TYPE_MUST_BE_UNIQUE_PER_DOOR)) return new RelayError('relay-type-must-be-unique-per-door');
  if (errorCodes.includes(GUARDIAN_CONTROLLER_STATUS_RELAY_STATUS_RELAY_NUMBER_MUST_BE_UNIQUE)) return new RelayError('number-duplicate');
  if (errorCodes.includes(GUARDIAN_CONTROLLER_STATUS_RELAY_NUMBER_IS_OUT_OF_BOARD_MODEL)) return new RelayError('number-out-of-board-model');
  if (errorCodes.includes(GUARDIAN_CONTROLLER_STATUS_RELAY_STATUS_RELAY_NUMBER_IS_NOT_VALID)) return new RelayError('number-invalid');
  if (errorCodes.includes(GUARDIAN_CONTROLLER_STATUS_RELAY_STATUS_CONTACT_TYPE_IS_NOT_VALID)) return new RelayError('contact-type-invalid');
  if (errorCodes.includes(GUARDIAN_CONTROLLER_RELAY_STATUS_ACTIVATION_DURATION_IS_NOT_VALID)) return new RelayError('activation-duration-invalid');
  if (errorCodes.includes(GUARDIAN_CONTROLLER_RELAY_STATUS_RELAY_TYPE_IS_NOT_VALID)) return new RelayError('relay-type-invalid');
  if (errorCodes.includes(GUARDIAN_CONTROLLER_RELAY_STATUS_TITLE_IS_NOT_VALID)) return new RelayError('title-invalid');
  if (errorCodes.includes(GUARDIAN_CONTROLLER_RELAY_STATUS_RELAY_NOT_FOUND)) return new RelayError('not-found');
  return new RelayError('unknown');
}

export async function getRelayById(id: string): Promise<Relay | null> {
  const { data } = await httpClient.get<Relay | null>(GUARDIAN_CONTROLLER_RELAY_ENDPOINTS.getById(id));
  return data ?? null;
}

export async function getRelaysByDevice(deviceId: string): Promise<RelayFullInfo[]> {
  const { data } = await httpClient.get<RelayFullInfo[]>(GUARDIAN_CONTROLLER_RELAY_ENDPOINTS.getAllByDevice(deviceId));
  return data;
}

export async function saveRelay(payload: RelaySavePayload, isEdit: boolean): Promise<string | undefined> {
  if (!payload.title.trim() || !payload.doorId) throw new RelayError('door-required');
  try {
    const { data } = await httpClient.post<{ id: string }>(GUARDIAN_CONTROLLER_RELAY_ENDPOINTS.save(isEdit ? 1 : 0), payload);
    return data?.id;
  } catch (err) {
    throw mapRelayError(err);
  }
}

export async function deleteRelay(id: string): Promise<void> {
  try {
    await httpClient.post(GUARDIAN_CONTROLLER_RELAY_ENDPOINTS.delete(id));
  } catch (err) {
    throw mapRelayError(err);
  }
}

// --- Wiegand ---
const GUARDIAN_CONTROLLER_STATUS_WIEGAND_STATUS_TITLE_IS_NOT_VALID = 36077;
const GUARDIAN_CONTROLLER_STATUS_WIEGAND_STATUS_WIEGAND_NUMBER_IS_NOT_VALID = 36006;
const GUARDIAN_CONTROLLER_STATUS_WIEGAND_STATUS_DATA_TYPE_IS_NOT_VALID = 36042;
const GUARDIAN_CONTROLLER_STATUS_WIEGAND_NUMBER_IS_OUT_OF_BOARD_MODEL = 36242;
const GUARDIAN_CONTROLLER_STATUS_WIEGAND_STATUS_WIEGAND_NUMBER_MUST_BE_UNIQUE = 36012;
const GUARDIAN_CONTROLLER_STATUS_WIEGAND_STATUS_DOOR_CAN_HAVE_ONLY_ONE_WIEGAND = 36078;
const GUARDIAN_CONTROLLER_STATUS_WIEGAND_STATUS_WIEGAND_NOT_FOUND = 36005;

function mapWiegandError(err: unknown): WiegandError {
  if (!(err instanceof AxiosError)) return new WiegandError('unknown');
  if (!err.response) return new WiegandError('network-error');
  const errorCodes = extractErrorCodes(err.response.data);
  if (errorCodes.includes(GUARDIAN_CONTROLLER_STATUS_DOOR_PORT_MUST_BELONG_TO_DOOR_DEVICE)) return new WiegandError('door-wrong-board');
  if (errorCodes.includes(GUARDIAN_CONTROLLER_STATUS_PORT_DOOR_IS_REQUIRED)) return new WiegandError('door-required');
  if (errorCodes.includes(GUARDIAN_CONTROLLER_STATUS_WIEGAND_STATUS_DOOR_CAN_HAVE_ONLY_ONE_WIEGAND)) return new WiegandError('door-can-have-only-one-wiegand');
  if (errorCodes.includes(GUARDIAN_CONTROLLER_STATUS_WIEGAND_STATUS_WIEGAND_NUMBER_MUST_BE_UNIQUE)) return new WiegandError('number-duplicate');
  if (errorCodes.includes(GUARDIAN_CONTROLLER_STATUS_WIEGAND_NUMBER_IS_OUT_OF_BOARD_MODEL)) return new WiegandError('number-out-of-board-model');
  if (errorCodes.includes(GUARDIAN_CONTROLLER_STATUS_WIEGAND_STATUS_WIEGAND_NUMBER_IS_NOT_VALID)) return new WiegandError('number-invalid');
  if (errorCodes.includes(GUARDIAN_CONTROLLER_STATUS_WIEGAND_STATUS_DATA_TYPE_IS_NOT_VALID)) return new WiegandError('data-type-invalid');
  if (errorCodes.includes(GUARDIAN_CONTROLLER_STATUS_WIEGAND_STATUS_TITLE_IS_NOT_VALID)) return new WiegandError('title-invalid');
  if (errorCodes.includes(GUARDIAN_CONTROLLER_STATUS_WIEGAND_STATUS_WIEGAND_NOT_FOUND)) return new WiegandError('not-found');
  return new WiegandError('unknown');
}

export async function getWiegandById(id: string): Promise<Wiegand | null> {
  const { data } = await httpClient.get<Wiegand | null>(GUARDIAN_CONTROLLER_WIEGAND_ENDPOINTS.getById(id));
  return data ?? null;
}

export async function getWiegandsByDevice(deviceId: string): Promise<WiegandFullInfo[]> {
  const { data } = await httpClient.get<WiegandFullInfo[]>(GUARDIAN_CONTROLLER_WIEGAND_ENDPOINTS.getAllByDevice(deviceId));
  return data;
}

export async function saveWiegand(payload: WiegandSavePayload, isEdit: boolean): Promise<string | undefined> {
  if (!payload.title.trim() || !payload.doorId) throw new WiegandError('door-required');
  try {
    const { data } = await httpClient.post<{ id: string }>(GUARDIAN_CONTROLLER_WIEGAND_ENDPOINTS.save(isEdit ? 1 : 0), payload);
    return data?.id;
  } catch (err) {
    throw mapWiegandError(err);
  }
}

export async function deleteWiegand(id: string): Promise<void> {
  try {
    await httpClient.post(GUARDIAN_CONTROLLER_WIEGAND_ENDPOINTS.delete(id));
  } catch (err) {
    throw mapWiegandError(err);
  }
}
