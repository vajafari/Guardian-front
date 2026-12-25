import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlineTrash } from 'react-icons/hi';
import { getFirstUnusedCalendarTemplateNumber, saveCalendarTemplate } from '../api/calendarTemplateService';
import {
  CalendarTemplateError,
  type CalendarAudience,
  type CalendarPurpose,
  type CalendarTemplateDetailSaveModel,
  type CalendarTemplateErrorCode,
  type CalendarTemplateFullInfo,
  type CalendarUsage,
} from '../types/calendar';
import { hhmmToTimeNumber, timeNumberToHHMM } from '../utils/calendarTime';
import { reservationConflictsText } from '../utils/reservationConflicts';
import { Button, FormItem, Input } from './ui';
import { FormDialogFrame } from './FormDialogFrame';
import { withObjectName } from '../utils/objectTitle';
import { SearchableSelect } from './SearchableSelect';

interface CalendarTemplateFormDialogProps {
  isOpen: boolean;
  calendarTemplate: CalendarTemplateFullInfo | null;
  onClose: () => void;
  onSaved: () => void;
}

// A row's rowKey is only for React; the backend treats an empty-GUID id on update as "new row" and silently drops unknown non-empty ids.
type DetailRow = CalendarTemplateDetailSaveModel & { rowKey: string };

const EMPTY_GUID = '00000000-0000-0000-0000-000000000000';

function createEmptyDetailRow(): DetailRow {
  return { rowKey: crypto.randomUUID(), id: EMPTY_GUID, dayIndex: 0, startTime: 800, endTime: 1700, audience: null, purpose: null };
}

const GENERAL: CalendarUsage = 1;
const SPACE: CalendarUsage = 2;
const AUDIENCE_OPTIONS: CalendarAudience[] = [1, 2, 3];
const PURPOSE_OPTIONS: CalendarPurpose[] = [1, 2];

export function CalendarTemplateFormDialog({ isOpen, calendarTemplate, onClose, onSaved }: CalendarTemplateFormDialogProps) {
  const { t, i18n } = useTranslation();
  const [calendarTemplateNumber, setCalendarTemplateNumber] = useState('');
  const [title, setTitle] = useState('');
  const [dayCount, setDayCount] = useState('7');
  const [calendarUsage, setCalendarUsage] = useState<CalendarUsage>(GENERAL);
  const [details, setDetails] = useState<DetailRow[]>([createEmptyDetailRow()]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<CalendarTemplateErrorCode | null>(null);
  const [conflictText, setConflictText] = useState('');
  // The intervals scroll on their own (the fields above, the «add» button and the save button stay in place); adding one scrolls to it.
  const rowsScrollRef = useRef<HTMLDivElement>(null);
  const [addedRows, setAddedRows] = useState(0);

  const isEdit = calendarTemplate !== null;
  const isSpace = calendarUsage === SPACE;

  const reset = () => {
    setCalendarTemplateNumber(calendarTemplate ? String(calendarTemplate.calendarTemplateNumber) : '');
    setTitle(calendarTemplate?.title ?? '');
    setDayCount(calendarTemplate ? String(calendarTemplate.dayCount) : '7');
    setCalendarUsage(calendarTemplate?.calendarUsage ?? GENERAL);
    setDetails(
      calendarTemplate && calendarTemplate.calendarTemplateDetails.length > 0
        ? calendarTemplate.calendarTemplateDetails.map((row) => ({ ...row, rowKey: row.id }))
        : [createEmptyDetailRow()],
    );
    setError(null);
  };

  useEffect(() => {
    if (isOpen) {
      reset();
      if (!calendarTemplate) {
        getFirstUnusedCalendarTemplateNumber()
          .then((n) => setCalendarTemplateNumber(String(n)))
          .catch(() => {
            // Non-critical — the field stays empty and editable if this fails.
          });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  useEffect(() => {
    if (addedRows > 0) rowsScrollRef.current?.scrollTo({ top: rowsScrollRef.current.scrollHeight });
  }, [addedRows]);

  const updateDetailRow = (id: string, patch: Partial<CalendarTemplateDetailSaveModel>) => {
    setDetails((rows) => rows.map((row) => (row.rowKey === id ? { ...row, ...patch } : row)));
  };
  const addDetailRow = () => {
    setDetails((rows) => [...rows, createEmptyDetailRow()]);
    setAddedRows((count) => count + 1);
  };
  const removeDetailRow = (id: string) => setDetails((rows) => rows.filter((row) => row.rowKey !== id));

  const handleUsageChange = (newUsage: CalendarUsage) => {
    setCalendarUsage(newUsage);
    if (newUsage === GENERAL) {
      setDetails((rows) => rows.map((row) => ({ ...row, audience: null, purpose: null })));
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setConflictText('');
    setIsSubmitting(true);

    try {
      await saveCalendarTemplate({
        id: calendarTemplate?.id ?? crypto.randomUUID(),
        calendarTemplateNumber: Number(calendarTemplateNumber),
        title,
        dayCount: Number(dayCount),
        calendarUsage,
        calendarTemplateDetails: details.map((row) => ({ id: row.id, dayIndex: row.dayIndex, startTime: row.startTime, endTime: row.endTime, audience: row.audience, purpose: row.purpose })),
      });
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof CalendarTemplateError ? err.code : 'unknown');
      setConflictText(err instanceof CalendarTemplateError ? reservationConflictsText(err.conflicts, t, i18n.resolvedLanguage) : '');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <FormDialogFrame isOpen={isOpen} onClose={onClose} width={860}
      title={isEdit ? withObjectName(t('calendarTemplates.editTitle'), calendarTemplate?.title) : t('calendarTemplates.addTitle')}
      onSubmit={handleSubmit}
      error={error ? <>{t(`calendarTemplates.errors.${error}`)}{conflictText && <div className="mt-1 text-xs">{conflictText}</div>}</> : null}
      submitLabel={isSubmitting ? t('calendarTemplates.saving') : t('calendarTemplates.save')} isSubmitting={isSubmitting}
      bodyScrolls={false}>
          <div className="grid shrink-0 grid-cols-4 gap-3">
            <FormItem label={t('calendarTemplates.fields.calendarTemplateNumber')} htmlFor="calendarTemplateNumber">
              <Input
                id="calendarTemplateNumber"
                type="number"
                value={calendarTemplateNumber}
                onChange={(event) => setCalendarTemplateNumber(event.target.value)}
                disabled={isEdit}
                required
              />
            </FormItem>
            <FormItem label={t('calendarTemplates.fields.title')} htmlFor="calendarTemplateTitle">
              <Input id="calendarTemplateTitle" value={title} onChange={(event) => setTitle(event.target.value)} required />
            </FormItem>
            <FormItem label={t('calendarTemplates.fields.dayCount')} htmlFor="calendarTemplateDayCount">
              <Input
                id="calendarTemplateDayCount"
                type="number"
                min={1}
                max={60}
                value={dayCount}
                onChange={(event) => setDayCount(event.target.value)}
                required
              />
            </FormItem>
            <FormItem label={t('calendarTemplates.fields.calendarUsage')} htmlFor="calendarTemplateUsage">
              <SearchableSelect
                id="calendarTemplateUsage"
                value={calendarUsage}
                onChange={(nextValue) => handleUsageChange(Number(nextValue) as CalendarUsage)}
                disabled={isEdit} allowEmpty={false}>
                <option value={GENERAL}>{t('calendarTemplates.usages.1')}</option>
                <option value={SPACE}>{t('calendarTemplates.usages.2')}</option>
              </SearchableSelect>
            </FormItem>
          </div>

          <div className="flex min-h-0 flex-1 flex-col">
            <div ref={rowsScrollRef} className="min-h-0 flex-1 overflow-auto">
              <table className="w-full text-sm">
                <thead className="sticky top-0 z-10">
                  <tr className="border-b border-gray-200 dark:border-gray-700 text-start">
                    <th className="py-2 px-2 text-start font-semibold text-gray-500 dark:text-gray-400 bg-white dark:bg-gray-800 shadow-[inset_0_-1px_0_0] shadow-gray-200 dark:shadow-gray-700">
                      {t('calendarTemplates.fields.dayIndex')}
                    </th>
                    <th className="py-2 px-2 text-start font-semibold text-gray-500 dark:text-gray-400 bg-white dark:bg-gray-800 shadow-[inset_0_-1px_0_0] shadow-gray-200 dark:shadow-gray-700">
                      {t('calendarTemplates.fields.startTime')}
                    </th>
                    <th className="py-2 px-2 text-start font-semibold text-gray-500 dark:text-gray-400 bg-white dark:bg-gray-800 shadow-[inset_0_-1px_0_0] shadow-gray-200 dark:shadow-gray-700">
                      {t('calendarTemplates.fields.endTime')}
                    </th>
                    {isSpace && (
                      <>
                        <th className="py-2 px-2 text-start font-semibold text-gray-500 dark:text-gray-400 bg-white dark:bg-gray-800 shadow-[inset_0_-1px_0_0] shadow-gray-200 dark:shadow-gray-700">
                          {t('calendarTemplates.fields.audience')}
                        </th>
                        <th className="py-2 px-2 text-start font-semibold text-gray-500 dark:text-gray-400 bg-white dark:bg-gray-800 shadow-[inset_0_-1px_0_0] shadow-gray-200 dark:shadow-gray-700">
                          {t('calendarTemplates.fields.purpose')}
                        </th>
                      </>
                    )}
                    <th className="py-2 px-2 w-10 bg-white dark:bg-gray-800 shadow-[inset_0_-1px_0_0] shadow-gray-200 dark:shadow-gray-700" />
                  </tr>
                </thead>
                <tbody>
                  {details.map((row) => (
                    <tr key={row.rowKey} className="border-b border-gray-100 dark:border-gray-800 last:border-0">
                      <td className="py-1 px-2">
                        <Input
                          type="number"
                          min={0}
                          max={Number(dayCount) - 1 || 0}
                          value={row.dayIndex}
                          onChange={(event) => updateDetailRow(row.rowKey, { dayIndex: Number(event.target.value) })}
                          required
                        />
                      </td>
                      <td className="py-1 px-2">
                        <Input
                          type="time"
                          value={timeNumberToHHMM(row.startTime)}
                          onChange={(event) => updateDetailRow(row.rowKey, { startTime: hhmmToTimeNumber(event.target.value) })}
                          required
                        />
                      </td>
                      <td className="py-1 px-2">
                        <Input
                          type="time"
                          value={timeNumberToHHMM(row.endTime)}
                          onChange={(event) => updateDetailRow(row.rowKey, { endTime: hhmmToTimeNumber(event.target.value) })}
                          required
                        />
                      </td>
                      {isSpace && (
                        <>
                          <td className="py-1 px-2">
                            <SearchableSelect
                              value={row.audience ?? ''}
                              onChange={(nextValue) => updateDetailRow(row.rowKey, { audience: nextValue ? (Number(nextValue) as CalendarAudience) : null })
                              }
                              required allowEmpty>
                              <option value="">—</option>
                              {AUDIENCE_OPTIONS.map((value) => (
                                <option key={value} value={value}>
                                  {t(`calendarTemplates.audiences.${value}`)}
                                </option>
                              ))}
                            </SearchableSelect>
                          </td>
                          <td className="py-1 px-2">
                            <SearchableSelect
                              value={row.purpose ?? ''}
                              onChange={(nextValue) => updateDetailRow(row.rowKey, { purpose: nextValue ? (Number(nextValue) as CalendarPurpose) : null })
                              }
                              required allowEmpty>
                              <option value="">—</option>
                              {PURPOSE_OPTIONS.map((value) => (
                                <option key={value} value={value}>
                                  {t(`calendarTemplates.purposes.${value}`)}
                                </option>
                              ))}
                            </SearchableSelect>
                          </td>
                        </>
                      )}
                      <td className="py-1 px-2">
                        <Button type="button" variant="plain" size="xs" icon={<HiOutlineTrash />} onClick={() => removeDetailRow(row.rowKey)} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="shrink-0 pt-2">
              <Button type="button" size="sm" onClick={addDetailRow}>
                {t('calendarTemplates.addRow')}
              </Button>
            </div>
          </div>
    </FormDialogFrame>
  );
}
