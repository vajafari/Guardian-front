import type { InstallPlace, InstallPlaceTitles } from './building';

/** CameraProducerEnumeration. */
export type CameraProducer = 1 | 2 | 3;

/** CameraTaskEnumeration: 1 monitoring, 2 plate recognition. */
export type CameraTask = 1 | 2;
export const PLATE_RECOGNITION: CameraTask = 2;

/** Row shape from GET /api/core/Camera/GetById/{id} and the mapped grid row. */
export interface Camera extends InstallPlace {
  id: string;
  title: string;
  ipAddress: string;
  port: number;
  userName: string;
  password: string;
  cameraProducer: CameraProducer;
  cameraTask: CameraTask;
  rtspString: string | null;
  apiBasicAuthUsername: string | null;
  apiBasicAuthPassword: string | null;
  isActive: boolean;
  /** The video recorder (NVR) this camera is connected to, if any, and the camera's channel on it. */
  networkVideoRecorderId: string | null;
  channelNumber: number | null;
}

/** GridViewData row, with joined display titles. */
export interface CameraFullInfo extends Camera, InstallPlaceTitles {
  networkVideoRecorderTitle: string | null;
  /** The parking door that a plate recognition camera reads for. */
  doorId: string | null;
  doorTitle: string | null;
}

/** Row of GET /api/core/Camera/GetAllCameras: a camera without its user names, passwords and RTSP address. */
export type CameraListItem = InstallPlace & InstallPlaceTitles & Pick<CameraFullInfo,
  'id' | 'title' | 'cameraTask' | 'isActive' | 'doorId' | 'doorTitle' | 'networkVideoRecorderId' | 'networkVideoRecorderTitle'>;

/** POST /api/core/Camera/Save/{editMode} body. */
export interface CameraPayload extends InstallPlace {
  id: string;
  title: string;
  ipAddress: string;
  port: number;
  userName: string;
  password: string;
  cameraProducer: CameraProducer;
  cameraTask: CameraTask;
  rtspString: string | null;
  apiBasicAuthUsername: string | null;
  apiBasicAuthPassword: string | null;
  /** NOT NULL in the database — this form doesn't expose per-vendor settings, so always "{}". */
  cameraSettingsInJson: string;
  isActive: boolean;
  networkVideoRecorderId: string | null;
  /** Only (and always) with a video recorder. */
  channelNumber: number | null;
}

export type CameraErrorCode =
  | 'missing-fields'
  | 'title-invalid'
  | 'ip-invalid'
  | 'port-invalid'
  | 'camera-task-invalid'
  | 'channel-invalid'
  | 'recorder-not-found'
  | 'reads-for-a-door'
  | 'in-use'
  | 'building-not-found'
  | 'floor-not-in-building'
  | 'building-cannot-change'
  | 'not-found'
  | 'network-error'
  | 'unknown';

export class CameraError extends Error {
  code: CameraErrorCode;

  constructor(code: CameraErrorCode) {
    super(code);
    this.code = code;
    this.name = 'CameraError';
  }
}
