import { useId, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlinePlus, HiOutlineRefresh } from 'react-icons/hi';
import { NOTIFICATION_OPT_OUT_ENDPOINTS } from '../api/config';
import { addNotificationOptOut, deleteNotificationOptOuts, type NotificationOptOutGridRow } from '../api/notificationOptOutService';
import { notificationErrorKey } from '../api/notificationService';
import type { NotificationEventDefinition, NotificationRule } from '../api/notificationRuleService';
import { groupNotificationEvents } from '../utils/notificationEvents';
import { ConfirmDialog } from './ConfirmDialog';
import { FormSection } from './FormSection';
import { GridView, type GridViewHandle } from './GridView';
import { NotificationPersonPicker, type NotificationPerson } from './NotificationPersonPicker';
import { Alert, Button, Dialog, FormContainer, FormItem } from './ui';

interface NotificationOptOutPanelProps {
  definitions: NotificationEventDefinition[];
  rules: NotificationRule[];
  canEdit: boolean;
  onRefresh: () => void;
}

function NotificationOptOutForm({ definitions, rules, initialEvent, onClose, onSaved, onStale }: {
  definitions: NotificationEventDefinition[];
  rules: NotificationRule[];
  initialEvent: string;
  onClose: () => void;
  onSaved: () => void;
  onStale: () => void;
}) {
  const { t } = useTranslation();
  const titleId = useId();
  const [event, setEvent] = useState(initialEvent);
  const [selected, setSelected] = useState<NotificationPerson[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string>();
  const groups = groupNotificationEvents(definitions);
  const activeRules = rules.filter((rule) => rule.isActive);
  const enabledEvents = new Set(definitions.filter(({ eventCode }) => {
    const candidates = activeRules.filter((rule) => rule.eventCode === eventCode);
    return candidates.length > 0 && selected.every(({ id }) => candidates.some((rule) =>
      rule.sendToEventRecipients || rule.eventNotificationRulePersons.some(({ personId }) => personId === id),
    ));
  }).map(({ eventCode }) => eventCode));
  const eventAllowed = enabledEvents.has(Number(event));
  const canSubmit = selected.length > 0 && eventAllowed && !isSaving;

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!canSubmit) return;
    setIsSaving(true);
    setError(undefined);
    try {
      await addNotificationOptOut(Number(event), selected.map(({ id }) => id));
      onSaved();
    } catch (reason) {
      const key = notificationErrorKey(reason);
      setError(key);
      if (key === '24018') onStale();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog isOpen onClose={onClose} onRequestClose={onClose} width={640} aria={{ labelledby: titleId }}
      contentClassName="my-3 flex max-h-[calc(100dvh-1.5rem)] flex-col p-4 sm:px-6">
      <h4 id={titleId} className="mb-3 shrink-0 pe-9">{t('notifications.optOutAdd')}</h4>
      <form onSubmit={submit} className="flex min-h-0 flex-col">
        <FormContainer className="min-h-0 space-y-3 overflow-y-auto pe-1">
          <FormSection title={t('notifications.fields.event')}>
            <FormItem label={t('notifications.fields.event')} htmlFor={`${titleId}-event`} asterisk className="@sm:col-span-2">
              <select id={`${titleId}-event`} className="input" value={event} required disabled={isSaving}
                onChange={(e) => setEvent(e.target.value)}>
                <option value="">{t('notifications.chooseEvent')}</option>
                {[...groups].map(([group, entries]) => (
                  <optgroup key={group} label={group}>
                    {entries.map(({ eventCode, title }) => (
                      <option key={eventCode} value={eventCode} disabled={!enabledEvents.has(eventCode)}>{title}</option>
                    ))}
                  </optgroup>
                ))}
              </select>
              {event && !eventAllowed && <p className="mt-2 text-sm text-gray-500">{t('notifications.optOutUnavailable')}</p>}
            </FormItem>
          </FormSection>
          <FormSection title={t('notifications.people')}>
            <NotificationPersonPicker selected={selected} onChange={setSelected} disabled={isSaving} />
          </FormSection>
        </FormContainer>
        <div className="mt-3 shrink-0 border-t border-gray-200 pt-3 dark:border-gray-700">
          {error && <Alert type="danger" className="mb-3">{t(`notifications.errors.${error}`, { defaultValue: t('notifications.errors.unknown') })}</Alert>}
          <div className="flex justify-end gap-2">
            <Button type="button" disabled={isSaving} onClick={onClose}>{t('common.cancel')}</Button>
            <Button type="submit" variant="solid" loading={isSaving} disabled={!canSubmit} aria-disabled={!canSubmit}>
              {t('notifications.optOutAdd')}
            </Button>
          </div>
        </div>
      </form>
    </Dialog>
  );
}

export function NotificationOptOutPanel({ definitions, rules, canEdit, onRefresh }: NotificationOptOutPanelProps) {
  const { t } = useTranslation();
  const filterId = useId();
  const grid = useRef<GridViewHandle>(null);
  const [eventFilter, setEventFilter] = useState('');
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set());
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string>();
  const [confirmError, setConfirmError] = useState<string>();
  const events = new Map(definitions.map((definition) => [definition.eventCode, definition]));

  const remove = async () => {
    if (!selected.size || isSaving) return;
    setIsSaving(true);
    setConfirmError(undefined);
    setError(undefined);
    try {
      await deleteNotificationOptOuts([...selected]);
      setSelected(new Set());
      setIsConfirmOpen(false);
      grid.current?.reload();
    } catch (reason) {
      const key = notificationErrorKey(reason);
      const message = t(`notifications.errors.${key}`, { defaultValue: t('notifications.errors.unknown') });
      if (key === '24019') {
        setSelected(new Set());
        setIsConfirmOpen(false);
        grid.current?.reload();
        setError(message);
      } else setConfirmError(message);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-3">
      {error && <Alert type="danger">{error}</Alert>}
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div className="min-w-0 max-w-full">
          <label htmlFor={filterId} className="mb-1 block text-sm font-medium">{t('notifications.fields.event')}</label>
          <select id={filterId} className="input" value={eventFilter} onChange={(event) => {
            setEventFilter(event.target.value);
            setSelected(new Set());
          }}>
            <option value="">{t('notifications.allEvents')}</option>
            {[...groupNotificationEvents(definitions)].map(([group, entries]) => (
              <optgroup key={group} label={group}>
                {entries.map(({ eventCode, title }) => <option key={eventCode} value={eventCode}>{title}</option>)}
              </optgroup>
            ))}
          </select>
        </div>
        {canEdit && (
          <Button type="button" variant="solid" size="sm" icon={<HiOutlinePlus />}
            onClick={() => { setError(undefined); setIsFormOpen(true); }}>{t('notifications.optOutAdd')}</Button>
        )}
      </div>
      <GridView<NotificationOptOutGridRow>
        ref={grid}
        dataUrl={NOTIFICATION_OPT_OUT_ENDPOINTS.grid}
        rowKey={(row) => row.Id}
        emptyText={t('notifications.optOutEmpty')}
        externalFilters={eventFilter ? [{ propertyName: 'EventCode', operator: 'equal', value: eventFilter }] : []}
        defaultSort={[{ propertyName: 'EventCode', direction: 'asc' }]}
        selection={canEdit ? { mode: 'multiple', selectedKeys: selected, onChange: setSelected } : undefined}
        toolbar={canEdit && selected.size > 0 ? (
          <Button type="button" size="sm" icon={<HiOutlineRefresh />}
            onClick={() => { setConfirmError(undefined); setIsConfirmOpen(true); }}>{t('notifications.optOutRemove')}</Button>
        ) : undefined}
        columns={[
          { propertyName: 'EventCode', header: t('notifications.fields.event'), sortable: true,
            render: (row) => events.get(row.EventCode)?.title ?? String(row.EventCode) },
          { propertyName: 'PersonNumberOnDevice', header: t('notifications.personNumber'), sortable: true, filter: { type: 'number' } },
          { propertyName: 'FirstName', header: t('persons.fields.firstName'), sortable: true, filterOperator: 'like' },
          { propertyName: 'LastName', header: t('persons.fields.lastName'), sortable: true, filterOperator: 'like' },
          { propertyName: 'NationalId', header: t('persons.fields.nationalId'), sortable: true, filterOperator: 'like' },
          { propertyName: 'InsertedAt', header: t('notifications.optOutDate'), sortable: true, dataType: 'dateTime' },
        ]}
      />
      {isFormOpen && canEdit && (
        <NotificationOptOutForm definitions={definitions} rules={rules} initialEvent={eventFilter}
          onClose={() => setIsFormOpen(false)} onSaved={() => { setIsFormOpen(false); grid.current?.reload(); }}
          onStale={onRefresh} />
      )}
      <ConfirmDialog isOpen={isConfirmOpen && canEdit} message={t('notifications.optOutRemoveConfirm', { count: selected.size })}
        confirmText={t('notifications.optOutRemove')} error={confirmError} isConfirming={isSaving}
        onConfirm={() => void remove()} onClose={() => { if (!isSaving) setIsConfirmOpen(false); }} />
    </div>
  );
}
