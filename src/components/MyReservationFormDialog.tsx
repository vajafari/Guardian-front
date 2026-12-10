import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { addMyReservation, getMyReservationSpaces, searchMyReservationSlots } from '../api/reservationService';
import { getMyContracts } from '../api/contractService';
import { ReservationError, type MyReservationSpace, type ReservationErrorCode, type ReservationSlot, type ReservationStatus } from '../types/reservation';
import type { MyContract } from '../types/contract';
import { Alert, Button, Dialog, FormContainer, FormItem, Input } from './ui';
import { MultiSelectDropdown } from './MultiSelectDropdown';
import { ReservationSlotPicker } from './ReservationSlotPicker';
import { DateInput } from './DateInput';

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
    <form onSubmit={handleSubmit}>
      <FormContainer>
        {error && (
          <Alert type="danger" className="mb-4">
            {t(`reservations.errors.${error}`)}
          </Alert>
        )}
        <div className="grid grid-cols-2 gap-3">
          <FormItem label={t('reservations.fields.space')} htmlFor="myReservationSpace">
            <select
              id="myReservationSpace"
              className="input"
              value={buildingSpaceId}
              onChange={(event) => {
                setBuildingSpaceId(event.target.value);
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
            </select>
          </FormItem>
          <FormItem label={t('reservations.fields.date')} htmlFor="myReservationDate">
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
        </div>

        {buildingSpaceId && date && (
          <div className="mt-3">
            <div className="text-sm font-semibold mb-2">{t('reservations.fields.slots')}</div>
            <ReservationSlotPicker slots={slots} selectedStart={startDateTime} onSelect={setStartDateTime} />
          </div>
        )}

        <div className="grid grid-cols-2 gap-3 mt-3">
          <FormItem label={t('reservations.fields.slotCount')} htmlFor="myReservationSlotCount">
            <Input id="myReservationSlotCount" type="number" min={1} value={slotCount} onChange={(event) => setSlotCount(event.target.value)} required />
          </FormItem>
          <FormItem label={t('reservations.fields.unit')} htmlFor="myReservationUnit">
            <select
              id="myReservationUnit"
              className="input"
              value={contractId}
              onChange={(event) => {
                setContractId(event.target.value);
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
            </select>
          </FormItem>
          <FormItem label={t('reservations.fields.companions')} htmlFor="myReservationCompanions">
            <MultiSelectDropdown
              id="myReservationCompanions"
              options={(selectedContract?.contractPersonsFullInfo ?? []).map((person) => ({ value: person.personId, label: personName(person) }))}
              selectedValues={personIds}
              onChange={setPersonIds}
            />
          </FormItem>
          <FormItem label={t('reservations.fields.description')} htmlFor="myReservationDescription">
            <Input id="myReservationDescription" value={description} onChange={(event) => setDescription(event.target.value)} />
          </FormItem>
        </div>
        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">{t('myReservations.hint')}</p>

        <Button variant="solid" block type="submit" loading={isSubmitting} className="mt-5">
          {t('myReservations.submit')}
        </Button>
      </FormContainer>
    </form>
  );
}

export function MyReservationFormDialog({ isOpen, onClose, onSaved }: MyReservationFormDialogProps) {
  const { t } = useTranslation();
  return (
    <Dialog isOpen={isOpen} onClose={onClose} onRequestClose={onClose} width={760}>
      <h4 className="mb-4">{t('myReservations.addTitle')}</h4>
      {isOpen && <MyReservationFormBody onClose={onClose} onSaved={onSaved} />}
    </Dialog>
  );
}
