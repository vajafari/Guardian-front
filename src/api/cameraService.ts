import { AxiosError } from 'axios';
import { httpClient } from './httpClient';
import { CAMERA_ENDPOINTS } from './config';
import { extractErrorCodes } from './errorCodes';
import { CameraError, PLATE_RECOGNITION, type CameraFullInfo, type CameraListItem, type CameraPayload } from '../types/camera';

const GENERAL_OBJECT_HAS_FOREIGN_KEY_CONSTRAINT = 10;
const BUILDING_STATUS_BUILDING_NOT_FOUND = 4500;
const BUILDING_STATUS_BUILDING_FLOOR_DOES_NOT_BELONG_TO_BUILDING = 4515;
const CAMERA_STATUS_NOT_FOUND = 13600;
const CAMERA_STATUS_TITLE_IS_NOT_VALID = 13601;
const CAMERA_STATUS_IP_ADDRESS_IS_NOT_VALID = 13602;
const CAMERA_STATUS_PORT_IS_NOT_VALID = 13603;
const CAMERA_STATUS_CAMERA_TASK_IS_NOT_VALID = 13604;
const CAMERA_STATUS_BUILDING_CAN_NOT_BE_CHANGED = 13605;
const CAMERA_STATUS_CHANNEL_NUMBER_IS_NOT_VALID = 19505;
const CAMERA_STATUS_NETWORK_VIDEO_RECORDER_IS_NOT_VALID = 19519;
/** The camera reads for a parking door, so it stays a plate recognition camera. */
const BUILDING_DOOR_STATUS_READER_CAMERA_IS_NOT_PLATE_RECOGNITION = 36267;

/**
 * GridViewData rows come back PascalCase (unlike every other endpoint in this
 * app, which is camelCase) and use "" instead of null for empty nvarchar
 * fields — same convention as DeviceGridRow.
 */
export interface CameraGridRow {
  Id: string;
  Title: string;
  IpAddress: string;
  Port: number;
  UserName: string;
  Password: string;
  CameraProducer: number;
  CameraTask: number;
  RtspString: string;
  ApiBasicAuthUsername: string;
  ApiBasicAuthPassword: string;
  BuildingId: string;
  BuildingFloorId: string;
  IsActive: boolean;
  BuildingTitle: string;
  BuildingFloorTitle: string;
  DoorId: string;
  DoorTitle: string;
  NetworkVideoRecorderId: string;
  NetworkVideoRecorderTitle: string;
  ChannelNumber: number | '';
}

function emptyToNull(value: string): string | null {
  return value === '' ? null : value;
}

export function mapCameraGridRow(row: CameraGridRow): CameraFullInfo {
  return {
    id: row.Id,
    title: row.Title,
    ipAddress: row.IpAddress,
    port: row.Port,
    userName: row.UserName,
    password: row.Password,
    cameraProducer: row.CameraProducer as CameraFullInfo['cameraProducer'],
    cameraTask: row.CameraTask as CameraFullInfo['cameraTask'],
    rtspString: emptyToNull(row.RtspString),
    apiBasicAuthUsername: emptyToNull(row.ApiBasicAuthUsername),
    apiBasicAuthPassword: emptyToNull(row.ApiBasicAuthPassword),
    buildingId: row.BuildingId,
    buildingFloorId: emptyToNull(row.BuildingFloorId),
    isActive: row.IsActive,
    buildingTitle: row.BuildingTitle,
    buildingFloorTitle: emptyToNull(row.BuildingFloorTitle),
    doorId: emptyToNull(row.DoorId),
    doorTitle: emptyToNull(row.DoorTitle),
    networkVideoRecorderId: emptyToNull(row.NetworkVideoRecorderId),
    networkVideoRecorderTitle: emptyToNull(row.NetworkVideoRecorderTitle),
    channelNumber: row.ChannelNumber === '' ? null : row.ChannelNumber,
  };
}

function mapCameraError(err: unknown): CameraError {
  if (!(err instanceof AxiosError)) {
    return new CameraError('unknown');
  }
  if (!err.response) {
    return new CameraError('network-error');
  }
  const errorCodes = extractErrorCodes(err.response.data);
  if (errorCodes.includes(CAMERA_STATUS_TITLE_IS_NOT_VALID)) {
    return new CameraError('title-invalid');
  }
  if (errorCodes.includes(CAMERA_STATUS_IP_ADDRESS_IS_NOT_VALID)) {
    return new CameraError('ip-invalid');
  }
  if (errorCodes.includes(CAMERA_STATUS_PORT_IS_NOT_VALID)) {
    return new CameraError('port-invalid');
  }
  if (errorCodes.includes(CAMERA_STATUS_CAMERA_TASK_IS_NOT_VALID)) {
    return new CameraError('camera-task-invalid');
  }
  if (errorCodes.includes(CAMERA_STATUS_CHANNEL_NUMBER_IS_NOT_VALID)) {
    return new CameraError('channel-invalid');
  }
  if (errorCodes.includes(CAMERA_STATUS_NETWORK_VIDEO_RECORDER_IS_NOT_VALID)) {
    return new CameraError('recorder-not-found');
  }
  if (errorCodes.includes(BUILDING_DOOR_STATUS_READER_CAMERA_IS_NOT_PLATE_RECOGNITION)) {
    return new CameraError('reads-for-a-door');
  }
  if (errorCodes.includes(GENERAL_OBJECT_HAS_FOREIGN_KEY_CONSTRAINT)) {
    return new CameraError('in-use');
  }
  if (errorCodes.includes(BUILDING_STATUS_BUILDING_NOT_FOUND)) {
    return new CameraError('building-not-found');
  }
  if (errorCodes.includes(BUILDING_STATUS_BUILDING_FLOOR_DOES_NOT_BELONG_TO_BUILDING)) {
    return new CameraError('floor-not-in-building');
  }
  if (errorCodes.includes(CAMERA_STATUS_BUILDING_CAN_NOT_BE_CHANGED)) {
    return new CameraError('building-cannot-change');
  }
  if (errorCodes.includes(CAMERA_STATUS_NOT_FOUND)) {
    return new CameraError('not-found');
  }
  return new CameraError('unknown');
}

/** Every camera the user may see, without its user names, passwords and RTSP address. */
export async function listCameras(): Promise<CameraListItem[]> {
  const { data } = await httpClient.get<CameraListItem[]>(CAMERA_ENDPOINTS.getAll);
  return data;
}

/** The plate recognition cameras the user may see, each with the door it reads for: the choices of a parking door. */
export async function listPlateCameras(): Promise<CameraListItem[]> {
  return (await listCameras()).filter((camera) => camera.cameraTask === PLATE_RECOGNITION);
}

export async function saveCamera(payload: CameraPayload, isEdit: boolean): Promise<void> {
  if (!payload.title.trim() || !payload.ipAddress.trim() || payload.port <= 0 || !payload.buildingId) {
    throw new CameraError('missing-fields');
  }

  try {
    await httpClient.post(CAMERA_ENDPOINTS.save(isEdit ? 1 : 0), payload);
  } catch (err) {
    throw mapCameraError(err);
  }
}

export async function deleteCamera(id: string): Promise<void> {
  try {
    await httpClient.post(CAMERA_ENDPOINTS.delete(id));
  } catch (err) {
    throw mapCameraError(err);
  }
}

/** Sends the list of all cameras to the camera service now, for a service that was off or was installed again. */
export async function registerCameras(): Promise<void> {
  try {
    // The server itself gives up on a camera service that does not answer (its `TimeoutInSecond`), so its answer is always waited for.
    await httpClient.post(CAMERA_ENDPOINTS.register, undefined, { timeout: 0 });
  } catch (err) {
    throw mapCameraError(err);
  }
}
