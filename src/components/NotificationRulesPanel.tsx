import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlinePencil, HiOutlinePlus, HiOutlineTrash } from 'react-icons/hi';
import { notificationErrorKey } from '../api/notificationService';
import { deleteNotificationRule, getNotificationRule, saveNotificationRule,
  type NotificationEventDefinition, type NotificationRule } from '../api/notificationRuleService';
import { groupNotificationEvents } from '../utils/notificationEvents';
import { ConfirmDialog } from './ConfirmDialog';
import { NotificationRuleFormDialog, type NotificationScopeLookup } from './NotificationRuleFormDialog';
import { Alert, Button } from './ui';

export function NotificationRulesPanel({ definitions, rules, canEdit, scopes, onRefresh }: {
  definitions: NotificationEventDefinition[];
  rules: NotificationRule[];
  canEdit: boolean;
  scopes: { accounting: NotificationScopeLookup; buildings: NotificationScopeLookup };
  onRefresh: () => void;
}) {
  const { t } = useTranslation();
  const [form, setForm] = useState<{ definition: NotificationEventDefinition; rule: NotificationRule | null }>();
  const [deleting, setDeleting] = useState<NotificationRule>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [deleteError, setDeleteError] = useState<string>();
  const errorText = (key: string) => t(`notifications.errors.${key}`, { defaultValue: t('notifications.errors.unknown') });
  const rulesByEvent = new Map<number, NotificationRule[]>();
  for (const rule of rules) {
    const eventRules = rulesByEvent.get(rule.eventCode);
    if (eventRules) eventRules.push(rule);
    else rulesByEvent.set(rule.eventCode, [rule]);
  }

  const performRuleAction = async (definition: NotificationEventDefinition, row: NotificationRule, action: 'edit' | 'toggle') => {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    try {
      const current = await getNotificationRule(row.id);
      if (!current) {
        setError('24010');
        onRefresh();
        return;
      }
      if (action === 'edit') setForm({ definition, rule: current });
      else {
        await saveNotificationRule({ ...current, isActive: !row.isActive }, true);
        onRefresh();
      }
    } catch (reason) {
      setError(notificationErrorKey(reason));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!deleting || busy) return;
    setBusy(true);
    setDeleteError(undefined);
    try {
      await deleteNotificationRule(deleting.id);
      setDeleting(undefined);
      onRefresh();
    } catch (reason) {
      setDeleteError(errorText(notificationErrorKey(reason)));
    } finally {
      setBusy(false);
    }
  };

  const scopeName = (rule: NotificationRule) => {
    const id = rule.buildingId || rule.accountingEntityId;
    if (!id) return t('notifications.allScopes');
    const options = rule.buildingId ? scopes.buildings.options : scopes.accounting.options;
    return options.find((option) => option.id === id)?.title ?? t('notifications.existingScope');
  };

  return (
    <div className="space-y-4">
      {error && <Alert type="danger">{errorText(error)}</Alert>}
      {definitions.length === 0 && <p className="py-6 text-center">{t('notifications.noMatches')}</p>}
      {[...groupNotificationEvents(definitions)].map(([group, events]) => (
        <fieldset key={group} className="min-w-0 rounded-xl border border-gray-200 px-4 pb-2 dark:border-gray-700">
          <legend className="px-2 text-sm font-semibold">{group}</legend>
          <div className="divide-y divide-gray-200 dark:divide-gray-700">
            {events.map((definition) => {
              const rows = rulesByEvent.get(definition.eventCode) ?? [];
              return (
                <section key={definition.eventCode} className="py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold">{definition.title}</h3>
                    {canEdit && (
                      <Button type="button" size="xs" icon={<HiOutlinePlus />} disabled={busy}
                        aria-label={t('notifications.addForEvent', { event: definition.title })}
                        onClick={() => { setError(undefined); setForm({ definition, rule: null }); }}>{t('notifications.addRule')}</Button>
                    )}
                  </div>
                  {rows.length === 0 ? <p className="mt-2 text-sm text-gray-500">{t('notifications.noRules')}</p> : (
                    <ul className="mt-2 grid gap-2">
                      {rows.map((rule) => (
                        <li key={rule.id} className="rounded-lg bg-gray-50 p-3 dark:bg-gray-800">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <span className="min-w-0 font-semibold [overflow-wrap:anywhere]">{rule.titleTemplate}</span>
                            {canEdit && (
                              <div className="flex flex-wrap items-center gap-1">
                                <Button type="button" size="xs" disabled={busy}
                                  onClick={() => void performRuleAction(definition, rule, 'toggle')}>
                                  {t(rule.isActive ? 'notifications.deactivate' : 'notifications.activate')}
                                </Button>
                                <Button type="button" size="xs" variant="plain" icon={<HiOutlinePencil />} disabled={busy}
                                  aria-label={t('notifications.editRule')} onClick={() => void performRuleAction(definition, rule, 'edit')} />
                                <Button type="button" size="xs" variant="plain" icon={<HiOutlineTrash />} disabled={busy}
                                  aria-label={t('notifications.deleteRule')} onClick={() => { setDeleteError(undefined); setDeleting(rule); }} />
                              </div>
                            )}
                          </div>
                          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-600 dark:text-gray-300">
                            <span>{t(`notifications.channels.${rule.channel}`)}</span>
                            <span>{t(rule.isActive ? 'notifications.active' : 'notifications.inactive')}</span>
                            <span>{scopeName(rule)}</span>
                            {rule.sendToEventRecipients && <span>{t('notifications.fields.eventRecipients')}</span>}
                            <span>{t('notifications.peopleCount', { count: rule.eventNotificationRulePersons.length })}</span>
                            {definition.hasTiming && <span>{t('notifications.timingSummary', {
                              offset: rule.daysOffset, every: rule.repeatEveryDays, total: rule.maxRepeats,
                            })}</span>}
                            {rule.isDailyDigest && <span>{t('notifications.digestSummary', { hour: rule.digestHour })}</span>}
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              );
            })}
          </div>
        </fieldset>
      ))}
      {form && (
        <NotificationRuleFormDialog definition={form.definition} rule={form.rule}
          lookup={form.definition.scope === 1 ? scopes.accounting : scopes.buildings}
          onClose={() => setForm(undefined)} onSaved={() => { setForm(undefined); onRefresh(); }} />
      )}
      <ConfirmDialog isOpen={Boolean(deleting)} message={t('notifications.deleteRuleConfirm')}
        error={deleteError} isConfirming={busy} onConfirm={() => void remove()}
        onClose={() => { if (!busy) setDeleting(undefined); }} />
    </div>
  );
}
