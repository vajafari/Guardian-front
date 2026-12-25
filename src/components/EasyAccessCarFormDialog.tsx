import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { saveEasyAccessCar } from '../api/guardianControllerEasyAccessService';
import { getAllAccessLevels } from '../api/guardianControllerAccessLevelService';
import { getAllCalendars } from '../api/calendarService';
import { listAllCars } from '../api/carService';
import { EasyAccessCarError, type EasyAccessCarErrorCode, type EasyAccessCarFullInfo } from '../types/guardianControllerEasyAccess';
import type { AccessLevelListItem } from '../types/guardianControllerAccessLevel';
import type { CalendarListItem } from '../types/calendar';
import type { CarFullInfo } from '../types/car';
import { Alert, Button, Dialog, FormContainer, FormItem, Input } from './ui';
import { DateTimeInput } from './DateInput';
import { apiValueToLocalDateTime, isolateLtr, localDateTimeToApi } from '../utils/dateTime';
import { plateDisplayText } from '../utils/carPlate';
import { withObjectName } from '../utils/objectTitle';
import { SearchableSelect } from './SearchableSelect';

interface EasyAccessCarFormDialogProps {
  isOpen: boolean;
  easyAccess: EasyAccessCarFullInfo | null;
  onClose: () => void;
  onSaved: () => void;
}

export function EasyAccessCarFormDialog({ isOpen, easyAccess, onClose, onSaved }: EasyAccessCarFormDialogProps) {
  const { t } = useTranslation();
  const [carId, setCarId] = useState('');
  const [accessLevelId, setAccessLevelId] = useState('');
  const [calendarId, setCalendarId] = useState('');
  const [startDateTime, setStartDateTime] = useState('');
  const [endDateTime, setEndDateTime] = useState('');
  const [attendanceCount, setAttendanceCount] = useState('');
  const [description, setDescription] = useState('');

  const [accessLevels, setAccessLevels] = useState<AccessLevelListItem[]>([]);
  const [calendars, setCalendars] = useState<CalendarListItem[]>([]);
  const [cars, setCars] = useState<CarFullInfo[]>([]);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<EasyAccessCarErrorCode | null>(null);

  const isEdit = easyAccess !== null;

  const reset = () => {
    setCarId(easyAccess?.carId ?? '');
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
      Promise.all([getAllAccessLevels(), getAllCalendars(), listAllCars()]).then(([accessLevelsResult, calendarsResult, carsResult]) => {
        setAccessLevels(accessLevelsResult);
        setCalendars(calendarsResult);
        setCars(carsResult);
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, easyAccess]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      await saveEasyAccessCar(
        {
          id: easyAccess?.id ?? crypto.randomUUID(),
          carId,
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
      setError(err instanceof EasyAccessCarError ? err.code : 'unknown');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog isOpen={isOpen} onClose={onClose} onRequestClose={onClose} width={680}>
      <h4 className="mb-4">{isEdit ? withObjectName(t('easyAccessCars.editTitle'), easyAccess?.carTitle) : t('easyAccessCars.addTitle')}</h4>

      <form onSubmit={handleSubmit}>
        <FormContainer>
          {error && (
            <Alert type="danger" className="mb-4">
              {t(`easyAccessCars.errors.${error}`)}
            </Alert>
          )}

          <div className="grid grid-cols-2 gap-3">
            <FormItem label={t('easyAccessCars.fields.car')} htmlFor="easyAccessCarCar">
              <SearchableSelect
                id="easyAccessCarCar"
                value={carId}
                onChange={(value) => setCarId(value)}
                disabled={isEdit}
                required
              >
                <option value="">—</option>
                {cars.map((car) => (
                  <option key={car.id} value={car.id}>
                    {car.title} — {isolateLtr(plateDisplayText(car.plateString))}
                  </option>
                ))}
              </SearchableSelect>
            </FormItem>
            <FormItem label={t('easyAccessCars.fields.accessLevel')} htmlFor="easyAccessCarAccessLevel">
              <SearchableSelect
                id="easyAccessCarAccessLevel"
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
            <FormItem label={t('easyAccessCars.fields.calendar')} htmlFor="easyAccessCarCalendar">
              <SearchableSelect
                id="easyAccessCarCalendar"
                value={calendarId}
                onChange={(value) => setCalendarId(value)}
              >
                <option value="">{t('easyAccessCars.allHours')}</option>
                {calendars.map((calendar) => (
                  <option key={calendar.id} value={calendar.id}>
                    {calendar.title}
                  </option>
                ))}
              </SearchableSelect>
            </FormItem>
            <FormItem label={t('easyAccessCars.fields.attendanceCount')} htmlFor="easyAccessCarAttendanceCount">
              <Input
                id="easyAccessCarAttendanceCount"
                type="number"
                min={1}
                value={attendanceCount}
                onChange={(event) => setAttendanceCount(event.target.value)}
                placeholder={t('easyAccessCars.fields.attendanceCountUnlimited')}
              />
            </FormItem>
            <FormItem label={t('easyAccessCars.fields.startDateTime')} htmlFor="easyAccessCarStart">
              <DateTimeInput
                id="easyAccessCarStart"
                value={startDateTime}
                onChange={setStartDateTime}
                placeholder={t('easyAccessCars.fields.startDateTimeNow')}
              />
            </FormItem>
            <FormItem label={t('easyAccessCars.fields.endDateTime')} htmlFor="easyAccessCarEnd">
              <DateTimeInput id="easyAccessCarEnd" value={endDateTime} onChange={setEndDateTime} />
            </FormItem>
          </div>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">{t('easyAccessCars.endOrAttendanceHint')}</p>

          <FormItem label={t('easyAccessCars.fields.description')} htmlFor="easyAccessCarDescription" className="mt-3">
            <Input id="easyAccessCarDescription" value={description} onChange={(event) => setDescription(event.target.value)} />
          </FormItem>

          <Button variant="solid" block type="submit" loading={isSubmitting} className="mt-5">
            {isSubmitting ? t('easyAccessCars.saving') : t('easyAccessCars.save')}
          </Button>
        </FormContainer>
      </form>
    </Dialog>
  );
}
