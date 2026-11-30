import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { addReservation, searchReservationSlots } from '../api/reservationService';
import { searchBuildingSpaces } from '../api/buildingSpaceService';
import { searchBuildingUnitsByBuilding } from '../api/buildingUnitService';
import { searchPersonsByFullName } from '../api/personService';
import { ReservationError, type ReservationErrorCode, type ReservationSlot } from '../types/reservation';
import type { PersonAndDeviceOperationResult } from '../types/guardianControllerBoard';
import type { BuildingSpace } from '../types/buildingSpace';
import type { BuildingUnit } from '../types/buildingUnit';
import type { PersonSummary } from '../types/person';
import { Alert, Button, Dialog, FormContainer, FormItem, Input } from './ui';
import { MultiSelectDropdown } from './MultiSelectDropdown';

interface ReservationFormDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: (results: PersonAndDeviceOperationResult[]) => void;
}

function timeOf(dateTime: string): string {
  return dateTime.slice(11, 16);
}

function ReservationFormBody({ onClose, onSaved }: Omit<ReservationFormDialogProps, 'isOpen'>) {
  const { t } = useTranslation();
  const [spaces, setSpaces] = useState<BuildingSpace[]>([]);
  const [persons, setPersons] = useState<PersonSummary[]>([]);
  const [units, setUnits] = useState<BuildingUnit[]>([]);
  const [slots, setSlots] = useState<ReservationSlot[]>([]);

  const [buildingSpaceId, setBuildingSpaceId] = useState('');
  const [date, setDate] = useState('');
  const [startDateTime, setStartDateTime] = useState('');
  const [slotCount, setSlotCount] = useState('1');
  const [reserverPersonId, setReserverPersonId] = useState('');
  const [buildingUnitId, setBuildingUnitId] = useState('');
  const [personIds, setPersonIds] = useState<string[]>([]);
  const [description, setDescription] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<ReservationErrorCode | null>(null);

  useEffect(() => {
    Promise.all([searchBuildingSpaces({ spaceNatures: [2], isActive: true }), searchPersonsByFullName('', { itemsPerPage: 500 })]).then(
      ([spacesResult, personsResult]) => {
        setSpaces(spacesResult.filter((space) => space.isReservable));
        setPersons(personsResult);
      },
    );
  }, []);

  const selectedSpace = spaces.find((space) => space.id === buildingSpaceId);

  useEffect(() => {
    if (!selectedSpace) return;
    searchBuildingUnitsByBuilding(selectedSpace.buildingId).then(setUnits);
  }, [selectedSpace]);

  useEffect(() => {
    if (!buildingSpaceId || !date) return;
    searchReservationSlots(buildingSpaceId, date, date)
      .then(setSlots)
      .catch((err) => {
        setSlots([]);
        setError(err instanceof ReservationError ? err.code : 'unknown');
      });
  }, [buildingSpaceId, date]);

  const handleSpaceChange = (value: string) => {
    setBuildingSpaceId(value);
    setBuildingUnitId('');
    setUnits([]);
    setSlots([]);
    setStartDateTime('');
  };

  const handleDateChange = (value: string) => {
    setDate(value);
    setSlots([]);
    setStartDateTime('');
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    if (!startDateTime) {
      setError('slots-not-available');
      return;
    }
    setIsSubmitting(true);
    try {
      const results = await addReservation({
        buildingSpaceId,
        reserverPersonId,
        buildingUnitId,
        startDateTime,
        slotCount: Number(slotCount),
        personIds: personIds.filter((id) => id !== reserverPersonId),
        description: description.trim() || null,
      });
      onSaved(results);
      onClose();
    } catch (err) {
      setError(err instanceof ReservationError ? err.code : 'unknown');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <form onSubmit={handleSubmit}>
        <FormContainer>
          {error && (
            <Alert type="danger" className="mb-4">
              {t(`reservations.errors.${error}`)}
            </Alert>
          )}

          <div className="grid grid-cols-2 gap-3">
            <FormItem label={t('reservations.fields.space')} htmlFor="reservationSpace">
              <select id="reservationSpace" className="input" value={buildingSpaceId} onChange={(event) => handleSpaceChange(event.target.value)} required>
                <option value="">—</option>
                {spaces.map((space) => (
                  <option key={space.id} value={space.id}>
                    {space.title}
                  </option>
                ))}
              </select>
            </FormItem>
            <FormItem label={t('reservations.fields.date')} htmlFor="reservationDate">
              <Input id="reservationDate" type="date" value={date} onChange={(event) => handleDateChange(event.target.value)} required />
            </FormItem>
          </div>

          {buildingSpaceId && date && (
            <div className="mt-3">
              <div className="text-sm font-semibold mb-2">{t('reservations.fields.slots')}</div>
              {slots.length === 0 ? (
                <p className="text-sm text-gray-500 dark:text-gray-400">{t('reservations.noSlots')}</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {slots.map((slot) => {
                    const isTaken = slot.reservationId !== null;
                    return (
                      <Button
                        key={slot.startDateTime}
                        type="button"
                        size="sm"
                        variant={slot.startDateTime === startDateTime ? 'solid' : 'default'}
                        disabled={isTaken}
                        onClick={() => setStartDateTime(slot.startDateTime)}
                        title={isTaken ? t('reservations.slotTaken') : undefined}
                      >
                        {timeOf(slot.startDateTime)}–{timeOf(slot.endDateTime)}
                      </Button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3 mt-3">
            <FormItem label={t('reservations.fields.slotCount')} htmlFor="reservationSlotCount">
              <Input id="reservationSlotCount" type="number" min={1} value={slotCount} onChange={(event) => setSlotCount(event.target.value)} required />
            </FormItem>
            <FormItem label={t('reservations.fields.unit')} htmlFor="reservationUnit">
              <select id="reservationUnit" className="input" value={buildingUnitId} onChange={(event) => setBuildingUnitId(event.target.value)} required>
                <option value="">—</option>
                {units.map((unit) => (
                  <option key={unit.id} value={unit.id}>
                    {unit.title}
                  </option>
                ))}
              </select>
            </FormItem>
            <FormItem label={t('reservations.fields.reserver')} htmlFor="reservationReserver">
              <select id="reservationReserver" className="input" value={reserverPersonId} onChange={(event) => setReserverPersonId(event.target.value)} required>
                <option value="">—</option>
                {persons.map((person) => (
                  <option key={person.id} value={person.id}>
                    {[person.firstName, person.lastName].filter(Boolean).join(' ')}
                  </option>
                ))}
              </select>
            </FormItem>
            <FormItem label={t('reservations.fields.companions')} htmlFor="reservationCompanions">
              <MultiSelectDropdown
                id="reservationCompanions"
                options={persons.filter((person) => person.id !== reserverPersonId).map((person) => ({ value: person.id, label: [person.firstName, person.lastName].filter(Boolean).join(' ') }))}
                selectedValues={personIds}
                onChange={setPersonIds}
              />
            </FormItem>
          </div>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">{t('reservations.managerHint')}</p>

          <FormItem label={t('reservations.fields.description')} htmlFor="reservationDescription" className="mt-3">
            <Input id="reservationDescription" value={description} onChange={(event) => setDescription(event.target.value)} />
          </FormItem>

          <Button variant="solid" block type="submit" loading={isSubmitting} className="mt-5">
            {t('reservations.save')}
          </Button>
        </FormContainer>
      </form>
    </>
  );
}

export function ReservationFormDialog({ isOpen, onClose, onSaved }: ReservationFormDialogProps) {
  const { t } = useTranslation();
  return (
    <Dialog isOpen={isOpen} onClose={onClose} onRequestClose={onClose} width={760}>
      <h4 className="mb-4">{t('reservations.addTitle')}</h4>
      {isOpen && <ReservationFormBody onClose={onClose} onSaved={onSaved} />}
    </Dialog>
  );
}
