import { useEffect, useState } from 'react';
import { searchBuildings } from '../api/buildingService';
import { searchAccountingEntities } from '../api/finReferenceDataService';
import { getNotificationDefinitions, getNotificationRules,
  type NotificationEventDefinition, type NotificationRule } from '../api/notificationRuleService';
import type { NotificationScopeLookup } from '../components/NotificationRuleFormDialog';

const EMPTY_LOOKUP: NotificationScopeLookup = { status: 'loading', options: [] };

export interface NotificationAdmin {
  /** Undefined until the first answer. */
  definitions?: NotificationEventDefinition[];
  rules?: NotificationRule[];
  scopes: { accounting: NotificationScopeLookup; buildings: NotificationScopeLookup };
  loadError: boolean;
  refresh: () => void;
}

/** What the two notification tabs of the settings page share: the events, the rules and the places a rule may be for. Read once `enabled`. */
export function useNotificationAdmin(enabled: boolean): NotificationAdmin {
  const [definitions, setDefinitions] = useState<NotificationEventDefinition[]>();
  const [rules, setRules] = useState<NotificationRule[]>();
  const [loadVersion, setLoadVersion] = useState(0);
  const [loadError, setLoadError] = useState(false);
  const [buildings, setBuildings] = useState(EMPTY_LOOKUP);
  const [accounting, setAccounting] = useState(EMPTY_LOOKUP);

  const refresh = () => {
    setLoadError(false);
    setLoadVersion((version) => version + 1);
  };

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    Promise.all([getNotificationDefinitions(controller.signal), getNotificationRules(controller.signal)])
      .then(([eventDefinitions, eventRules]) => {
        if (controller.signal.aborted) return;
        setDefinitions(eventDefinitions);
        setRules(eventRules);
      })
      .catch(() => { if (!controller.signal.aborted) setLoadError(true); });
    return () => controller.abort();
  }, [enabled, loadVersion]);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    searchBuildings()
      .then((options) => { if (active) setBuildings({ status: 'ready', options }); })
      .catch(() => { if (active) setBuildings({ status: 'unavailable', options: [] }); });
    searchAccountingEntities()
      .then((options) => { if (active) setAccounting({ status: 'ready', options }); })
      .catch(() => { if (active) setAccounting({ status: 'unavailable', options: [] }); });
    return () => { active = false; };
  }, [enabled]);

  return { definitions, rules, scopes: { accounting, buildings }, loadError, refresh };
}
