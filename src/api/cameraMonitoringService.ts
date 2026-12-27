import { AxiosError } from 'axios';
import { httpClient } from './httpClient';
import { CAMERA_ENDPOINTS, USER_PROFILE_ENDPOINTS } from './config';
import { extractErrorCodes } from './errorCodes';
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

/** UserProfileSettingCodeEnum.MonitoringSettings: one JSON for the settings of every monitoring page. */
const MONITORING_SETTINGS = 2;
/** UserProfileMonitoringSettingCodeEnum.MonitoringCamera: this page's entry inside that JSON. */
const MONITORING_CAMERA = '7';

const WALL_COLUMNS: readonly CameraWallColumns[] = ['auto', 1, 2, 3, 4];

export const DEFAULT_CAMERA_WALL_SETTINGS: CameraWallSettings = { selectedCameraIds: [], hiddenDevicesList: false, columns: 'auto' };

interface UserProfileEntry {
  settingCode: number;
  settingValue: string;
}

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
    const { data } = await httpClient.get<MonitoringCamera[]>(CAMERA_ENDPOINTS.getAllForMonitoring, { signal });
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

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function parseMonitoringSettings(settingValue: string | undefined): Record<string, unknown> {
  if (!settingValue) return {};
  try {
    return asRecord(JSON.parse(settingValue));
  } catch {
    return {};
  }
}

function toWallSettings(value: unknown): CameraWallSettings {
  const entry = asRecord(value);
  const selectedCameraIds = Array.isArray(entry.selectedCameraIds)
    ? entry.selectedCameraIds.filter((id): id is string => typeof id === 'string')
    : [];
  const columns = WALL_COLUMNS.find((option) => option === entry.columns) ?? DEFAULT_CAMERA_WALL_SETTINGS.columns;
  return { selectedCameraIds, hiddenDevicesList: entry.hiddenDevicesList === true, columns };
}

async function readMonitoringSettings(signal: AbortSignal): Promise<Record<string, unknown>> {
  const { data } = await httpClient.get<UserProfileEntry[]>(USER_PROFILE_ENDPOINTS.getAll, { signal });
  return parseMonitoringSettings(data.find(({ settingCode }) => settingCode === MONITORING_SETTINGS)?.settingValue);
}

/** The signed-in user's saved view of the camera wall (defaults when nothing is saved). */
export async function getCameraWallSettings(signal: AbortSignal): Promise<CameraWallSettings> {
  const root = await readMonitoringSettings(signal);
  return toWallSettings(asRecord(root.monitoringSettings)[MONITORING_CAMERA]);
}

/** Saves the user's view of the camera wall; the settings of other monitoring pages in the same profile entry are kept. */
export async function saveCameraWallSettings(settings: CameraWallSettings, signal: AbortSignal): Promise<void> {
  const root = await readMonitoringSettings(signal);
  const monitoringSettings = asRecord(root.monitoringSettings);
  await httpClient.post(USER_PROFILE_ENDPOINTS.save, {
    settingCode: MONITORING_SETTINGS,
    settingValue: JSON.stringify({
      ...root,
      monitoringSettings: { ...monitoringSettings, [MONITORING_CAMERA]: { ...asRecord(monitoringSettings[MONITORING_CAMERA]), ...settings } },
    }),
  }, { signal });
}
