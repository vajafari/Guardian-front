import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getMyNotificationSettings, notificationErrorKey, saveMyNotificationSettings,
  type MyNotificationSetting, type NotificationSettingChange } from '../api/notificationService';
import { Alert, Button, Card, Spinner } from '../components/ui';

export function MyNotificationSettingsPage() {
  const { t } = useTranslation();
  const [settings, setSettings] = useState<MyNotificationSetting[]>([]);
  const [changes, setChanges] = useState<NotificationSettingChange[]>([]);
  const [loadVersion, setLoadVersion] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'danger' | 'warning'; message: string }>();

  useEffect(() => {
    const controller = new AbortController();
    getMyNotificationSettings(controller.signal)
      .then((rows) => { if (!controller.signal.aborted) setSettings(rows); })
      .catch(() => { if (!controller.signal.aborted) setFeedback({ type: 'danger', message: 'loadError' }); })
      .finally(() => { if (!controller.signal.aborted) setIsLoading(false); });
    return () => controller.abort();
  }, [loadVersion]);

  const save = async () => {
    setIsSaving(true);
    setFeedback(undefined);
    try {
      await saveMyNotificationSettings(changes);
      const saved = new Map(changes.map(({ eventCode, isEnabled }) => [eventCode, isEnabled]));
      setSettings((rows) => rows.map((row) => ({ ...row, isEnabled: saved.get(row.eventCode) ?? row.isEnabled })));
      setChanges([]);
      setFeedback({ type: 'success', message: 'saved' });
      try {
        setSettings(await getMyNotificationSettings());
      } catch {
        setFeedback({ type: 'warning', message: 'refreshError' });
      }
    } catch (error) {
      const key = notificationErrorKey(error);
      setFeedback({ type: 'danger', message: `errors.${key}` });
      if (key === '24018') {
        try {
          const current = await getMyNotificationSettings();
          setSettings(current);
          setChanges((pending) => pending.filter((change) => current.some(
            (row) => row.eventCode === change.eventCode && row.isEnabled !== change.isEnabled,
          )));
        } catch {
          setFeedback({ type: 'warning', message: 'staleRefreshError' });
        }
      }
    } finally {
      setIsSaving(false);
    }
  };

  const groups = new Map<string, MyNotificationSetting[]>();
  for (const row of settings) {
    const group = groups.get(row.groupTitle);
    if (group) group.push(row);
    else groups.set(row.groupTitle, [row]);
  }

  return (
    <Card>
      <h1 className="mb-2">{t('notifications.mine')}</h1>
      <p className="mb-5 text-sm text-gray-600 dark:text-gray-300">{t('notifications.mineHint')}</p>
      {feedback && (
        <Alert type={feedback.type} className="mb-4">
          {t(`notifications.${feedback.message}`, { defaultValue: t('notifications.errors.unknown') })}
        </Alert>
      )}
      {isLoading ? <div className="flex justify-center py-8"><Spinner size={24} /></div>
        : feedback?.message === 'loadError' ? (
          <Button type="button" onClick={() => {
            setIsLoading(true);
            setFeedback(undefined);
            setLoadVersion((version) => version + 1);
          }}>{t('notifications.retry')}</Button>
        ) : settings.length === 0 ? <p className="py-6 text-center">{t('notifications.mineEmpty')}</p>
          : (
            <div className="space-y-4">
              {[...groups].map(([group, rows]) => (
                <fieldset key={group} className="rounded-xl border border-gray-200 px-4 pb-2 dark:border-gray-700">
                  <legend className="px-2 text-sm font-semibold">{group}</legend>
                  <ul className="divide-y divide-gray-200 dark:divide-gray-700">
                    {rows.map((row) => (
                      <li key={row.eventCode}>
                        <label className="flex cursor-pointer flex-wrap items-center justify-between gap-2 py-3">
                          <span className="min-w-0">
                            <span className="block font-medium">{row.title}</span>
                            <span className="flex flex-wrap gap-2 text-xs text-gray-500 dark:text-gray-400">
                              {row.channels.map((channel) => <span key={channel}>{t(`notifications.channels.${channel}`)}</span>)}
                            </span>
                          </span>
                          <input type="checkbox" role="switch" className="accent-primary" aria-label={row.title}
                            disabled={isSaving}
                            checked={changes.find(({ eventCode }) => eventCode === row.eventCode)?.isEnabled ?? row.isEnabled}
                            onChange={(event) => {
                              const isEnabled = event.target.checked;
                              setChanges((pending) => [
                                ...pending.filter(({ eventCode }) => eventCode !== row.eventCode),
                                ...(isEnabled === row.isEnabled ? [] : [{ eventCode: row.eventCode, isEnabled }]),
                              ]);
                            }} />
                        </label>
                      </li>
                    ))}
                  </ul>
                </fieldset>
              ))}
              <div className="sticky bottom-0 flex justify-end gap-2 border-t border-gray-200 bg-white py-3 dark:border-gray-700 dark:bg-gray-800">
                <Button type="button" disabled={!changes.length || isSaving} onClick={() => setChanges([])}>{t('common.cancel')}</Button>
                <Button type="button" loading={isSaving} disabled={!changes.length} variant="solid" onClick={() => void save()}>{t('notifications.save')}</Button>
              </div>
            </div>
          )}
    </Card>
  );
}
