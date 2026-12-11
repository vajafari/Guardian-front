import { AxiosError } from 'axios';
import { NOTIFICATION_ENDPOINTS } from './config';
import { extractErrorCodes } from './errorCodes';
import { httpClient } from './httpClient';

export type NotificationChannel = 1 | 2 | 3;
export interface MyNotificationSetting {
  eventCode: number;
  title: string;
  groupTitle: string;
  channels: NotificationChannel[];
  isEnabled: boolean;
}

export type NotificationSettingChange = Pick<MyNotificationSetting, 'eventCode' | 'isEnabled'>;

export function notificationErrorKey(error: unknown): string {
  if (!(error instanceof AxiosError)) return 'unknown';
  if (!error.response) return 'network';
  if (error.response.status === 403) return 'forbidden';
  const [code] = extractErrorCodes(error.response.data);
  return code ? String(code) : 'unknown';
}

export async function getMyNotificationSettings(signal?: AbortSignal): Promise<MyNotificationSetting[]> {
  const { data } = await httpClient.get<MyNotificationSetting[]>(NOTIFICATION_ENDPOINTS.getMySettings, { signal });
  return data;
}

export async function saveMyNotificationSettings(settings: NotificationSettingChange[]): Promise<void> {
  await httpClient.post(NOTIFICATION_ENDPOINTS.saveMySettings, { settings });
}
