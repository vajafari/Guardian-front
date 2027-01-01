/** From this many days before its end the licence is shown with a warning. */
export const LICENSE_WARNING_DAYS = 30;

export type LicenseErrorCode =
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
