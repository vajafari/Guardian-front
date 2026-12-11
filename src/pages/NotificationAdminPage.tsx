import { useEffect, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { searchBuildings } from '../api/buildingService';
import { searchAccountingEntities } from '../api/finReferenceDataService';
import { getNotificationDefinitions, getNotificationRules,
  type NotificationEventDefinition, type NotificationRule } from '../api/notificationRuleService';
import { NotificationRulesPanel } from '../components/NotificationRulesPanel';
import { NotificationOptOutPanel } from '../components/NotificationOptOutPanel';
import { FormTabList, FormTabPanel } from '../components/FormTabs';
import type { NotificationScopeLookup } from '../components/NotificationRuleFormDialog';
import { Alert, Button, Card, Spinner } from '../components/ui';
import { useMenuAccess } from '../context/useMenuAccess';
import { useFormTabs } from '../hooks/useFormTabs';
import { menuCodesForPath } from '../data/menuAccess';

const EMPTY_LOOKUP: NotificationScopeLookup = { status: 'loading', options: [] };
const ADMIN_TABS = ['rules', 'optOut'] as const;

export function NotificationAdminPage() {
  const { t } = useTranslation();
  const titleId = useId();
  const tabs = useFormTabs(titleId, ADMIN_TABS);
  const { canEdit } = useMenuAccess();
  const [definitions, setDefinitions] = useState<NotificationEventDefinition[]>();
  const [rules, setRules] = useState<NotificationRule[]>();
  const [loadVersion, setLoadVersion] = useState(0);
  const [loadError, setLoadError] = useState(false);
  const [buildings, setBuildings] = useState(EMPTY_LOOKUP);
  const [accounting, setAccounting] = useState(EMPTY_LOOKUP);
  const canWrite = canEdit(menuCodesForPath('/settings/notifications'));
  const refresh = () => {
    setLoadError(false);
    setLoadVersion((version) => version + 1);
  };

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([getNotificationDefinitions(controller.signal), getNotificationRules(controller.signal)])
      .then(([eventDefinitions, eventRules]) => {
        if (controller.signal.aborted) return;
        setDefinitions(eventDefinitions);
        setRules(eventRules);
      })
      .catch(() => { if (!controller.signal.aborted) setLoadError(true); });
    return () => controller.abort();
  }, [loadVersion]);

  useEffect(() => {
    let active = true;
    searchBuildings()
      .then((options) => { if (active) setBuildings({ status: 'ready', options }); })
      .catch(() => { if (active) setBuildings({ status: 'unavailable', options: [] }); });
    searchAccountingEntities()
      .then((options) => { if (active) setAccounting({ status: 'ready', options }); })
      .catch(() => { if (active) setAccounting({ status: 'unavailable', options: [] }); });
    return () => { active = false; };
  }, []);

  return (
    <Card>
      <h1 id={titleId} className="mb-4">{t('notifications.adminTitle')}</h1>
      {loadError && (
        <Alert type="danger" className="mb-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>{t('notifications.loadError')}</span>
            <Button type="button" size="sm" onClick={refresh}>{t('notifications.retry')}</Button>
          </div>
        </Alert>
      )}
      {definitions && rules ? (
        <>
          <FormTabList state={tabs} labelledBy={titleId} label={(tab) => t(`notifications.tabs.${tab}`)} />
          <FormTabPanel state={tabs} tab="rules">
            <NotificationRulesPanel definitions={definitions} rules={rules} canEdit={canWrite}
              scopes={{ accounting, buildings }} onRefresh={refresh} />
          </FormTabPanel>
          <FormTabPanel state={tabs} tab="optOut">
            <NotificationOptOutPanel definitions={definitions} rules={rules} canEdit={canWrite} onRefresh={refresh} />
          </FormTabPanel>
        </>
      ) : !loadError && <div className="flex justify-center py-8"><Spinner size={24} /></div>}
    </Card>
  );
}
