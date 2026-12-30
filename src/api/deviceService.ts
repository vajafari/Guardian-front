import { AxiosError } from 'axios';
import { httpClient } from './httpClient';
import { DEVICE_ENDPOINTS } from './config';
import { extractErrorCodes } from './errorCodes';
import { DeviceError, type DeviceErrorCode, type DeviceFullInfo, type DevicePayload } from '../types/device';
import { validateDevicePayload } from '../utils/deviceValidation';

const GENERAL_OBJECT_HAS_FOREIGN_KEY_CONSTRAINT = 10;
const DEVICE_LIMIT = 33;
const BUILDING_STATUS_BUILDING_NOT_FOUND = 4500;
const BUILDING_STATUS_BUILDING_FLOOR_DOES_NOT_BELONG_TO_BUILDING = 4515;
const DEVICE_STATUS_DEVICE_NUMBER_IS_NOT_VALID = 13500;
const DEVICE_STATUS_TITLE_IS_NOT_VALID = 13501;
const DEVICE_STATUS_DEVICE_IP_IS_NOT_VALID = 13502;
const DEVICE_STATUS_TCP_PORT_IS_NOT_VALID = 13503;
const DEVICE_STATUS_DEVICE_TYPE_NOT_FOUND_IN_DATABASE = 13506;
const DEVICE_STATUS_DEVICE_NOT_FOUND = 13507;
const DEVICE_STATUS_DEVICE_CONNECTION_MODE_IS_NOT_VALID = 13521;
const DEVICE_STATUS_SERIAL_NUMBER_MUST_BE_UNIQUE = 13541;
const DEVICE_STATUS_DEVICE_NUMBER_ALREADY_EXIST_IN_DATABASE = 13545;
const DEVICE_STATUS_BOARD_AND_READER_CAN_NOT_REPLACE_EACH_OTHER = 13548;
const GUARDIAN_CONTROLLER_STATUS_DEVICE_HAS_PORTS = 36213;
const GUARDIAN_CONTROLLER_STATUS_BOARD_CONTENT_DOES_NOT_FIT_DEVICE_TYPE = 36243;
/** The reader and a camera read for the same parking door, so both must be in one building and floor. This save would separate them. */
const BUILDING_DOOR_STATUS_READER_DEVICE_AND_CAMERA_ARE_NOT_IN_SAME_PLACE = 36272;

/** By priority: the first code of the answer that is listed here names the error. */
const CODE_TO_ERROR: Array<[number, DeviceErrorCode]> = [
  [DEVICE_STATUS_DEVICE_NUMBER_IS_NOT_VALID, 'number-invalid'],
  [DEVICE_STATUS_TITLE_IS_NOT_VALID, 'title-invalid'],
  [DEVICE_STATUS_DEVICE_IP_IS_NOT_VALID, 'ip-invalid'],
  [DEVICE_STATUS_TCP_PORT_IS_NOT_VALID, 'tcp-port-invalid'],
  [DEVICE_STATUS_DEVICE_TYPE_NOT_FOUND_IN_DATABASE, 'device-type-not-found'],
  [DEVICE_STATUS_DEVICE_NOT_FOUND, 'not-found'],
  [DEVICE_STATUS_DEVICE_CONNECTION_MODE_IS_NOT_VALID, 'connection-mode-invalid'],
  [DEVICE_STATUS_SERIAL_NUMBER_MUST_BE_UNIQUE, 'serial-number-must-be-unique'],
  [DEVICE_STATUS_DEVICE_NUMBER_ALREADY_EXIST_IN_DATABASE, 'device-number-already-exists'],
  [DEVICE_LIMIT, 'device-limit-reached'],
  [BUILDING_STATUS_BUILDING_NOT_FOUND, 'building-not-found'],
  [BUILDING_STATUS_BUILDING_FLOOR_DOES_NOT_BELONG_TO_BUILDING, 'floor-not-in-building'],
  [DEVICE_STATUS_BOARD_AND_READER_CAN_NOT_REPLACE_EACH_OTHER, 'board-reader-change'],
  [BUILDING_DOOR_STATUS_READER_DEVICE_AND_CAMERA_ARE_NOT_IN_SAME_PLACE, 'not-in-place-of-camera'],
  [GUARDIAN_CONTROLLER_STATUS_BOARD_CONTENT_DOES_NOT_FIT_DEVICE_TYPE, 'board-model-does-not-fit'],
  [GUARDIAN_CONTROLLER_STATUS_DEVICE_HAS_PORTS, 'has-doors-or-ports'],
  [GENERAL_OBJECT_HAS_FOREIGN_KEY_CONSTRAINT, 'in-use'],
];

/**
 * GridViewData rows come back PascalCase (unlike every other endpoint in this
 * app, which is camelCase) and use "" instead of null for empty nvarchar
 * fields — this maps that shape to the rest of the app's convention.
 */
export interface DeviceGridRow {
  Id: string;
  DeviceNumber: number;
  DeviceTypeId: string;
  BuildingId: string;
  BuildingFloorId: string;
  Title: string;
  IsActive: boolean;
  SerialNumber: string;
  DevicePassword: string;
  ConnectionMode: number;
  DeviceIp: string;
  DeviceSettingInJson: string;
  TcpPort: number;
  ConnectTimeout: number;
  TimeZone: number;
  DeviceDescription: string;
  DeviceTypeTitle: string;
  ProducerNumber: number;
  BuildingTitle: string;
  BuildingFloorTitle: string;
  DoorId: string;
  DoorTitle: string;
}

function emptyToNull(value: string): string | null {
  return value === '' ? null : value;
}

export function mapDeviceGridRow(row: DeviceGridRow): DeviceFullInfo {
  return {
    id: row.Id,
    deviceNumber: row.DeviceNumber,
    deviceTypeId: row.DeviceTypeId,
    buildingId: row.BuildingId,
    buildingFloorId: emptyToNull(row.BuildingFloorId),
    title: row.Title,
    isActive: row.IsActive,
    serialNumber: emptyToNull(row.SerialNumber),
    devicePassword: emptyToNull(row.DevicePassword),
    connectionMode: row.ConnectionMode as DeviceFullInfo['connectionMode'],
    deviceIp: emptyToNull(row.DeviceIp),
    deviceSettingInJson: emptyToNull(row.DeviceSettingInJson),
    tcpPort: row.TcpPort,
    connectTimeout: row.ConnectTimeout,
    timeZone: row.TimeZone,
    deviceDescription: emptyToNull(row.DeviceDescription),
    deviceTypeTitle: row.DeviceTypeTitle,
    producerNumber: row.ProducerNumber as DeviceFullInfo['producerNumber'],
    buildingTitle: row.BuildingTitle,
    buildingFloorTitle: emptyToNull(row.BuildingFloorTitle),
    doorId: emptyToNull(row.DoorId),
    doorTitle: emptyToNull(row.DoorTitle),
  };
}

function mapDeviceError(err: unknown): DeviceError {
  if (!(err instanceof AxiosError)) return new DeviceError('unknown');
  if (!err.response) return new DeviceError('network-error');
  const codes = extractErrorCodes(err.response.data);
  return new DeviceError(CODE_TO_ERROR.find(([code]) => codes.includes(code))?.[1] ?? 'unknown');
}

/** No plain "search all" endpoint exists with normal admin auth — reuses GridViewData with a large page size. */
export async function listAllDevices(): Promise<DeviceFullInfo[]> {
  const { data } = await httpClient.get<{ rows: DeviceGridRow[] }>(DEVICE_ENDPOINTS.gridView, {
    params: { C: '', S: 'DeviceNumber¤1', P: 1, I: 1000 },
  });
  return data.rows.map(mapDeviceGridRow);
}

export async function getFirstUnusedDeviceNumber(): Promise<number> {
  const { data } = await httpClient.get<number>(DEVICE_ENDPOINTS.getFirstUnusedNumber);
  return data;
}

/** The licensed producers as a flag set (`Producer` values). Needs a device-management grant (403 otherwise). */
export async function getActiveProducers(): Promise<number> {
  const { data } = await httpClient.get<number>(DEVICE_ENDPOINTS.getActiveProducer);
  return data;
}

/** One device with its titles; null when there is no such device or the user may not see it. */
export async function getDeviceFullInfo(id: string): Promise<DeviceFullInfo | null> {
  const { data } = await httpClient.post<DeviceFullInfo[]>(DEVICE_ENDPOINTS.getFullInfoByIds, { ids: [id] });
  return data[0] ?? null;
}

/**
 * Saves a board or a reader. If the save makes an inactive device active again and the automatic sync is on, the server sends the
 * people of its doors to it. The answer is then the result of each person (`httpClient` shows them); otherwise it is empty.
 */
export async function saveDevice(payload: DevicePayload, isEdit: boolean): Promise<void> {
  const issue = validateDevicePayload(payload);
  if (issue) throw new DeviceError(issue);

  try {
    await httpClient.post(DEVICE_ENDPOINTS.save(isEdit ? 1 : 0), payload);
  } catch (err) {
    throw mapDeviceError(err);
  }
}

export async function deleteDevice(id: string): Promise<void> {
  try {
    await httpClient.post(DEVICE_ENDPOINTS.delete(id));
  } catch (err) {
    throw mapDeviceError(err);
  }
}
