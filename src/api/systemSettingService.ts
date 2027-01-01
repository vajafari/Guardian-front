import { AxiosError } from 'axios';
import { httpClient } from './httpClient';
import { FIN_SETUP_ENDPOINTS, SYSTEM_CONFIG_ENDPOINTS } from './config';
import { extractErrorCodes } from './errorCodes';
import { SystemSettingError, type FinNumberFormat, type SystemSetting, type SystemSettingErrorCode } from '../types/systemSetting';

const ERROR_CODES: ReadonlyArray<[code: number, name: SystemSettingErrorCode]> = [
  [5505, 'password-min-length-invalid'], // SystemConfigStatusPasswordMinLengthIsNotValid
  [5517, 'password-duplicate-invalid'], // SystemConfigStatusPasswordValidDuplicateCharacterCountIsNotValid
  [5503, 'password-change-days-invalid'], // SystemConfigStatusPasswordChangeDaysIsNotValid
  [5508, 'login-retry-mode-invalid'], // SystemConfigStatusLoginRetryModeIsNotValid
  [5506, 'login-max-retry-invalid'], // SystemConfigStatusLoginMaxRetryCountIsNotValid
  [5507, 'login-inactive-time-invalid'], // SystemConfigStatusLoginInactiveTimeInMinutesIsNotValid
  [5516, 'disable-inactive-days-invalid'], // SystemConfigStatusDisableInactiveUserIntervalInDaysIsNotValid
  [10006015, 'attendance-interval-invalid'], // SystemConfigStatusHardwareConfigAttendanceRegisterIntervalIsNotValid
  [10006042, 'parking-interval-invalid'], // SystemConfigStatusHardwareConfigAttendanceRegisterIntervalForParkingIsNotValid
  [5513, 'open-door-interval-invalid'], // SystemConfigStatusOpenDoorEventProcessIntervalInSecondIsNotValid
  [5504, 'event-send-interval-invalid'], // SystemConfigStatusHardwareEventSendIntervalInMinuteIsNotValid
  [37610, 'number-format-invalid'], // FinStatusDocumentNumberFormatIsNotValid
];

function mapSystemSettingError(err: unknown, fallback: SystemSettingErrorCode): SystemSettingError {
  if (!(err instanceof AxiosError)) return new SystemSettingError('unknown');
  if (!err.response) return new SystemSettingError('network-error');
  const errorCodes = extractErrorCodes(err.response.data);
  return new SystemSettingError(ERROR_CODES.find(([code]) => errorCodes.includes(code))?.[1] ?? fallback);
}

export async function getSystemSetting(): Promise<SystemSetting> {
  try {
    const { data } = await httpClient.get<SystemSetting>(SYSTEM_CONFIG_ENDPOINTS.get);
    return data;
  } catch (err) {
    throw mapSystemSettingError(err, 'load-failed');
  }
}

export async function saveSystemSetting(setting: SystemSetting): Promise<void> {
  try {
    await httpClient.post(SYSTEM_CONFIG_ENDPOINTS.save, setting);
  } catch (err) {
    throw mapSystemSettingError(err, 'unknown');
  }
}

export async function getFinNumberFormats(): Promise<FinNumberFormat[]> {
  try {
    const { data } = await httpClient.get<FinNumberFormat[]>(FIN_SETUP_ENDPOINTS.numberFormats);
    return data.map(({ formType, format }) => ({ formType, format }));
  } catch (err) {
    throw mapSystemSettingError(err, 'load-failed');
  }
}

/** Only the forms registered later get the new numbers. */
export async function saveFinNumberFormats(formats: FinNumberFormat[]): Promise<void> {
  try {
    await httpClient.post(FIN_SETUP_ENDPOINTS.numberFormatSave, formats);
  } catch (err) {
    throw mapSystemSettingError(err, 'unknown');
  }
}
