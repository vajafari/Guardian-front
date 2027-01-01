import { AxiosError } from 'axios';
import { httpClient } from './httpClient';
import { VISITOR_SETTING_ENDPOINTS } from './config';
import { extractErrorCodes } from './errorCodes';
import { VisitorSettingError, type VisitorSetting, type VisitorSettingErrorCode } from '../types/visitorSetting';

const ERROR_CODES: ReadonlyArray<[code: number, name: VisitorSettingErrorCode]> = [
  [18548, 'identification-required'], // VisitorSettingStatusIdentificationTypesIsNotValid
  [18549, 'default-duration-invalid'], // VisitorSettingStatusDefaultDurationIsNotValid
  [18550, 'max-duration-invalid'], // VisitorSettingStatusMaxDurationIsNotValid
  [18551, 'recurring-max-duration-invalid'], // VisitorSettingStatusRecurringMaxDurationIsNotValid
  [18552, 'default-longer-than-max'], // VisitorSettingStatusDefaultDurationIsLongerThanMaxDuration
  [63, 'not-licensed'], // ApplicationIsNotSupported
];

function mapVisitorSettingError(err: unknown, fallback: VisitorSettingErrorCode): VisitorSettingError {
  if (!(err instanceof AxiosError)) return new VisitorSettingError('unknown');
  if (!err.response) return new VisitorSettingError('network-error');
  const errorCodes = extractErrorCodes(err.response.data);
  return new VisitorSettingError(ERROR_CODES.find(([code]) => errorCodes.includes(code))?.[1] ?? fallback);
}

export async function getVisitorSetting(): Promise<VisitorSetting> {
  try {
    const { data } = await httpClient.get<VisitorSetting>(VISITOR_SETTING_ENDPOINTS.get);
    return data;
  } catch (err) {
    throw mapVisitorSettingError(err, 'load-failed');
  }
}

export async function saveVisitorSetting(setting: VisitorSetting): Promise<void> {
  try {
    await httpClient.post(VISITOR_SETTING_ENDPOINTS.save, setting);
  } catch (err) {
    throw mapVisitorSettingError(err, 'unknown');
  }
}
