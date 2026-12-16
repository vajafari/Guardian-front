import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { saveEasyAccessPerson } from '../api/guardianControllerEasyAccessService';
import { getAllAccessLevels } from '../api/guardianControllerAccessLevelService';
import { getAllCalendars } from '../api/calendarService';
import { EasyAccessPersonError, type EasyAccessPersonErrorCode, type EasyAccessPersonFullInfo } from '../types/guardianControllerEasyAccess';
import type { AccessLevelListItem } from '../types/guardianControllerAccessLevel';
import type { CalendarListItem } from '../types/calendar';
import { Alert, Button, Dialog, FormContainer, FormItem, Input } from './ui';
import { DateTimeInput } from './DateInput';
import { PersonPickerField } from './PersonPickerField';
import { apiValueToLocalDateTime, localDateTimeToApi } from '../utils/dateTime';
import { withObjectName } from '../utils/objectTitle';
import { SearchableSelect } from './SearchableSelect';

interface EasyAccessPersonFormDialogProps {
  isOpen: boolean;
  easyAccess: EasyAccessPersonFullInfo | null;
  onClose: () => void;
  onSaved: () => void;
}

export function EasyAccessPersonFormDialog({ isOpen, easyAccess, onClose, onSaved }: EasyAccessPersonFormDialogProps) {
  const { t } = useTranslation();
  const [personId, setPersonId] = useState('');
  const [accessLevelId, setAccessLevelId] = useState('');
  const [calendarId, setCalendarId] = useState('');
  const [startDateTime, setStartDateTime] = useState('');
  const [endDateTime, setEndDateTime] = useState('');
  const [attendanceCount, setAttendanceCount] = useState('');
  const [description, setDescription] = useState('');

  const [accessLevels, setAccessLevels] = useState<AccessLevelListItem[]>([]);
  const [calendars, setCalendars] = useState<CalendarListItem[]>([]);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<EasyAccessPersonErrorCode | null>(null);

  const isEdit = easyAccess !== null;

  const reset = () => {
    setPersonId(easyAccess?.personId ?? '');
    setAccessLevelId(easyAccess?.accessLevelId ?? '');
    setCalendarId(easyAccess?.calendarId ?? '');
    setStartDateTime(apiValueToLocalDateTime(easyAccess?.startDateTime));
    setEndDateTime(apiValueToLocalDateTime(easyAccess?.endDateTime));
    setAttendanceCount(easyAccess?.attendanceCount != null ? String(easyAccess.attendanceCount) : '');
    setDescription(easyAccess?.description ?? '');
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
  }, [isOpen, easyAccess]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      await saveEasyAccessPerson(
        {
          id: easyAccess?.id ?? crypto.randomUUID(),
          personId,
          accessLevelId,
          calendarId: calendarId || null,
          startDateTime: localDateTimeToApi(startDateTime) || null,
          endDateTime: localDateTimeToApi(endDateTime) || null,
          attendanceCount: attendanceCount ? Number(attendanceCount) : null,
          description: description.trim() || null,
        },
        isEdit,
      );
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof EasyAccessPersonError ? err.code : 'unknown');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog isOpen={isOpen} onClose={onClose} onRequestClose={onClose} width={680}>
      <h4 className="mb-4">{isEdit ? withObjectName(t('easyAccessPersons.editTitle'), easyAccess && `${easyAccess.firstName} ${easyAccess.lastName}`) : t('easyAccessPersons.addTitle')}</h4>

      <form onSubmit={handleSubmit}>
        <FormContainer>
          {error && (
            <Alert type="danger" className="mb-4">
              {t(`easyAccessPersons.errors.${error}`)}
            </Alert>
          )}

          <div className="grid grid-cols-2 gap-3">
            <FormItem label={t('easyAccessPersons.fields.person')} htmlFor="easyAccessPersonPerson" className="col-span-2">
              <PersonPickerField id="easyAccessPersonPerson" mode="single" required disabled={isEdit} title={t('easyAccessPersons.fields.person')}
                profileKey="easy-access-person" value={personId ? [personId] : []} onChange={(ids) => setPersonId(ids[0] ?? '')} />
            </FormItem>
            <FormItem label={t('easyAccessPersons.fields.accessLevel')} htmlFor="easyAccessPersonAccessLevel">
              <SearchableSelect
                id="easyAccessPersonAccessLevel"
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
            <FormItem label={t('easyAccessPersons.fields.calendar')} htmlFor="easyAccessPersonCalendar">
              <SearchableSelect
                id="easyAccessPersonCalendar"
                value={calendarId}
                onChange={(value) => setCalendarId(value)}
              >
                <option value="">{t('easyAccessPersons.allHours')}</option>
                {calendars.map((calendar) => (
                  <option key={calendar.id} value={calendar.id}>
                    {calendar.title}
                  </option>
                ))}
              </SearchableSelect>
            </FormItem>
            <FormItem label={t('easyAccessPersons.fields.attendanceCount')} htmlFor="easyAccessPersonAttendanceCount">
              <Input
                id="easyAccessPersonAttendanceCount"
                type="number"
                min={1}
                value={attendanceCount}
                onChange={(event) => setAttendanceCount(event.target.value)}
                placeholder={t('easyAccessPersons.fields.attendanceCountUnlimited')}
              />
            </FormItem>
            <FormItem label={t('easyAccessPersons.fields.startDateTime')} htmlFor="easyAccessPersonStart">
              <DateTimeInput
                id="easyAccessPersonStart"
                value={startDateTime}
                onChange={setStartDateTime}
                placeholder={t('easyAccessPersons.fields.startDateTimeNow')}
              />
            </FormItem>
            <FormItem label={t('easyAccessPersons.fields.endDateTime')} htmlFor="easyAccessPersonEnd">
              <DateTimeInput id="easyAccessPersonEnd" value={endDateTime} onChange={setEndDateTime} />
            </FormItem>
          </div>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">{t('easyAccessPersons.endOrAttendanceHint')}</p>

          <FormItem label={t('easyAccessPersons.fields.description')} htmlFor="easyAccessPersonDescription" className="mt-3">
            <Input id="easyAccessPersonDescription" value={description} onChange={(event) => setDescription(event.target.value)} />
          </FormItem>

          <Button variant="solid" block type="submit" loading={isSubmitting} className="mt-5">
            {isSubmitting ? t('easyAccessPersons.saving') : t('easyAccessPersons.save')}
          </Button>
        </FormContainer>
      </form>
    </Dialog>
  );
}
