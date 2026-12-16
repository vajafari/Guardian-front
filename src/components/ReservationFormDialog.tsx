import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { addReservation, searchReservationSlots } from '../api/reservationService';
import { searchBuildingSpaces } from '../api/buildingSpaceService';
import { searchBuildingUnitsByBuilding } from '../api/buildingUnitService';
import { ReservationError, type ReservationErrorCode, type ReservationSlot } from '../types/reservation';
import type { PersonAndDeviceOperationResult } from '../types/guardianControllerBoard';
import type { BuildingSpace } from '../types/buildingSpace';
import type { BuildingUnit } from '../types/buildingUnit';
import { FormItem, Input } from './ui';
import { PersonPickerField } from './PersonPickerField';
import { ReservationSlotPicker } from './ReservationSlotPicker';
import { DateInput } from './DateInput';
import { ReservationDialog, ReservationFormLayout } from './ReservationFormLayout';
import { SearchableSelect } from './SearchableSelect';

interface ReservationFormDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: (results: PersonAndDeviceOperationResult[]) => void;
}

function ReservationFormBody({ onClose, onSaved }: Omit<ReservationFormDialogProps, 'isOpen'>) {
  const { t } = useTranslation();
  const [spaces, setSpaces] = useState<BuildingSpace[]>([]);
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
    searchBuildingSpaces({ spaceNatures: [2], isActive: true }).then((spacesResult) => {
      setSpaces(spacesResult.filter((space) => space.isReservable));
    });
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
    <ReservationFormLayout
      onSubmit={handleSubmit}
      onClose={onClose}
      isSubmitting={isSubmitting}
      error={error ? t(`reservations.errors.${error}`) : undefined}
      hint={t('reservations.managerHint')}
      submitLabel={t('reservations.save')}
      schedule={(
        <>
          <FormItem label={t('reservations.fields.space')} htmlFor="reservationSpace" asterisk>
            <SearchableSelect
              id="reservationSpace"
              value={buildingSpaceId}
              onChange={(value) => handleSpaceChange(value)}
              required
            >
              <option value="">—</option>
              {spaces.map((space) => (
                <option key={space.id} value={space.id}>
                  {space.title}
                </option>
              ))}
            </SearchableSelect>
          </FormItem>
          <FormItem label={t('reservations.fields.date')} htmlFor="reservationDate" asterisk>
            <DateInput id="reservationDate" value={date} onChange={handleDateChange} required />
          </FormItem>
          {buildingSpaceId && date && (
            <div className="@sm:col-span-2" role="group" aria-label={t('reservations.fields.slots')}>
              <p className="mb-2 text-sm font-semibold">{t('reservations.fields.slots')}</p>
              <ReservationSlotPicker slots={slots} selectedStart={startDateTime} onSelect={setStartDateTime} />
            </div>
          )}
          <FormItem label={t('reservations.fields.slotCount')} htmlFor="reservationSlotCount" asterisk>
            <Input id="reservationSlotCount" type="number" min={1} value={slotCount} onChange={(event) => setSlotCount(event.target.value)} required />
          </FormItem>
        </>
      )}
      participants={(
        <>
          <FormItem label={t('reservations.fields.unit')} htmlFor="reservationUnit" asterisk>
            <SearchableSelect
              id="reservationUnit"
              value={buildingUnitId}
              onChange={(value) => setBuildingUnitId(value)}
              required
            >
              <option value="">—</option>
              {units.map((unit) => (
                <option key={unit.id} value={unit.id}>
                  {unit.title}
                </option>
              ))}
            </SearchableSelect>
          </FormItem>
          <FormItem label={t('reservations.fields.reserver')} htmlFor="reservationReserver" asterisk>
            <PersonPickerField id="reservationReserver" mode="single" required title={t('reservations.fields.reserver')}
              profileKey="reservation-reserver" value={reserverPersonId ? [reserverPersonId] : []}
              onChange={(ids) => {
                setReserverPersonId(ids[0] ?? '');
                setPersonIds((current) => current.filter((id) => id !== ids[0]));
              }} />
          </FormItem>
          <FormItem label={t('reservations.fields.companions')} htmlFor="reservationCompanions" className="@sm:col-span-2">
            <PersonPickerField id="reservationCompanions" mode="multiple" title={t('reservations.fields.companions')}
              profileKey="reservation-companions" value={personIds} onChange={setPersonIds}
              disabledIds={reserverPersonId ? [reserverPersonId] : []} />
          </FormItem>
        </>
      )}
      notes={(
        <FormItem label={t('reservations.fields.description')} htmlFor="reservationDescription">
          <Input id="reservationDescription" value={description} onChange={(event) => setDescription(event.target.value)} />
        </FormItem>
      )}
    />
  );
}

export function ReservationFormDialog({ isOpen, onClose, onSaved }: ReservationFormDialogProps) {
  const { t } = useTranslation();
  return (
    <ReservationDialog isOpen={isOpen} onClose={onClose} title={t('reservations.addTitle')}>
      <ReservationFormBody onClose={onClose} onSaved={onSaved} />
    </ReservationDialog>
  );
}
