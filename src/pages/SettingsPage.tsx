import { useId, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import type { NotificationEventDefinition, NotificationRule } from '../api/notificationRuleService';
import { FormTabList, FormTabPanel } from '../components/FormTabs';
import { LicensePanel } from '../components/LicensePanel';
import { NotificationOptOutPanel } from '../components/NotificationOptOutPanel';
import { NotificationRulesPanel } from '../components/NotificationRulesPanel';
import { SystemSettingsPanel } from '../components/SystemSettingsPanel';
import { Alert, Button, Card, Spinner } from '../components/ui';
import { useMenuAccess } from '../context/useMenuAccess';
import { menuCodesForPath } from '../data/menuAccess';
import { useFormTabs } from '../hooks/useFormTabs';
import { useNotificationAdmin, type NotificationAdmin } from '../hooks/useNotificationAdmin';

const SETTING_TABS = ['system', 'license', 'rules', 'optOut'] as const;
type SettingTab = (typeof SETTING_TABS)[number];

/** The settings of the whole system (menu 99). The open tab is in the address (`?tab=`), and a tab reads its data when it is opened first. */
export function SettingsPage() {
  const { t } = useTranslation();
  const titleId = useId();
  const [searchParams, setSearchParams] = useSearchParams();
  const tabs = useFormTabs<SettingTab>(titleId, SETTING_TABS, {
    tab: searchParams.get('tab'),
    setTab: (tab) => setSearchParams({ tab }, { replace: true }),
  });
  const { canEdit } = useMenuAccess();
  const canWrite = canEdit(menuCodesForPath('/settings'));

  const [opened, setOpened] = useState<readonly SettingTab[]>([tabs.activeTab]);
  if (!opened.includes(tabs.activeTab)) setOpened([...opened, tabs.activeTab]);
  const notifications = useNotificationAdmin(opened.includes('rules') || opened.includes('optOut'));

  return (
    <Card>
      <h1 id={titleId} className="mb-4">{t('settings.title')}</h1>
      <FormTabList state={tabs} labelledBy={titleId} label={(tab) => t(`settings.tabs.${tab}`)} />
      <FormTabPanel state={tabs} tab="system" scroll={false}>
        {opened.includes('system') && <SystemSettingsPanel readOnly={!canWrite} />}
      </FormTabPanel>
      <FormTabPanel state={tabs} tab="license" scroll={false}>
        {opened.includes('license') && <LicensePanel canWrite={canWrite} />}
      </FormTabPanel>
      <FormTabPanel state={tabs} tab="rules">
        <NotificationTab admin={notifications}>
          {(definitions, rules) => (
            <NotificationRulesPanel definitions={definitions} rules={rules} canEdit={canWrite}
              scopes={notifications.scopes} onRefresh={notifications.refresh} />
          )}
        </NotificationTab>
      </FormTabPanel>
      <FormTabPanel state={tabs} tab="optOut">
        <NotificationTab admin={notifications}>
          {(definitions, rules) => (
            <NotificationOptOutPanel definitions={definitions} rules={rules} canEdit={canWrite} onRefresh={notifications.refresh} />
          )}
        </NotificationTab>
      </FormTabPanel>
    </Card>
  );
}

/** Loading and load error of the two notification tabs; `children` gets the events and the rules once they are there. */
function NotificationTab({ admin, children }: {
  admin: NotificationAdmin;
  children: (definitions: NotificationEventDefinition[], rules: NotificationRule[]) => ReactNode;
}) {
  const { t } = useTranslation();
  const { definitions, rules, loadError, refresh } = admin;
  return (
    <>
      {loadError && (
        <Alert type="danger" className="mb-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>{t('notifications.loadError')}</span>
            <Button type="button" size="sm" onClick={refresh}>{t('notifications.retry')}</Button>
          </div>
        </Alert>
      )}
      {definitions && rules ? children(definitions, rules)
        : !loadError && <div className="flex justify-center py-8"><Spinner size={24} /></div>}
    </>
  );
}
