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

/** One unread system message of the signed-in user (Notification/GetUnreadList; the other fields of the answer are not used). */
export interface UnreadNotification {
  /** The receive row: the id MarkAsRead takes. */
  id: string;
  notificationId: string;
  title: string;
  body: string | null;
  eventCode: number | null;
  createdDateTime: string;
  /** Set when the message was made to show later; null shows it from its creation. */
  startDateTime: string | null;
}

/** When the message became visible to the person. */
export function notificationShownAt(notification: UnreadNotification): string {
  return notification.startDateTime ?? notification.createdDateTime;
}

/** All due unread system messages of the signed-in user, newest first (the server sends them unsorted and unpaged). */
export async function getUnreadNotifications(signal?: AbortSignal): Promise<UnreadNotification[]> {
  const { data } = await httpClient.get<UnreadNotification[]>(NOTIFICATION_ENDPOINTS.unreadList, { signal });
  return [...data].sort((a, b) => Date.parse(notificationShownAt(b)) - Date.parse(notificationShownAt(a)));
}

export async function getUnreadNotificationCount(signal?: AbortSignal): Promise<number> {
  const { data } = await httpClient.get<number>(NOTIFICATION_ENDPOINTS.unreadCount, { signal });
  return data;
}

/** Marks these messages of the signed-in user read; an empty list marks all of them. Rows of other persons are left alone by the server. */
export async function markNotificationsAsRead(notificationReceiveInfoIds: string[]): Promise<void> {
  await httpClient.post(NOTIFICATION_ENDPOINTS.markAsRead, { notificationReceiveInfoIds });
}
