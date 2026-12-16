import { useEffect, useState, type FormEvent } from 'react';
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
import { Alert, Button, Dialog, FormContainer, FormItem, Input } from './ui';
import { DateInput } from './DateInput';
import { withObjectName } from '../utils/objectTitle';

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

  const handleBuildingSpaceChange = (newSpaceId: string) => {
    setBuildingSpaceId(newSpaceId);
    setCalendarTemplateId('');
    setDetails((rows) => rows.map((row) => ({ ...row, audience: null, purpose: null })));
  };

  const updateDetailRow = (id: string, patch: Partial<CalendarDetailSaveModel>) => {
    setDetails((rows) => rows.map((row) => (row.rowKey === id ? { ...row, ...patch } : row)));
  };
  const addDetailRow = () => setDetails((rows) => [...rows, createEmptyDetailRow()]);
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
    <Dialog isOpen={isOpen} onClose={onClose} onRequestClose={onClose} width={900}>
      <h4 className="mb-4">{isEdit ? withObjectName(t('calendars.editTitle'), calendar?.title) : t('calendars.addTitle')}</h4>

      <form onSubmit={handleSubmit}>
        <FormContainer>
          {error && (
            <Alert type="danger" className="mb-4">
              {t(`calendars.errors.${error}`)}
              {conflictText && <div className="mt-1 text-xs">{conflictText}</div>}
            </Alert>
          )}

          <div className="grid grid-cols-4 gap-3">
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
              <select
                id="calendarType"
                className="input"
                value={calendarType}
                onChange={(event) => setCalendarType(Number(event.target.value) as CalendarType)}
              >
                <option value={SPECIFIC}>{t('calendars.types.1')}</option>
                <option value={TEMPLATE}>{t('calendars.types.2')}</option>
              </select>
            </FormItem>
            <FormItem label={t('calendars.fields.buildingSpace')} htmlFor="calendarBuildingSpace">
              <select
                id="calendarBuildingSpace"
                className="input"
                value={buildingSpaceId}
                onChange={(event) => handleBuildingSpaceChange(event.target.value)}
                disabled={isEdit}
              >
                <option value="">{t('calendars.generalCalendarOption')}</option>
                {spaces.map((space) => (
                  <option key={space.id} value={space.id}>
                    {space.title}
                  </option>
                ))}
              </select>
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
                <select
                  id="calendarTemplateId"
                  className="input"
                  value={calendarTemplateId}
                  onChange={(event) => setCalendarTemplateId(event.target.value)}
                  required
                >
                  <option value="">—</option>
                  {matchingTemplates.map((tpl) => (
                    <option key={tpl.id} value={tpl.id}>
                      {tpl.title}
                    </option>
                  ))}
                </select>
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
            <div className="mt-4">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-gray-200 dark:border-gray-700 text-start">
                      <th className="py-2 px-2 text-start font-semibold text-gray-500 dark:text-gray-400">{t('calendars.fields.date')}</th>
                      <th className="py-2 px-2 text-start font-semibold text-gray-500 dark:text-gray-400">{t('calendars.fields.startTime')}</th>
                      <th className="py-2 px-2 text-start font-semibold text-gray-500 dark:text-gray-400">{t('calendars.fields.endTime')}</th>
                      {isSpaceCalendar && (
                        <>
                          <th className="py-2 px-2 text-start font-semibold text-gray-500 dark:text-gray-400">{t('calendars.fields.audience')}</th>
                          <th className="py-2 px-2 text-start font-semibold text-gray-500 dark:text-gray-400">{t('calendars.fields.purpose')}</th>
                        </>
                      )}
                      <th className="py-2 px-2 w-10" />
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
                              <select
                                className="input"
                                value={row.audience ?? ''}
                                onChange={(event) =>
                                  updateDetailRow(row.rowKey, {
                                    audience: event.target.value ? (Number(event.target.value) as CalendarAudience) : null,
                                  })
                                }
                                required
                              >
                                <option value="">—</option>
                                {AUDIENCE_OPTIONS.map((value) => (
                                  <option key={value} value={value}>
                                    {t(`calendars.audiences.${value}`)}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="py-1 px-2">
                              <select
                                className="input"
                                value={row.purpose ?? ''}
                                onChange={(event) =>
                                  updateDetailRow(row.rowKey, {
                                    purpose: event.target.value ? (Number(event.target.value) as CalendarPurpose) : null,
                                  })
                                }
                                required
                              >
                                <option value="">—</option>
                                {PURPOSE_OPTIONS.map((value) => (
                                  <option key={value} value={value}>
                                    {t(`calendars.purposes.${value}`)}
                                  </option>
                                ))}
                              </select>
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
              <Button type="button" size="sm" className="mt-2" onClick={addDetailRow}>
                {t('calendars.addRow')}
              </Button>
            </div>
          )}

          <Button variant="solid" block type="submit" loading={isSubmitting} className="mt-5">
            {isSubmitting ? t('calendars.saving') : t('calendars.save')}
          </Button>
        </FormContainer>
      </form>
    </Dialog>
  );
}
