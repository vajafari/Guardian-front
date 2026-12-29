/** NetworkVideoRecorderVendorTypeEnumeration (1 to 31); the names are `networkVideoRecorders.vendors.<value>`. */
export const NETWORK_VIDEO_RECORDER_VENDORS: readonly number[] = Array.from({ length: 31 }, (_, index) => index + 1);

/** A video recorder (NVR): it keeps the picture of the cameras that are connected to it. It belongs to no building. */
export interface NetworkVideoRecorder {
  id: string;
  title: string;
  vendorType: number;
  ipAddress: string;
  userName: string;
  password: string;
  isOnVifSupported: boolean;
  isActive: boolean;
  description: string | null;
}

/** Row of GET /api/core/NetworkVideoRecorder/GetAll. */
export type NetworkVideoRecorderListItem = Pick<NetworkVideoRecorder, 'id' | 'title' | 'isActive'>;

export type NetworkVideoRecorderErrorCode =
  | 'missing-fields'
  | 'title-invalid'
  | 'vendor-invalid'
  | 'ip-invalid'
  | 'user-name-invalid'
  | 'password-invalid'
  | 'in-use'
  | 'not-found'
  | 'network-error'
  | 'unknown';

export class NetworkVideoRecorderError extends Error {
  code: NetworkVideoRecorderErrorCode;

  constructor(code: NetworkVideoRecorderErrorCode) {
    super(code);
    this.code = code;
    this.name = 'NetworkVideoRecorderError';
  }
}
