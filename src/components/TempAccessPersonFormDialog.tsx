import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { saveTempAccessPerson } from '../api/guardianControllerTempAccessService';
import { getAllAccessLevels } from '../api/guardianControllerAccessLevelService';
import { getAllCalendars } from '../api/calendarService';
import { TempAccessPersonError, type TempAccessPersonErrorCode, type TempAccessPersonFullInfo } from '../types/guardianControllerTempAccess';
import type { AccessLevelListItem } from '../types/guardianControllerAccessLevel';
import type { CalendarListItem } from '../types/calendar';
import type { CountingIoType } from '../types/countingDoor';
import { FormItem, Input } from './ui';
import { CountingDoorsField, CountingIoTypeField } from './CountingDoorFields';
import { DateTimeInput } from './DateInput';
import { FormDialogFrame } from './FormDialogFrame';
import { FormSection } from './FormSection';
import { PersonPickerField } from './PersonPickerField';
import { useAccessLevelDoors } from '../hooks/useAccessLevelDoors';
import { countingDoorIdsOfLevel } from '../utils/countingDoors';
import { apiValueToLocalDateTime, localDateTimeToApi } from '../utils/dateTime';
import { withObjectName } from '../utils/objectTitle';
import { SearchableSelect } from './SearchableSelect';

interface TempAccessPersonFormDialogProps {
  isOpen: boolean;
  tempAccess: TempAccessPersonFullInfo | null;
  onClose: () => void;
  onSaved: () => void;
}

export function TempAccessPersonFormDialog({ isOpen, tempAccess, onClose, onSaved }: TempAccessPersonFormDialogProps) {
  const { t } = useTranslation();
  const [personId, setPersonId] = useState('');
  const [accessLevelId, setAccessLevelId] = useState('');
  const [calendarId, setCalendarId] = useState('');
  const [startDateTime, setStartDateTime] = useState('');
  const [endDateTime, setEndDateTime] = useState('');
  const [attendanceCount, setAttendanceCount] = useState('');
  const [countingIoType, setCountingIoType] = useState<CountingIoType>(1);
  const [countingDoorIds, setCountingDoorIds] = useState<string[]>([]);
  const [description, setDescription] = useState('');

  const [accessLevels, setAccessLevels] = useState<AccessLevelListItem[]>([]);
  const [calendars, setCalendars] = useState<CalendarListItem[]>([]);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<TempAccessPersonErrorCode | null>(null);

  const isEdit = tempAccess !== null;

  const reset = () => {
    setPersonId(tempAccess?.personId ?? '');
    setAccessLevelId(tempAccess?.accessLevelId ?? '');
    setCalendarId(tempAccess?.calendarId ?? '');
    setStartDateTime(apiValueToLocalDateTime(tempAccess?.startDateTime));
    setEndDateTime(apiValueToLocalDateTime(tempAccess?.endDateTime));
    setAttendanceCount(tempAccess?.attendanceCount != null ? String(tempAccess.attendanceCount) : '');
    setCountingIoType(tempAccess?.countingIoType ?? 1);
    setCountingDoorIds((tempAccess?.countingDoorsFullInfo ?? []).map((door) => door.doorId));
    setDescription(tempAccess?.description ?? '');
    setError(null);
  };

  useEffect(() => {
    if (isOpen) {
      reset();
      Promise.all([getAllAccessLevels(), getAllCalendars()]).then(
        ([accessLevelsResult, calendarsResult]) => {
          setAccessLevels(accessLevelsResult);
          setCalendars(calendarsResult);
        },
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, tempAccess]);

  // The counting fields belong to a count: without one no door is read and none is sent.
  const hasCount = attendanceCount !== '';
  const levelDoors = useAccessLevelDoors(isOpen && hasCount ? accessLevelId : '');
  const areDoorsLoading = levelDoors.doors === null && !levelDoors.failed;
  // A new count on a level with one door has nothing to choose. A saved count keeps its own doors (the user may not see all of them).
  const isSavedCount = tempAccess?.attendanceCount != null && tempAccess.accessLevelId === accessLevelId;
  const onlyDoor = !isSavedCount && levelDoors.doors?.length === 1 ? levelDoors.doors[0] : null;
  const selectedDoorIds = onlyDoor ? [onlyDoor.doorId] : countingDoorIdsOfLevel(countingDoorIds, levelDoors.doors);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (areDoorsLoading) return;
    setError(null);
    setIsSubmitting(true);

    try {
      await saveTempAccessPerson(
        {
          id: tempAccess?.id ?? crypto.randomUUID(),
          personId,
          accessLevelId,
          calendarId: calendarId || null,
          startDateTime: localDateTimeToApi(startDateTime) || null,
          endDateTime: localDateTimeToApi(endDateTime) || null,
          attendanceCount: hasCount ? Number(attendanceCount) : null,
          countingIoType,
          countingDoors: selectedDoorIds.map((doorId) => ({ doorId })),
          description: description.trim() || null,
        },
        isEdit,
      );
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof TempAccessPersonError ? err.code : 'unknown');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <FormDialogFrame isOpen={isOpen} onClose={onClose} width={720} onSubmit={handleSubmit}
      title={isEdit ? withObjectName(t('tempAccessPersons.editTitle'), tempAccess && `${tempAccess.firstName} ${tempAccess.lastName}`) : t('tempAccessPersons.addTitle')}
      error={error ? t(`tempAccessPersons.errors.${error}`) : null}
      submitLabel={isSubmitting ? t('tempAccessPersons.saving') : t('tempAccessPersons.save')} isSubmitting={isSubmitting} submitDisabled={areDoorsLoading}>
      <FormSection title={t('tempAccessPersons.formSections.access')}>
        <FormItem label={t('tempAccessPersons.fields.person')} htmlFor="tempAccessPersonPerson" className="@sm:col-span-2">
          <PersonPickerField id="tempAccessPersonPerson" mode="single" required disabled={isEdit} title={t('tempAccessPersons.fields.person')}
            profileKey="temp-access-person" value={personId ? [personId] : []} onChange={(ids) => setPersonId(ids[0] ?? '')} />
        </FormItem>
        <FormItem label={t('tempAccessPersons.fields.accessLevel')} htmlFor="tempAccessPersonAccessLevel">
          <SearchableSelect
            id="tempAccessPersonAccessLevel"
            value={accessLevelId}
            onChange={(value) => setAccessLevelId(value)}
            required
          >
            <option value="">—</option>
            {accessLevels.map((level) => (
              <option key={level.id} value={level.id}>
                {level.title}
              </option>
            ))}
          </SearchableSelect>
        </FormItem>
        <FormItem label={t('tempAccessPersons.fields.calendar')} htmlFor="tempAccessPersonCalendar">
          <SearchableSelect
            id="tempAccessPersonCalendar"
            value={calendarId}
            onChange={(value) => setCalendarId(value)}
          >
            <option value="">{t('tempAccessPersons.allHours')}</option>
            {calendars.map((calendar) => (
              <option key={calendar.id} value={calendar.id}>
                {calendar.title}
              </option>
            ))}
          </SearchableSelect>
        </FormItem>
        <FormItem label={t('tempAccessPersons.fields.description')} htmlFor="tempAccessPersonDescription" className="@sm:col-span-2">
          <Input id="tempAccessPersonDescription" value={description} onChange={(event) => setDescription(event.target.value)} />
        </FormItem>
      </FormSection>

      <FormSection title={t('tempAccessPersons.formSections.validity')}>
        <FormItem label={t('tempAccessPersons.fields.startDateTime')} htmlFor="tempAccessPersonStart">
          <DateTimeInput
            id="tempAccessPersonStart"
            value={startDateTime}
            onChange={setStartDateTime}
            placeholder={t('tempAccessPersons.fields.startDateTimeNow')}
          />
        </FormItem>
        <FormItem label={t('tempAccessPersons.fields.endDateTime')} htmlFor="tempAccessPersonEnd">
          <DateTimeInput id="tempAccessPersonEnd" value={endDateTime} onChange={setEndDateTime} />
        </FormItem>
        <p className="text-xs text-gray-500 dark:text-gray-400 @sm:col-span-2">{t('tempAccessPersons.endOrAttendanceHint')}</p>
      </FormSection>

      <FormSection title={t('tempAccessPersons.formSections.count')}>
        <FormItem label={t('tempAccessPersons.fields.attendanceCount')} htmlFor="tempAccessPersonAttendanceCount">
          <Input
            id="tempAccessPersonAttendanceCount"
            type="number"
            min={1}
            value={attendanceCount}
            onChange={(event) => setAttendanceCount(event.target.value)}
            placeholder={t('tempAccessPersons.fields.attendanceCountUnlimited')}
          />
        </FormItem>
        {hasCount && (
          <>
            <CountingIoTypeField id="tempAccessPersonCountingIoType" value={countingIoType} onChange={setCountingIoType} />
            <CountingDoorsField id="tempAccessPersonCountingDoors" accessLevelId={accessLevelId} levelDoors={levelDoors}
              savedDoors={tempAccess?.countingDoorsFullInfo ?? []} selectedIds={selectedDoorIds} onChange={setCountingDoorIds}
              countingIoType={countingIoType} disabled={onlyDoor !== null} />
          </>
        )}
      </FormSection>
    </FormDialogFrame>
  );
}
