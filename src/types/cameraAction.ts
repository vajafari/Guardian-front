/** CameraActionTypeEnumeration: 1 takes a photo, 2 records a movie. */
export type CameraActionType = 1 | 2;
export const TAKE_PHOTO: CameraActionType = 1;
export const RECORD_MOVIE: CameraActionType = 2;
export const CAMERA_ACTION_TYPE_OPTIONS: readonly CameraActionType[] = [TAKE_PHOTO, RECORD_MOVIE];

/** The longest part of a movie before, and after, the event. */
export const CAMERA_ACTION_MAX_SECONDS = 60;
export const CAMERA_ACTION_DEFAULT_SECONDS = 5;

/** One rule: this event of this door makes this camera take a photo or record a movie. */
export interface CameraAction {
  id: string;
  title: string;
  doorId: string;
  doorTitle: string;
  /** DeviceOperationLogTypeEnumeration, see `data/deviceEvents`. */
  eventType: number;
  cameraId: string;
  cameraActionType: CameraActionType;
  /** Only (and always) of a movie. */
  durationBeforeInSecond: number | null;
  durationAfterInSecond: number | null;
}

/** POST /api/core/CameraAction/Save/{editMode} body. */
export type CameraActionPayload = Omit<CameraAction, 'doorTitle'>;

export type CameraActionErrorCode =
  | 'missing-fields'
  | 'title-invalid'
  | 'event-invalid'
  | 'action-type-invalid'
  | 'duration-invalid'
  | 'door-not-found'
  | 'camera-not-found'
  | 'not-found'
  | 'network-error'
  | 'unknown';

export class CameraActionError extends Error {
  code: CameraActionErrorCode;

  constructor(code: CameraActionErrorCode) {
    super(code);
    this.code = code;
    this.name = 'CameraActionError';
  }
}
