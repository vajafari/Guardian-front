import { AxiosError } from 'axios';
import { httpClient } from './httpClient';
import { CAMERA_ENDPOINTS } from './config';
import { extractErrorCodes } from './errorCodes';
import { readMonitoringPageSettings, saveMonitoringPageSettings } from './monitoringProfileService';
import {
  CameraLiveError,
  type CameraLiveView,
  type CameraWallColumns,
  type CameraWallSettings,
  type MonitoringCamera,
} from '../types/cameraMonitoring';

const CAMERA_STATUS_NOT_FOUND = 13600;
const CAMERA_STATUS_NO_CONNECTION_COULD_BE_MADE = 19515;
const CAMERA_MEDIAMTX_SERVICE_ERROR = 19516;

/** UserProfileMonitoringSettingCodeEnum.MonitoringCamera: this page's entry in the user's monitoring settings. */
const MONITORING_CAMERA = '7';

const WALL_COLUMNS: readonly CameraWallColumns[] = ['auto', 1, 2, 3, 4];

export const DEFAULT_CAMERA_WALL_SETTINGS: CameraWallSettings = { selectedCameraIds: [], hiddenDevicesList: false, columns: 'auto' };

function mapCameraLiveError(err: unknown): CameraLiveError {
  if (!(err instanceof AxiosError)) {
    return new CameraLiveError('unknown');
  }
  if (!err.response) {
    return new CameraLiveError('network-error');
  }
  const errorCodes = extractErrorCodes(err.response.data);
  if (errorCodes.includes(CAMERA_STATUS_NO_CONNECTION_COULD_BE_MADE)) {
    return new CameraLiveError('camera-unreachable');
  }
  if (errorCodes.includes(CAMERA_MEDIAMTX_SERVICE_ERROR)) {
    return new CameraLiveError('live-server-error');
  }
  if (errorCodes.includes(CAMERA_STATUS_NOT_FOUND)) {
    return new CameraLiveError('not-found');
  }
  return new CameraLiveError('unknown');
}

/** The cameras the signed-in user may watch, in title order. */
export async function getMonitoringCameras(signal: AbortSignal): Promise<MonitoringCamera[]> {
  try {
    const { data } = await httpClient.get<MonitoringCamera[]>(CAMERA_ENDPOINTS.getAll, { signal });
    return data;
  } catch (err) {
    throw mapCameraLiveError(err);
  }
}

/** Where to play a camera's live picture; `null` when the camera has no RTSP address. */
export async function getCameraLiveView(cameraId: string, signal: AbortSignal): Promise<CameraLiveView | null> {
  try {
    const { data } = await httpClient.get<CameraLiveView | null | ''>(CAMERA_ENDPOINTS.liveView(cameraId), { signal });
    return data || null;
  } catch (err) {
    throw mapCameraLiveError(err);
  }
}

/** Whether the live picture server answers the backend. */
export async function pingLiveServer(signal: AbortSignal): Promise<boolean> {
  try {
    await httpClient.get(CAMERA_ENDPOINTS.pingLiveServer, { signal });
    return true;
  } catch {
    return false;
  }
}

function toWallSettings(entry: Record<string, unknown>): CameraWallSettings {
  const selectedCameraIds = Array.isArray(entry.selectedCameraIds)
    ? entry.selectedCameraIds.filter((id): id is string => typeof id === 'string')
    : [];
  const columns = WALL_COLUMNS.find((option) => option === entry.columns) ?? DEFAULT_CAMERA_WALL_SETTINGS.columns;
  return { selectedCameraIds, hiddenDevicesList: entry.hiddenDevicesList === true, columns };
}

/** The signed-in user's saved view of the camera wall (defaults when nothing is saved). */
export async function getCameraWallSettings(signal: AbortSignal): Promise<CameraWallSettings> {
  return toWallSettings(await readMonitoringPageSettings(MONITORING_CAMERA, signal));
}

/** Saves the user's view of the camera wall. */
export async function saveCameraWallSettings(settings: CameraWallSettings, signal: AbortSignal): Promise<void> {
  await saveMonitoringPageSettings(MONITORING_CAMERA, settings, signal);
}
