import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { notificationErrorKey, type NotificationChannel } from '../api/notificationService';
import { saveNotificationRule, type NotificationEventDefinition, type NotificationRule } from '../api/notificationRuleService';
import { getPersonSummaries } from '../api/personService';
import { useFormTabs } from '../hooks/useFormTabs';
import { FormSection } from './FormSection';
import { FormTabList, FormTabPanel } from './FormTabs';
import { NotificationPersonPicker, type NotificationPerson } from './NotificationPersonPicker';
import { notificationPersonLabel } from '../utils/notificationEvents';
import { Alert, Button, Dialog, FormContainer, FormItem, Input } from './ui';

export interface NotificationScopeLookup {
  status: 'loading' | 'ready' | 'unavailable';
  options: { id: string; title: string }[];
}

const TABS = ['general', 'recipients', 'message', 'timing'] as const;
const CHANNELS: NotificationChannel[] = [1, 2, 3];
const EMPTY_ID = '00000000-0000-0000-0000-000000000000';
const TIMING_FIELDS = [
  { field: 'daysOffset', min: undefined },
  { field: 'repeatEveryDays', min: 0 },
  { field: 'maxRepeats', min: 1 },
] as const;

function NotificationTemplateField({ id, label, value, onChange, fields, multiline }: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  fields: NotificationEventDefinition['templateFields'];
  multiline?: boolean;
}) {
  const { t } = useTranslation();
  const inputRef = useRef<HTMLInputElement | HTMLTextAreaElement>(null);

  const insert = (name: string) => {
    const input = inputRef.current;
    if (!input) return;
    const start = input.selectionStart ?? value.length;
    const end = input.selectionEnd ?? start;
    const token = `{{${name}}}`;
    const next = value.slice(0, start) + token + value.slice(end);
    if (!multiline && next.length > 1000) return;
    onChange(next);
    requestAnimationFrame(() => {
      input.focus();
      input.setSelectionRange(start + token.length, start + token.length);
    });
  };

  return (
    <FormItem label={label} htmlFor={id} asterisk className="@sm:col-span-2">
      <Input id={id} ref={inputRef} value={value} onChange={(event) => onChange(event.target.value)} required
        textArea={multiline} rows={4} maxLength={multiline ? undefined : 1000} />
      {fields.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1">
          {fields.map(({ name, title }) => (
            <Button key={name} type="button" size="xs" title={name}
              aria-label={t('notifications.insertToken', { field: title, target: label })}
              onClick={() => insert(name)}>{title}</Button>
          ))}
        </div>
      )}
    </FormItem>
  );
}

export function NotificationRuleFormDialog({ definition, rule, lookup, onClose, onSaved }: {
  definition: NotificationEventDefinition;
  rule: NotificationRule | null;
  lookup: NotificationScopeLookup;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t } = useTranslation();
  const titleId = useId();
  const tabs = useFormTabs(titleId, TABS);
  const [draft, setDraft] = useState<NotificationRule>(() => rule ?? ({
    id: EMPTY_ID, eventCode: definition.eventCode, channel: 1, isActive: false, sendToEventRecipients: false,
    titleTemplate: '', bodyTemplate: '', accountingEntityId: null, buildingId: null, daysOffset: 0,
    repeatEveryDays: 0, maxRepeats: 1, isDailyDigest: false, digestHour: 9, eventNotificationRulePersons: [],
  }));
  const [selected, setSelected] = useState<NotificationPerson[]>(() => (rule?.eventNotificationRulePersons ?? [])
    .map(({ personId }) => ({ id: personId, label: '' })));
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string>();

  useEffect(() => {
    const ids = rule?.eventNotificationRulePersons.map(({ personId }) => personId) ?? [];
    if (!ids.length) return;
    const controller = new AbortController();
    getPersonSummaries(ids, controller.signal).then((people) => {
      if (controller.signal.aborted) return;
      const names = new Map(people.map((person) => [person.id, notificationPersonLabel(person)]));
      setSelected((current) => current.map((person) => ({ ...person, label: names.get(person.id) ?? person.label })));
    }).catch(() => { /* Keep the returned recipient IDs even if labels cannot be loaded. */ });
    return () => controller.abort();
  }, [rule]);

  const setField = <K extends keyof NotificationRule,>(key: K, value: NotificationRule[K]) => {
    setDraft((current) => ({ ...current, [key]: value }));
  };
  const scopeField = definition.scope === 1 ? 'accountingEntityId' : 'buildingId';
  const scopeValue = draft[scopeField] ?? '';

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsSaving(true);
    setError(undefined);
    try {
      await saveNotificationRule({
        ...draft,
        accountingEntityId: definition.scope === 1 ? draft.accountingEntityId : null,
        buildingId: definition.scope === 2 ? draft.buildingId : null,
        sendToEventRecipients: definition.hasEventRecipients && draft.sendToEventRecipients,
        daysOffset: definition.hasTiming ? draft.daysOffset : 0,
        repeatEveryDays: definition.hasTiming ? draft.repeatEveryDays : 0,
        maxRepeats: definition.hasTiming ? draft.maxRepeats : 1,
        digestHour: draft.isDailyDigest ? draft.digestHour : 9,
        eventNotificationRulePersons: selected.map(({ id }) => ({ personId: id })),
      }, Boolean(rule));
      onSaved();
    } catch (reason) {
      const key = notificationErrorKey(reason);
      setError(key);
      if (key === '24016' || key === '24017') tabs.setActiveTab('message');
      if (key === '24012') tabs.setActiveTab('timing');
      if (key === '24013' || key === '24014' || key === '6001') tabs.setActiveTab('recipients');
    } finally {
      setIsSaving(false);
    }
  };

  const fieldId = (name: string) => `${titleId}-${name}`;
  const timingNumber = (field: typeof TIMING_FIELDS[number]['field'] | 'digestHour', min?: number, max?: number) => (
    <FormItem key={field} label={t(`notifications.fields.${field}`)} htmlFor={fieldId(field)} asterisk>
      <Input id={fieldId(field)} type="number" step={1} min={min} max={max} required
        value={Number.isNaN(draft[field]) ? '' : draft[field]}
        onChange={(event) => setField(field, (event.target as HTMLInputElement).valueAsNumber)} />
    </FormItem>
  );

  return (
    <Dialog isOpen onClose={onClose} onRequestClose={onClose} width={760} aria={{ labelledby: titleId }}
      contentClassName="my-3 flex h-[min(42rem,calc(100dvh-1.5rem))] flex-col p-4 sm:px-6">
      <h4 id={titleId} className="mb-3 shrink-0 pe-9">{t(rule ? 'notifications.editRule' : 'notifications.addRule')}</h4>
      <form onSubmit={save} onInvalid={tabs.revealInvalidField}
        className="flex min-h-0 flex-1 flex-col [&>[role=tablist]]:flex-wrap">
        <FormTabList state={tabs} labelledBy={titleId} label={(tab) => t(`notifications.tabs.${tab}`)} />
        <FormContainer className="flex min-h-0 flex-1 flex-col">
          <FormTabPanel state={tabs} tab="general">
            <FormSection title={t('notifications.fields.event')}>
              <Input value={definition.title} aria-label={t('notifications.fields.event')} readOnly />
              <FormItem label={t('notifications.fields.channel')} htmlFor={fieldId('channel')}>
                <select id={fieldId('channel')} className="input" value={draft.channel}
                  onChange={(event) => setField('channel', Number(event.target.value) as NotificationChannel)}>
                  {CHANNELS.map((channel) => <option key={channel} value={channel}>{t(`notifications.channels.${channel}`)}</option>)}
                </select>
              </FormItem>
              {definition.scope !== 0 && (
                <FormItem label={t(`notifications.fields.${scopeField}`)} htmlFor={fieldId('scope')}>
                  <select id={fieldId('scope')} className="input" value={scopeValue}
                    disabled={lookup.status !== 'ready'}
                    onChange={(event) => setField(scopeField, event.target.value || null)}>
                    <option value="">{t('notifications.allScopes')}</option>
                    {scopeValue && !lookup.options.some(({ id }) => id === scopeValue) && (
                      <option value={scopeValue}>{t('notifications.existingScope')}</option>
                    )}
                    {lookup.options.map(({ id, title }) => <option key={id} value={id}>{title}</option>)}
                  </select>
                  {lookup.status !== 'ready' && (
                    <p className="mt-1 text-xs text-gray-500">{t(lookup.status === 'loading' ? 'notifications.loading' : 'notifications.scopeUnavailable')}</p>
                  )}
                </FormItem>
              )}
              <label className="flex items-center gap-2 text-sm @sm:col-span-2">
                <input type="checkbox" className="accent-primary" checked={draft.isActive}
                  onChange={(event) => setField('isActive', event.target.checked)} />
                {t('notifications.fields.active')}
              </label>
            </FormSection>
          </FormTabPanel>

          <FormTabPanel state={tabs} tab="recipients">
            <FormSection title={t('notifications.fields.selectedPeople')}>
              {definition.hasEventRecipients && (
                <label className="flex items-center gap-2 text-sm @sm:col-span-2">
                  <input type="checkbox" className="accent-primary" checked={draft.sendToEventRecipients}
                    onChange={(event) => setField('sendToEventRecipients', event.target.checked)} />
                  {definition.eventRecipientsTitle || t('notifications.fields.eventRecipients')}
                </label>
              )}
              <NotificationPersonPicker
                selected={selected.map((person) => ({ ...person, label: person.label || t('notifications.unnamedPerson') }))}
                onChange={setSelected} disabled={isSaving} />
            </FormSection>
          </FormTabPanel>

          <FormTabPanel state={tabs} tab="message">
            <FormSection title={t('notifications.tabs.message')}>
              <NotificationTemplateField id={fieldId('title')} label={t('notifications.fields.titleTemplate')}
                value={draft.titleTemplate} onChange={(value) => setField('titleTemplate', value)} fields={definition.templateFields} />
              <NotificationTemplateField id={fieldId('body')} label={t('notifications.fields.bodyTemplate')}
                value={draft.bodyTemplate} onChange={(value) => setField('bodyTemplate', value)} fields={definition.templateFields} multiline />
            </FormSection>
          </FormTabPanel>

          <FormTabPanel state={tabs} tab="timing">
            <FormSection title={t('notifications.tabs.timing')}>
              {definition.hasTiming && <>
                {definition.timingTargetTitle && <p className="text-sm @sm:col-span-2">{definition.timingTargetTitle}</p>}
                {TIMING_FIELDS.map(({ field, min }) => timingNumber(field, min))}
              </>}
              <label className="flex items-center gap-2 text-sm @sm:col-span-2">
                <input type="checkbox" className="accent-primary" checked={draft.isDailyDigest}
                  onChange={(event) => setField('isDailyDigest', event.target.checked)} />
                {t('notifications.fields.dailyDigest')}
              </label>
              {draft.isDailyDigest && timingNumber('digestHour', 0, 23)}
            </FormSection>
          </FormTabPanel>
        </FormContainer>
        <div className="mt-3 shrink-0 border-t border-gray-200 pt-3 dark:border-gray-700">
          {error && <Alert type="danger" className="mb-3">{t(`notifications.errors.${error}`, { defaultValue: t('notifications.errors.unknown') })}</Alert>}
          <div className="flex justify-end gap-2">
            <Button type="button" disabled={isSaving} onClick={onClose}>{t('common.cancel')}</Button>
            <Button type="submit" variant="solid" loading={isSaving}>{t('notifications.save')}</Button>
          </div>
        </div>
      </form>
    </Dialog>
  );
}
