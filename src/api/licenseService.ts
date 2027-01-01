import { AxiosError } from 'axios';
import { httpClient } from './httpClient';
import { LICENSE_ENDPOINTS, LICENSE_SERVER_TIMEOUT_MS } from './config';
import { extractErrorCodes } from './errorCodes';
import { LicenseError, type LicenseErrorCode, type LicenseInfo } from '../types/license';

const ERROR_CODES: ReadonlyArray<[code: number, name: LicenseErrorCode]> = [
  [5600, 'file-invalid'], // LicenseStatusFileIsNotValid
  [5601, 'public-key-invalid'], // LicenseStatusPublicKeyIsNotValid
  [5602, 'customer-mismatch'], // LicenseStatusCustomerNumberIsNotMatched
  [5603, 'expired'], // LicenseStatusIsExpired
  [5604, 'older-than-current'], // LicenseStatusIsOlderThanCurrent
  [5605, 'server-address-missing'], // LicenseStatusServerAddressIsNotSet
  [5606, 'server-failed'], // LicenseStatusCannotGetFromServer
  [5607, 'file-not-written'], // LicenseStatusFileCannotBeWritten
  [5608, 'too-many-persons'], // LicenseStatusPersonCountIsLessThanUsed
  [5609, 'too-many-devices'], // LicenseStatusDeviceCountIsLessThanUsed
];

function mapLicenseError(err: unknown, fallback: LicenseErrorCode): LicenseError {
  if (!(err instanceof AxiosError)) return new LicenseError('unknown');
  if (!err.response) return new LicenseError('network-error');
  const errorCodes = extractErrorCodes(err.response.data);
  return new LicenseError(ERROR_CODES.find(([code]) => errorCodes.includes(code))?.[1] ?? fallback);
}

export async function getLicenseInfo(): Promise<LicenseInfo> {
  try {
    const { data } = await httpClient.get<LicenseInfo>(LICENSE_ENDPOINTS.get);
    return data;
  } catch (err) {
    throw mapLicenseError(err, 'load-failed');
  }
}

/** The server asks the company server for the licence of this customer and puts it in place of the present one. */
export async function updateLicenseFromServer(): Promise<void> {
  try {
    await httpClient.post(LICENSE_ENDPOINTS.updateFromServer, null, { timeout: LICENSE_SERVER_TIMEOUT_MS });
  } catch (err) {
    throw mapLicenseError(err, 'unknown');
  }
}

/** Puts the licence file that the company has sent in place of the present one. */
export async function updateLicenseFromFile(file: File): Promise<void> {
  const form = new FormData();
  form.append('file', file);
  try {
    await httpClient.post(LICENSE_ENDPOINTS.updateFromFile, form);
  } catch (err) {
    throw mapLicenseError(err, 'unknown');
  }
}
