import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { addMyReservation, getMyReservationSpaces, searchMyReservationSlots } from '../api/reservationService';
import { getMyContracts } from '../api/contractService';
import { ReservationError, type MyReservationSpace, type ReservationErrorCode, type ReservationSlot, type ReservationStatus } from '../types/reservation';
import type { MyContract } from '../types/contract';
import { FormItem, Input } from './ui';
import { MultiSelectDropdown } from './MultiSelectDropdown';
import { ReservationSlotPicker } from './ReservationSlotPicker';
import { DateInput } from './DateInput';
import { ReservationDialog, ReservationFormLayout } from './ReservationFormLayout';
import { SearchableSelect } from './SearchableSelect';

interface MyReservationFormDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: (status: ReservationStatus) => void;
}

function personName(person: { firstName: string | null; lastName: string | null }): string {
  return [person.firstName, person.lastName].filter(Boolean).join(' ');
}

function MyReservationFormBody({ onClose, onSaved }: Omit<MyReservationFormDialogProps, 'isOpen'>) {
  const { t } = useTranslation();
  const [spaces, setSpaces] = useState<MyReservationSpace[]>([]);
  const [contracts, setContracts] = useState<MyContract[]>([]);
  const [slots, setSlots] = useState<ReservationSlot[]>([]);

  const [buildingSpaceId, setBuildingSpaceId] = useState('');
  const [date, setDate] = useState('');
  const [startDateTime, setStartDateTime] = useState('');
  const [slotCount, setSlotCount] = useState('1');
  const [contractId, setContractId] = useState('');
  const [personIds, setPersonIds] = useState<string[]>([]);
  const [description, setDescription] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<ReservationErrorCode | null>(null);

  useEffect(() => {
    Promise.all([getMyReservationSpaces(), getMyContracts()]).then(([spacesResult, contractsResult]) => {
      setSpaces(spacesResult);
      setContracts(contractsResult);
    });
  }, []);

  useEffect(() => {
    if (!buildingSpaceId || !date) return;
    searchMyReservationSlots(buildingSpaceId, date, date)
      .then(setSlots)
      .catch((err) => {
        setSlots([]);
        setError(err instanceof ReservationError ? err.code : 'unknown');
      });
  }, [buildingSpaceId, date]);

  const selectedSpace = spaces.find((space) => space.buildingSpaceId === buildingSpaceId);
  const contractsOfBuilding = contracts.filter((contract) => contract.buildingId === selectedSpace?.buildingId && contract.buildingUnitId);
  const selectedContract = contracts.find((contract) => contract.id === contractId);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    if (!startDateTime || !selectedContract?.buildingUnitId) {
      setError('slots-not-available');
      return;
    }
    setIsSubmitting(true);
    try {
      const status = await addMyReservation({
        buildingSpaceId,
        buildingUnitId: selectedContract.buildingUnitId,
        startDateTime,
        slotCount: Number(slotCount),
        personIds,
        description: description.trim() || null,
      });
      onSaved(status);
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
      hint={t('myReservations.hint')}
      submitLabel={t('myReservations.submit')}
      schedule={(
        <>
          <FormItem label={t('reservations.fields.space')} htmlFor="myReservationSpace" asterisk>
            <SearchableSelect
              id="myReservationSpace"
              value={buildingSpaceId}
              onChange={(value) => {
                setBuildingSpaceId(value);
                setContractId('');
                setPersonIds([]);
                setSlots([]);
                setStartDateTime('');
              }}
              required
            >
              <option value="">—</option>
              {spaces.map((space) => (
                <option key={space.buildingSpaceId} value={space.buildingSpaceId}>
                  {space.buildingSpaceTitle}
                </option>
              ))}
            </SearchableSelect>
          </FormItem>
          <FormItem label={t('reservations.fields.date')} htmlFor="myReservationDate" asterisk>
            <DateInput
              id="myReservationDate"
              value={date}
              onChange={(next) => {
                setDate(next);
                setSlots([]);
                setStartDateTime('');
              }}
              required
            />
          </FormItem>
          {buildingSpaceId && date && (
            <div className="@sm:col-span-2" role="group" aria-label={t('reservations.fields.slots')}>
              <p className="mb-2 text-sm font-semibold">{t('reservations.fields.slots')}</p>
              <ReservationSlotPicker slots={slots} selectedStart={startDateTime} onSelect={setStartDateTime} />
            </div>
          )}
          <FormItem label={t('reservations.fields.slotCount')} htmlFor="myReservationSlotCount" asterisk>
            <Input id="myReservationSlotCount" type="number" min={1} value={slotCount} onChange={(event) => setSlotCount(event.target.value)} required />
          </FormItem>
        </>
      )}
      participants={(
        <>
          <FormItem label={t('reservations.fields.unit')} htmlFor="myReservationUnit" asterisk>
            <SearchableSelect
              id="myReservationUnit"
              value={contractId}
              onChange={(value) => {
                setContractId(value);
                setPersonIds([]);
              }}
              required
            >
              <option value="">—</option>
              {contractsOfBuilding.map((contract) => (
                <option key={contract.id} value={contract.id}>
                  {contract.buildingUnitTitle}
                </option>
              ))}
            </SearchableSelect>
          </FormItem>
          <FormItem label={t('reservations.fields.companions')} htmlFor="myReservationCompanions" className="@sm:col-span-2">
            <MultiSelectDropdown
              id="myReservationCompanions"
              inline
              options={(selectedContract?.contractPersonsFullInfo ?? []).map((person) => ({ value: person.personId, label: personName(person) }))}
              selectedValues={personIds}
              onChange={setPersonIds}
            />
          </FormItem>
        </>
      )}
      notes={(
        <FormItem label={t('reservations.fields.description')} htmlFor="myReservationDescription">
          <Input id="myReservationDescription" value={description} onChange={(event) => setDescription(event.target.value)} />
        </FormItem>
      )}
    />
  );
}

export function MyReservationFormDialog({ isOpen, onClose, onSaved }: MyReservationFormDialogProps) {
  const { t } = useTranslation();
  return (
    <ReservationDialog isOpen={isOpen} onClose={onClose} title={t('myReservations.addTitle')}>
      <MyReservationFormBody onClose={onClose} onSaved={onSaved} />
    </ReservationDialog>
  );
}
