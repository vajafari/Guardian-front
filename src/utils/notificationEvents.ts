import type { NotificationEventDefinition } from '../api/notificationRuleService';
import type { PersonSummary } from '../types/person';

export function notificationPersonLabel(person: PersonSummary): string {
  return [person.firstName, person.lastName].filter(Boolean).join(' ') || String(person.personNumberOnDevice);
}

export function groupNotificationEvents(definitions: NotificationEventDefinition[]) {
  const groups = new Map<string, NotificationEventDefinition[]>();
  for (const definition of definitions) {
    const group = groups.get(definition.groupTitle);
    if (group) group.push(definition);
    else groups.set(definition.groupTitle, [definition]);
  }
  return groups;
}
