import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { saveEasyAccessPerson } from '../api/guardianControllerEasyAccessService';
import { getAllAccessLevels } from '../api/guardianControllerAccessLevelService';
import { getAllCalendars } from '../api/calendarService';
import { searchPersonsByFullName } from '../api/personService';
import { EasyAccessPersonError, type EasyAccessPersonErrorCode, type EasyAccessPersonFullInfo } from '../types/guardianControllerEasyAccess';
import type { AccessLevelListItem } from '../types/guardianControllerAccessLevel';
import type { CalendarListItem } from '../types/calendar';
import type { PersonSummary } from '../types/person';
import { Alert, Button, Dialog, FormContainer, FormItem, Input } from './ui';

interface EasyAccessPersonFormDialogProps {
  isOpen: boolean;
  easyAccess: EasyAccessPersonFullInfo | null;
  onClose: () => void;
  onSaved: () => void;
}

function toDatetimeLocal(iso: string | null): string {
  return iso ? iso.slice(0, 16) : '';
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
  const [persons, setPersons] = useState<PersonSummary[]>([]);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<EasyAccessPersonErrorCode | null>(null);

  const isEdit = easyAccess !== null;

  const reset = () => {
    setPersonId(easyAccess?.personId ?? '');
    setAccessLevelId(easyAccess?.accessLevelId ?? '');
    setCalendarId(easyAccess?.calendarId ?? '');
    setStartDateTime(toDatetimeLocal(easyAccess?.startDateTime ?? null));
    setEndDateTime(toDatetimeLocal(easyAccess?.endDateTime ?? null));
    setAttendanceCount(easyAccess?.attendanceCount != null ? String(easyAccess.attendanceCount) : '');
    setDescription(easyAccess?.description ?? '');
    setError(null);
  };

  useEffect(() => {
    if (isOpen) {
      reset();
      Promise.all([getAllAccessLevels(), getAllCalendars(), searchPersonsByFullName('', { itemsPerPage: 500 })]).then(
        ([accessLevelsResult, calendarsResult, personsResult]) => {
          setAccessLevels(accessLevelsResult);
          setCalendars(calendarsResult);
          setPersons(personsResult);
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
          startDateTime: startDateTime || null,
          endDateTime: endDateTime || null,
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
      <h4 className="mb-4">{isEdit ? t('easyAccessPersons.editTitle') : t('easyAccessPersons.addTitle')}</h4>

      <form onSubmit={handleSubmit}>
        <FormContainer>
          {error && (
            <Alert type="danger" className="mb-4">
              {t(`easyAccessPersons.errors.${error}`)}
            </Alert>
          )}

          <div className="grid grid-cols-2 gap-3">
            <FormItem label={t('easyAccessPersons.fields.person')} htmlFor="easyAccessPersonPerson">
              <select id="easyAccessPersonPerson" className="input" value={personId} onChange={(event) => setPersonId(event.target.value)} disabled={isEdit} required>
                <option value="">—</option>
                {persons.map((person) => (
                  <option key={person.id} value={person.id}>
                    {[person.firstName, person.lastName].filter(Boolean).join(' ')}
                  </option>
                ))}
              </select>
            </FormItem>
            <FormItem label={t('easyAccessPersons.fields.accessLevel')} htmlFor="easyAccessPersonAccessLevel">
              <select id="easyAccessPersonAccessLevel" className="input" value={accessLevelId} onChange={(event) => setAccessLevelId(event.target.value)} required>
                <option value="">—</option>
                {accessLevels.map((level) => (
                  <option key={level.id} value={level.id}>
                    {level.title}
                  </option>
                ))}
              </select>
            </FormItem>
            <FormItem label={t('easyAccessPersons.fields.calendar')} htmlFor="easyAccessPersonCalendar">
              <select id="easyAccessPersonCalendar" className="input" value={calendarId} onChange={(event) => setCalendarId(event.target.value)}>
                <option value="">{t('easyAccessPersons.allHours')}</option>
                {calendars.map((calendar) => (
                  <option key={calendar.id} value={calendar.id}>
                    {calendar.title}
                  </option>
                ))}
              </select>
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
              <Input
                id="easyAccessPersonStart"
                type="datetime-local"
                value={startDateTime}
                onChange={(event) => setStartDateTime(event.target.value)}
                placeholder={t('easyAccessPersons.fields.startDateTimeNow')}
              />
            </FormItem>
            <FormItem label={t('easyAccessPersons.fields.endDateTime')} htmlFor="easyAccessPersonEnd">
              <Input id="easyAccessPersonEnd" type="datetime-local" value={endDateTime} onChange={(event) => setEndDateTime(event.target.value)} />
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
