import { NOTIFICATION_OPT_OUT_ENDPOINTS as endpoints } from './config';
import { httpClient } from './httpClient';

export interface NotificationOptOutGridRow {
  Id: string;
  EventCode: number;
  PersonNumberOnDevice: number;
  FirstName: string;
  LastName: string;
  NationalId: string;
  InsertedAt: string;
}

export async function addNotificationOptOut(eventCode: number, personIds: string[]): Promise<void> {
  await httpClient.post(endpoints.add, { eventCode, personIds });
}

export async function deleteNotificationOptOuts(ids: string[]): Promise<void> {
  await httpClient.post(endpoints.delete, { ids });
}
