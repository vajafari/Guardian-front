import { NOTIFICATION_RULE_ENDPOINTS as endpoints } from './config';
import { httpClient } from './httpClient';
import type { NotificationChannel } from './notificationService';

export interface NotificationEventDefinition {
  eventCode: number;
  title: string;
  groupTitle: string;
  scope: 0 | 1 | 2;
  hasTiming: boolean;
  timingTargetTitle: string | null;
  hasEventRecipients: boolean;
  eventRecipientsTitle: string | null;
  templateFields: { name: string; title: string }[];
}

export interface NotificationRule {
  id: string;
  eventCode: number;
  channel: NotificationChannel;
  isActive: boolean;
  sendToEventRecipients: boolean;
  titleTemplate: string;
  bodyTemplate: string;
  accountingEntityId: string | null;
  buildingId: string | null;
  daysOffset: number;
  repeatEveryDays: number;
  maxRepeats: number;
  isDailyDigest: boolean;
  digestHour: number;
  eventNotificationRulePersons: { personId: string }[];
}

export async function getNotificationDefinitions(signal?: AbortSignal): Promise<NotificationEventDefinition[]> {
  const { data } = await httpClient.get<NotificationEventDefinition[]>(endpoints.definitions, { signal });
  return data;
}

export async function getNotificationRules(signal?: AbortSignal): Promise<NotificationRule[]> {
  const { data } = await httpClient.get<NotificationRule[]>(endpoints.getAll, { signal });
  return data;
}

export async function getNotificationRule(id: string): Promise<NotificationRule | null> {
  const { data } = await httpClient.get<NotificationRule | ''>(endpoints.getById(id));
  return data || null;
}

export async function saveNotificationRule(rule: NotificationRule, editing: boolean): Promise<void> {
  await httpClient.post(endpoints.save(editing), {
    ...rule,
    eventNotificationRulePersons: rule.eventNotificationRulePersons.map(({ personId }) => ({ personId })),
  });
}

export async function deleteNotificationRule(id: string): Promise<void> {
  await httpClient.post(endpoints.delete(id));
}
