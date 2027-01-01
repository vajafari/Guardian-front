/** GET /api/core/License/Get: the licence of this installation and how much of it is in use. What was bought comes with `ApplicationInfo`. */
export interface LicenseInfo {
  /** From appsettings of the server; a licence of another customer is refused. */
  customerNumber: string | null;
  /** An instant; null = the server runs without a licence file (development only). */
  issueDate: string | null;
  /** Without the address of the company server only a file can be uploaded. */
  isServerAddressSet: boolean;
  /** Active persons. */
  usedPersonCount: number;
  /** Active devices. */
  usedDeviceCount: number;
  /** All devices, active and inactive. */
  usedTotalDeviceCount: number;
}

/** From this many days before its end the licence is shown with a warning. */
export const LICENSE_WARNING_DAYS = 30;

export type LicenseErrorCode =
  | 'load-failed'
  | 'file-invalid'
  | 'public-key-invalid'
  | 'customer-mismatch'
  | 'expired'
  | 'older-than-current'
  | 'server-address-missing'
  | 'server-failed'
  | 'file-not-written'
  | 'too-many-persons'
  | 'too-many-devices'
  | 'network-error'
  | 'unknown';

export class LicenseError extends Error {
  code: LicenseErrorCode;

  constructor(code: LicenseErrorCode) {
    super(code);
    this.code = code;
    this.name = 'LicenseError';
  }
}
