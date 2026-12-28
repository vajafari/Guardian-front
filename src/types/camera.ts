/** CameraProducerEnumeration. */
export type CameraProducer = 1 | 2 | 3;

/** CameraTaskEnumeration: 1 monitoring, 2 plate recognition. */
export type CameraTask = 1 | 2;
export const PLATE_RECOGNITION: CameraTask = 2;

/** Row shape from GET /api/core/Camera/GetById/{id} and the mapped grid row. */
export interface Camera {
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
  locationId: string;
  isActive: boolean;
}

/** GridViewData row, with joined display titles. */
export interface CameraFullInfo extends Camera {
  locationNumber: number;
  locationTitle: string;
  /** The parking door that a plate recognition camera reads for. */
  doorId: string | null;
  doorTitle: string | null;
}

/** Row of GET /api/core/Camera/GetAllCameras: a camera without its user names, passwords and RTSP address. */
export type CameraListItem = Pick<CameraFullInfo, 'id' | 'title' | 'cameraTask' | 'isActive' | 'locationTitle' | 'doorId' | 'doorTitle'>;

/** POST /api/core/Camera/Save/{editMode} body. */
export interface CameraPayload {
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
  locationId: string;
  isActive: boolean;
}

export type CameraErrorCode =
  | 'missing-fields'
  | 'title-invalid'
  | 'ip-invalid'
  | 'port-invalid'
  | 'camera-task-invalid'
  | 'reads-for-a-door'
  | 'in-use'
  | 'location-not-found'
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
