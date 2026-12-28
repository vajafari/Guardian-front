import type { InstallPlaceTitles } from './building';
import type { CameraTask } from './camera';

/** One camera of GET /api/core/Camera/GetAllCameras: what the live monitoring page may know (no credentials, no RTSP string). */
export interface MonitoringCamera extends InstallPlaceTitles {
  id: string;
  title: string;
  cameraTask: CameraTask;
  isActive: boolean;
}

/** GET /api/core/Camera/GetLiveViewModel/{id}: where the browser gets the live picture, and the watch-only credentials for it. */
export interface CameraLiveView {
  hlsUrl: string;
  authString: string;
}

export type CameraLiveErrorCode =
  | 'camera-unreachable'
  | 'live-server-error'
  | 'not-found'
  | 'network-error'
  | 'unknown';

export class CameraLiveError extends Error {
  code: CameraLiveErrorCode;

  constructor(code: CameraLiveErrorCode) {
    super(code);
    this.code = code;
    this.name = 'CameraLiveError';
  }
}

/** Why the browser could not play (or keep playing) a live picture it got an address for. */
export type CameraPlaybackErrorCode =
  | 'stream-unavailable'
  | 'server-unreachable'
  | 'forbidden'
  | 'playback'
  | 'receive';

export interface CameraPlaybackError {
  code: CameraPlaybackErrorCode;
  /** HTTP status of the live server's answer, when it answered. */
  httpStatus?: number;
}

/** How many tiles a row of the camera wall has; 'auto' fits them to the number of cameras. */
export type CameraWallColumns = 'auto' | 1 | 2 | 3 | 4;

/** The user's own view of the camera wall, kept in their profile. */
export interface CameraWallSettings {
  /** Cameras on the wall; empty means every camera. */
  selectedCameraIds: string[];
  /** Whether the camera list beside the wall is closed. */
  hiddenDevicesList: boolean;
  columns: CameraWallColumns;
}
