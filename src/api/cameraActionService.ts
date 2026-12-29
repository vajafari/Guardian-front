import { AxiosError } from 'axios';
import { httpClient } from './httpClient';
import { CAMERA_ACTION_ENDPOINTS } from './config';
import { extractErrorCodes } from './errorCodes';
import {
  CAMERA_ACTION_MAX_SECONDS,
  CameraActionError,
  RECORD_MOVIE,
  type CameraAction,
  type CameraActionErrorCode,
  type CameraActionPayload,
} from '../types/cameraAction';

const DEVICE_STATUS_DEVICE_DOOR_NOT_FOUND = 13519;
const CAMERA_STATUS_CAMERA_NOT_FOUND = 13600;
const CAMERA_ACTION_STATUS_NOT_FOUND = 19520;
const CAMERA_ACTION_STATUS_TITLE_IS_NOT_VALID = 19521;
const CAMERA_ACTION_STATUS_ACTION_TYPE_IS_NOT_VALID = 19523;
const CAMERA_ACTION_STATUS_EVENT_TYPE_IS_NOT_VALID = 19524;
const CAMERA_ACTION_STATUS_DURATION_IS_REQUIRED_FOR_MOVIE = 19526;
const CAMERA_ACTION_STATUS_DURATION_MUST_BE_NULL_FOR_IMAGE = 19527;
const CAMERA_ACTION_STATUS_DURATION_EXCEEDS_MAXIMUM = 19528;

/** By priority: the first code of the answer that is listed here names the error. */
const CODE_TO_ERROR: Array<[number, CameraActionErrorCode]> = [
  [CAMERA_ACTION_STATUS_TITLE_IS_NOT_VALID, 'title-invalid'],
  [CAMERA_ACTION_STATUS_EVENT_TYPE_IS_NOT_VALID, 'event-invalid'],
  [CAMERA_ACTION_STATUS_ACTION_TYPE_IS_NOT_VALID, 'action-type-invalid'],
  [CAMERA_ACTION_STATUS_DURATION_IS_REQUIRED_FOR_MOVIE, 'duration-invalid'],
  [CAMERA_ACTION_STATUS_DURATION_MUST_BE_NULL_FOR_IMAGE, 'duration-invalid'],
  [CAMERA_ACTION_STATUS_DURATION_EXCEEDS_MAXIMUM, 'duration-invalid'],
  [DEVICE_STATUS_DEVICE_DOOR_NOT_FOUND, 'door-not-found'],
  [CAMERA_STATUS_CAMERA_NOT_FOUND, 'camera-not-found'],
  [CAMERA_ACTION_STATUS_NOT_FOUND, 'not-found'],
];

/** GridViewData row: PascalCase, "" for an empty value (the seconds of a photo). */
export interface CameraActionGridRow {
  Id: string;
  Title: string;
  DoorId: string;
  DoorTitle: string;
  EventType: number;
  CameraId: string;
  CameraActionType: CameraAction['cameraActionType'];
  DurationBeforeInSecond: number | '';
  DurationAfterInSecond: number | '';
  /** The building of the door. */
  BuildingTitle: string;
}

export function mapCameraActionGridRow(row: CameraActionGridRow): CameraAction {
  return {
    id: row.Id,
    title: row.Title,
    doorId: row.DoorId,
    doorTitle: row.DoorTitle,
    eventType: row.EventType,
    cameraId: row.CameraId,
    cameraActionType: row.CameraActionType,
    durationBeforeInSecond: row.DurationBeforeInSecond === '' ? null : row.DurationBeforeInSecond,
    durationAfterInSecond: row.DurationAfterInSecond === '' ? null : row.DurationAfterInSecond,
  };
}

function mapCameraActionError(err: unknown): CameraActionError {
  if (!(err instanceof AxiosError)) return new CameraActionError('unknown');
  if (!err.response) return new CameraActionError('network-error');
  const codes = extractErrorCodes(err.response.data);
  return new CameraActionError(CODE_TO_ERROR.find(([code]) => codes.includes(code))?.[1] ?? 'unknown');
}

const isSeconds = (value: number | null) => value !== null && Number.isInteger(value) && value >= 0 && value <= CAMERA_ACTION_MAX_SECONDS;

export async function saveCameraAction(payload: CameraActionPayload, isEdit: boolean): Promise<void> {
  if (!payload.title.trim() || !payload.doorId || !payload.eventType) throw new CameraActionError('missing-fields');
  if (payload.cameraActionType === RECORD_MOVIE && !(isSeconds(payload.durationBeforeInSecond) && isSeconds(payload.durationAfterInSecond))) {
    throw new CameraActionError('duration-invalid');
  }
  try {
    await httpClient.post(CAMERA_ACTION_ENDPOINTS.save(isEdit ? 1 : 0), payload);
  } catch (err) {
    throw mapCameraActionError(err);
  }
}

export async function deleteCameraAction(id: string): Promise<void> {
  try {
    await httpClient.post(CAMERA_ACTION_ENDPOINTS.delete(id));
  } catch (err) {
    throw mapCameraActionError(err);
  }
}
