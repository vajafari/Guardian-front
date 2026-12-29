import { AxiosError } from 'axios';
import { httpClient } from './httpClient';
import { NETWORK_VIDEO_RECORDER_ENDPOINTS } from './config';
import { extractErrorCodes } from './errorCodes';
import {
  NetworkVideoRecorderError,
  type NetworkVideoRecorder,
  type NetworkVideoRecorderErrorCode,
  type NetworkVideoRecorderListItem,
} from '../types/networkVideoRecorder';

const GENERAL_OBJECT_HAS_FOREIGN_KEY_CONSTRAINT = 10;
const NETWORK_VIDEO_RECORDER_STATUS_NOT_FOUND = 19530;
const NETWORK_VIDEO_RECORDER_STATUS_TITLE_IS_NOT_VALID = 19531;
const NETWORK_VIDEO_RECORDER_STATUS_VENDOR_TYPE_IS_NOT_VALID = 19532;
const NETWORK_VIDEO_RECORDER_STATUS_MUST_HAVE_IP_ADDRESS = 19533;
const NETWORK_VIDEO_RECORDER_STATUS_USER_NAME_IS_NOT_VALID = 19534;
const NETWORK_VIDEO_RECORDER_STATUS_PASSWORD_IS_NOT_VALID = 19535;
const NETWORK_VIDEO_RECORDER_STATUS_IP_ADDRESS_IS_NOT_VALID = 19536;

/** By priority: the first code of the answer that is listed here names the error. */
const CODE_TO_ERROR: Array<[number, NetworkVideoRecorderErrorCode]> = [
  [NETWORK_VIDEO_RECORDER_STATUS_TITLE_IS_NOT_VALID, 'title-invalid'],
  [NETWORK_VIDEO_RECORDER_STATUS_VENDOR_TYPE_IS_NOT_VALID, 'vendor-invalid'],
  [NETWORK_VIDEO_RECORDER_STATUS_MUST_HAVE_IP_ADDRESS, 'ip-invalid'],
  [NETWORK_VIDEO_RECORDER_STATUS_IP_ADDRESS_IS_NOT_VALID, 'ip-invalid'],
  [NETWORK_VIDEO_RECORDER_STATUS_USER_NAME_IS_NOT_VALID, 'user-name-invalid'],
  [NETWORK_VIDEO_RECORDER_STATUS_PASSWORD_IS_NOT_VALID, 'password-invalid'],
  [GENERAL_OBJECT_HAS_FOREIGN_KEY_CONSTRAINT, 'in-use'],
  [NETWORK_VIDEO_RECORDER_STATUS_NOT_FOUND, 'not-found'],
];

/** GridViewData row: PascalCase, "" for an empty text. */
export interface NetworkVideoRecorderGridRow {
  Id: string;
  Title: string;
  VendorType: number;
  IpAddress: string;
  UserName: string;
  Password: string;
  IsOnVifSupported: boolean;
  IsActive: boolean;
  Description: string;
}

export function mapNetworkVideoRecorderGridRow(row: NetworkVideoRecorderGridRow): NetworkVideoRecorder {
  return {
    id: row.Id,
    title: row.Title,
    vendorType: row.VendorType,
    ipAddress: row.IpAddress,
    userName: row.UserName,
    password: row.Password,
    isOnVifSupported: row.IsOnVifSupported,
    isActive: row.IsActive,
    description: row.Description || null,
  };
}

function mapNetworkVideoRecorderError(err: unknown): NetworkVideoRecorderError {
  if (!(err instanceof AxiosError)) return new NetworkVideoRecorderError('unknown');
  if (!err.response) return new NetworkVideoRecorderError('network-error');
  const codes = extractErrorCodes(err.response.data);
  return new NetworkVideoRecorderError(CODE_TO_ERROR.find(([code]) => codes.includes(code))?.[1] ?? 'unknown');
}

/** Every video recorder by title, for the camera form. Open to the cameras menu as well. */
export async function listNetworkVideoRecorders(): Promise<NetworkVideoRecorderListItem[]> {
  const { data } = await httpClient.get<NetworkVideoRecorderListItem[]>(NETWORK_VIDEO_RECORDER_ENDPOINTS.getAll);
  return data;
}

export async function saveNetworkVideoRecorder(payload: NetworkVideoRecorder, isEdit: boolean): Promise<void> {
  if (![payload.title, payload.ipAddress, payload.userName, payload.password].every((text) => text.trim()) || !payload.vendorType) {
    throw new NetworkVideoRecorderError('missing-fields');
  }
  try {
    await httpClient.post(NETWORK_VIDEO_RECORDER_ENDPOINTS.save(isEdit ? 1 : 0), payload);
  } catch (err) {
    throw mapNetworkVideoRecorderError(err);
  }
}

export async function deleteNetworkVideoRecorder(id: string): Promise<void> {
  try {
    await httpClient.post(NETWORK_VIDEO_RECORDER_ENDPOINTS.delete(id));
  } catch (err) {
    throw mapNetworkVideoRecorderError(err);
  }
}

/** Sends the list of all video recorders to the camera service now, for a service that was off or was installed again. */
export async function registerNetworkVideoRecorders(): Promise<void> {
  try {
    // The server itself gives up on a camera service that does not answer (its `TimeoutInSecond`), so its answer is always waited for.
    await httpClient.post(NETWORK_VIDEO_RECORDER_ENDPOINTS.register, undefined, { timeout: 0 });
  } catch (err) {
    throw mapNetworkVideoRecorderError(err);
  }
}
