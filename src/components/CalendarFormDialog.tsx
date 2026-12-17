import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlineTrash } from 'react-icons/hi';
import { getFirstUnusedCalendarNumber, saveCalendar } from '../api/calendarService';
import { getAllCalendarTemplates } from '../api/calendarTemplateService';
import { searchBuildingSpaces } from '../api/buildingSpaceService';
import {
  CalendarError,
  type CalendarAudience,
  type CalendarDetailSaveModel,
  type CalendarErrorCode,
  type CalendarFullInfo,
  type CalendarPurpose,
  type CalendarTemplateFullInfo,
  type CalendarType,
} from '../types/calendar';
import type { BuildingSpace } from '../types/buildingSpace';
import { hhmmToTimeNumber, timeNumberToHHMM } from '../utils/calendarTime';
import { reservationConflictsText } from '../utils/reservationConflicts';
import { Button, FormItem, Input } from './ui';
import { FormDialogFrame } from './FormDialogFrame';
import { DateInput } from './DateInput';
import { withObjectName } from '../utils/objectTitle';
import { SearchableSelect } from './SearchableSelect';

interface CalendarFormDialogProps {
  isOpen: boolean;
  calendar: CalendarFullInfo | null;
  onClose: () => void;
  onSaved: () => void;
}

// A row's rowKey is only for React; the backend treats an empty-GUID id on update as "new row" and silently drops unknown non-empty ids.
type DetailRow = CalendarDetailSaveModel & { rowKey: string };

const EMPTY_GUID = '00000000-0000-0000-0000-000000000000';

function createEmptyDetailRow(): DetailRow {
  return { rowKey: crypto.randomUUID(), id: EMPTY_GUID, date: '', startTime: 800, endTime: 1700, audience: null, purpose: null };
}

const SPECIFIC: CalendarType = 1;
const TEMPLATE: CalendarType = 2;
const SHARED_SPACE_NATURE = 2;
const AUDIENCE_OPTIONS: CalendarAudience[] = [1, 2, 3];
const PURPOSE_OPTIONS: CalendarPurpose[] = [1, 2];

export function CalendarFormDialog({ isOpen, calendar, onClose, onSaved }: CalendarFormDialogProps) {
  const { t, i18n } = useTranslation();
  const [calendarNumber, setCalendarNumber] = useState('');
  const [title, setTitle] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [calendarType, setCalendarType] = useState<CalendarType>(SPECIFIC);
  const [calendarTemplateId, setCalendarTemplateId] = useState('');
  const [cycleStartDate, setCycleStartDate] = useState('');
  const [buildingSpaceId, setBuildingSpaceId] = useState('');
  const [details, setDetails] = useState<DetailRow[]>([createEmptyDetailRow()]);

  const [templates, setTemplates] = useState<CalendarTemplateFullInfo[]>([]);
  const [spaces, setSpaces] = useState<BuildingSpace[]>([]);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<CalendarErrorCode | null>(null);
  const [conflictText, setConflictText] = useState('');
  // The rows scroll on their own (the fields above, the «add» button and the save button stay in place); adding one scrolls to it.
  const rowsScrollRef = useRef<HTMLDivElement>(null);
  const [addedRows, setAddedRows] = useState(0);

  const isEdit = calendar !== null;
  const isSpaceCalendar = Boolean(buildingSpaceId);
  const matchingTemplates = templates.filter((tpl) => tpl.calendarUsage === (isSpaceCalendar ? 2 : 1));

  const reset = () => {
    setCalendarNumber(calendar ? String(calendar.calendarNumber) : '');
    setTitle(calendar?.title ?? '');
    setIsActive(calendar?.isActive ?? true);
    setCalendarType(calendar?.calendarType ?? SPECIFIC);
    setCalendarTemplateId(calendar?.calendarTemplateId ?? '');
    setCycleStartDate(calendar?.cycleStartDate ?? '');
    setBuildingSpaceId(calendar?.buildingSpaceId ?? '');
    setDetails(
      calendar && calendar.calendarDetails.length > 0
        ? calendar.calendarDetails.map((row) => ({ ...row, rowKey: row.id }))
        : [createEmptyDetailRow()],
    );
    setError(null);
  };

  useEffect(() => {
    if (isOpen) {
      reset();
      Promise.all([getAllCalendarTemplates(), searchBuildingSpaces({ spaceNatures: [SHARED_SPACE_NATURE] })]).then(
        ([templatesResult, spacesResult]) => {
          setTemplates(templatesResult);
          setSpaces(spacesResult);
        },
      );
      if (!calendar) {
        getFirstUnusedCalendarNumber()
          .then((n) => setCalendarNumber(String(n)))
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

  const handleBuildingSpaceChange = (newSpaceId: string) => {
    setBuildingSpaceId(newSpaceId);
    setCalendarTemplateId('');
    setDetails((rows) => rows.map((row) => ({ ...row, audience: null, purpose: null })));
  };

  const updateDetailRow = (id: string, patch: Partial<CalendarDetailSaveModel>) => {
    setDetails((rows) => rows.map((row) => (row.rowKey === id ? { ...row, ...patch } : row)));
  };
  const addDetailRow = () => {
    setDetails((rows) => [...rows, createEmptyDetailRow()]);
    setAddedRows((count) => count + 1);
  };
  const removeDetailRow = (id: string) => setDetails((rows) => rows.filter((row) => row.rowKey !== id));

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setConflictText('');
    setIsSubmitting(true);

    try {
      await saveCalendar(
        {
          id: calendar?.id ?? crypto.randomUUID(),
          calendarNumber: Number(calendarNumber),
          title,
          isActive,
          calendarType,
          calendarTemplateId: calendarType === TEMPLATE ? calendarTemplateId || null : null,
          cycleStartDate: calendarType === TEMPLATE ? cycleStartDate || null : null,
          buildingSpaceId: buildingSpaceId || null,
          calendarDetails:
            calendarType === SPECIFIC
              ? details.map((row) => ({ id: row.id, date: row.date, startTime: row.startTime, endTime: row.endTime, audience: row.audience, purpose: row.purpose }))
              : [],
        },
        isEdit,
      );
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof CalendarError ? err.code : 'unknown');
      setConflictText(err instanceof CalendarError ? reservationConflictsText(err.conflicts, t, i18n.resolvedLanguage) : '');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <FormDialogFrame isOpen={isOpen} onClose={onClose} width={900}
      title={isEdit ? withObjectName(t('calendars.editTitle'), calendar?.title) : t('calendars.addTitle')}
      onSubmit={handleSubmit}
      error={error ? <>{t(`calendars.errors.${error}`)}{conflictText && <div className="mt-1 text-xs">{conflictText}</div>}</> : null}
      submitLabel={isSubmitting ? t('calendars.saving') : t('calendars.save')} isSubmitting={isSubmitting}
      bodyScrolls={false}>
          <div className="grid shrink-0 grid-cols-4 gap-3">
            <FormItem label={t('calendars.fields.calendarNumber')} htmlFor="calendarNumber">
              <Input
                id="calendarNumber"
                type="number"
                value={calendarNumber}
                onChange={(event) => setCalendarNumber(event.target.value)}
                disabled={isEdit}
                required
              />
            </FormItem>
            <FormItem label={t('calendars.fields.title')} htmlFor="calendarTitle">
              <Input id="calendarTitle" value={title} onChange={(event) => setTitle(event.target.value)} required />
            </FormItem>
            <FormItem label={t('calendars.fields.calendarType')} htmlFor="calendarType">
              <SearchableSelect
                id="calendarType"
                value={calendarType}
                onChange={(nextValue) => setCalendarType(Number(nextValue) as CalendarType)} allowEmpty={false}>
                <option value={SPECIFIC}>{t('calendars.types.1')}</option>
                <option value={TEMPLATE}>{t('calendars.types.2')}</option>
              </SearchableSelect>
            </FormItem>
            <FormItem label={t('calendars.fields.buildingSpace')} htmlFor="calendarBuildingSpace">
              <SearchableSelect
                id="calendarBuildingSpace"
                value={buildingSpaceId}
                onChange={(value) => handleBuildingSpaceChange(value)}
                disabled={isEdit}
              >
                <option value="">{t('calendars.generalCalendarOption')}</option>
                {spaces.map((space) => (
                  <option key={space.id} value={space.id}>
                    {space.title}
                  </option>
                ))}
              </SearchableSelect>
            </FormItem>
          </div>

          <div className="flex items-center gap-2 mt-3">
            <input id="calendarIsActive" type="checkbox" checked={isActive} onChange={(event) => setIsActive(event.target.checked)} />
            <label htmlFor="calendarIsActive" className="text-sm text-gray-600 dark:text-gray-300 select-none">
              {t('calendars.fields.isActive')}
            </label>
          </div>

          {calendarType === TEMPLATE ? (
            <div className="grid grid-cols-2 gap-3 mt-3">
              <FormItem label={t('calendars.fields.calendarTemplate')} htmlFor="calendarTemplateId">
                <SearchableSelect
                  id="calendarTemplateId"
                  value={calendarTemplateId}
                  onChange={(value) => setCalendarTemplateId(value)}
                  required
                >
                  <option value="">—</option>
                  {matchingTemplates.map((tpl) => (
                    <option key={tpl.id} value={tpl.id}>
                      {tpl.title}
                    </option>
                  ))}
                </SearchableSelect>
              </FormItem>
              <FormItem label={t('calendars.fields.cycleStartDate')} htmlFor="calendarCycleStartDate">
                <DateInput
                  id="calendarCycleStartDate"
                  value={cycleStartDate}
                  onChange={setCycleStartDate}
                  required
                />
              </FormItem>
            </div>
          ) : (
            <div className="flex min-h-0 flex-1 flex-col">
              <div ref={rowsScrollRef} className="min-h-0 flex-1 overflow-auto">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 z-10">
                    <tr className="border-b border-gray-200 dark:border-gray-700 text-start">
                      <th className="py-2 px-2 text-start font-semibold text-gray-500 dark:text-gray-400 bg-white dark:bg-gray-800 shadow-[inset_0_-1px_0_0] shadow-gray-200 dark:shadow-gray-700">{t('calendars.fields.date')}</th>
                      <th className="py-2 px-2 text-start font-semibold text-gray-500 dark:text-gray-400 bg-white dark:bg-gray-800 shadow-[inset_0_-1px_0_0] shadow-gray-200 dark:shadow-gray-700">{t('calendars.fields.startTime')}</th>
                      <th className="py-2 px-2 text-start font-semibold text-gray-500 dark:text-gray-400 bg-white dark:bg-gray-800 shadow-[inset_0_-1px_0_0] shadow-gray-200 dark:shadow-gray-700">{t('calendars.fields.endTime')}</th>
                      {isSpaceCalendar && (
                        <>
                          <th className="py-2 px-2 text-start font-semibold text-gray-500 dark:text-gray-400 bg-white dark:bg-gray-800 shadow-[inset_0_-1px_0_0] shadow-gray-200 dark:shadow-gray-700">{t('calendars.fields.audience')}</th>
                          <th className="py-2 px-2 text-start font-semibold text-gray-500 dark:text-gray-400 bg-white dark:bg-gray-800 shadow-[inset_0_-1px_0_0] shadow-gray-200 dark:shadow-gray-700">{t('calendars.fields.purpose')}</th>
                        </>
                      )}
                      <th className="py-2 px-2 w-10 bg-white dark:bg-gray-800 shadow-[inset_0_-1px_0_0] shadow-gray-200 dark:shadow-gray-700" />
                    </tr>
                  </thead>
                  <tbody>
                    {details.map((row) => (
                      <tr key={row.rowKey} className="border-b border-gray-100 dark:border-gray-800 last:border-0">
                        <td className="py-1 px-2">
                          <DateInput value={row.date} onChange={(next) => updateDetailRow(row.rowKey, { date: next })} required />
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
                        {isSpaceCalendar && (
                          <>
                            <td className="py-1 px-2">
                              <SearchableSelect
                                value={row.audience ?? ''}
                                onChange={(nextValue) => updateDetailRow(row.rowKey, {
                                    audience: nextValue ? (Number(nextValue) as CalendarAudience) : null,
                                  })
                                }
                                required allowEmpty>
                                <option value="">—</option>
                                {AUDIENCE_OPTIONS.map((value) => (
                                  <option key={value} value={value}>
                                    {t(`calendars.audiences.${value}`)}
                                  </option>
                                ))}
                              </SearchableSelect>
                            </td>
                            <td className="py-1 px-2">
                              <SearchableSelect
                                value={row.purpose ?? ''}
                                onChange={(nextValue) => updateDetailRow(row.rowKey, {
                                    purpose: nextValue ? (Number(nextValue) as CalendarPurpose) : null,
                                  })
                                }
                                required allowEmpty>
                                <option value="">—</option>
                                {PURPOSE_OPTIONS.map((value) => (
                                  <option key={value} value={value}>
                                    {t(`calendars.purposes.${value}`)}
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
                  {t('calendars.addRow')}
                </Button>
              </div>
            </div>
          )}
    </FormDialogFrame>
  );
}
