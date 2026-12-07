import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { addPersonCar, updatePersonCar } from '../api/carService';
import { searchPersonsByFullName } from '../api/personService';
import { listParkPlaceGroups } from '../api/parkPlaceGroupService';
import { CarError, type Car, type CarErrorCode, type CarPlateType, type CarType, type CarVerificationStyle } from '../types/car';
import type { PersonSummary } from '../types/person';
import type { ParkPlaceGroup } from '../types/parkPlaceGroup';
import { Alert, Button, Dialog, FormContainer, FormItem, Input } from './ui';
import { MultiSelectDropdown } from './MultiSelectDropdown';

interface CarFormDialogProps {
  isOpen: boolean;
  car: Car | null;
  personId: string | null;
  personDisplayName: string;
  onClose: () => void;
  onSaved: () => void;
}

const CAR_TYPE_OPTIONS: CarType[] = [1, 2];
const PLATE_TYPE_OPTIONS: CarPlateType[] = [0, 1, 2, 3, 4, 5, 6, 7];

function personLabel(person: PersonSummary): string {
  return [person.firstName, person.lastName].filter(Boolean).join(' ') || person.personNumberOnDevice.toString();
}

export function CarFormDialog({ isOpen, car, personId, personDisplayName, onClose, onSaved }: CarFormDialogProps) {
  const { t } = useTranslation();
  const [selectedPersonId, setSelectedPersonId] = useState('');
  const [persons, setPersons] = useState<PersonSummary[]>([]);
  const [title, setTitle] = useState('');
  const [carType, setCarType] = useState<CarType>(1);
  const [plateString, setPlateString] = useState('');
  const [plateType, setPlateType] = useState<CarPlateType>(0);
  const [modelName, setModelName] = useState('');
  const [color, setColor] = useState('');
  const [tagNumber, setTagNumber] = useState('');
  const [autoOpenDoor, setAutoOpenDoor] = useState(false);
  const [carDescription, setCarDescription] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [parkPlaceGroupIds, setParkPlaceGroupIds] = useState<string[]>([]);
  const [parkPlaceGroups, setParkPlaceGroups] = useState<ParkPlaceGroup[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<CarErrorCode | null>(null);

  const isEdit = car !== null;

  const reset = () => {
    setSelectedPersonId(personId ?? '');
    setTitle(car?.title ?? '');
    setCarType(car?.carType ?? 1);
    setPlateString(car?.plateString ?? '');
    setPlateType(car?.plateType ?? 0);
    setModelName(car?.modelName ?? '');
    setColor(car?.color ?? '');
    setTagNumber(car?.tagNumber ?? '');
    setAutoOpenDoor(car?.autoOpenDoor ?? false);
    setCarDescription(car?.carDescription ?? '');
    setIsActive(car?.isActive ?? true);
    setParkPlaceGroupIds(car?.carParkPlaceGroups.map((group) => group.parkPlaceGroupId) ?? []);
    setError(null);
  };

  useEffect(() => {
    if (isOpen) {
      reset();
      listParkPlaceGroups().then(setParkPlaceGroups);
      if (!isEdit) {
        searchPersonsByFullName('', { itemsPerPage: 500 }).then(setPersons);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, car]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);

    const payload: Car = {
      id: car?.id ?? crypto.randomUUID(),
      title,
      carType,
      plateString,
      plateType,
      modelName: modelName || null,
      color: color || null,
      tagNumber: tagNumber || null,
      autoOpenDoor,
      carDescription: carDescription || null,
      startDateTime: null,
      endDateTime: null,
      verificationStyle: 2 as CarVerificationStyle,
      isActive,
      carParkPlaceGroups: parkPlaceGroupIds.map((parkPlaceGroupId) => ({ parkPlaceGroupId })),
    };

    try {
      if (isEdit) {
        await updatePersonCar(selectedPersonId, payload);
      } else {
        await addPersonCar(selectedPersonId, payload);
      }
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof CarError ? err.code : 'unknown');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog isOpen={isOpen} onClose={onClose} onRequestClose={onClose} width={680}>
      <h4 className="mb-4">{isEdit ? t('cars.editTitle') : t('cars.addTitle')}</h4>

      <form onSubmit={handleSubmit}>
        <FormContainer>
          {error && (
            <Alert type="danger" className="mb-4">
              {t(`cars.errors.${error}`)}
            </Alert>
          )}

          <FormItem label={t('cars.fields.person')} htmlFor="carPerson">
            {isEdit ? (
              <Input id="carPerson" value={personDisplayName} disabled />
            ) : (
              <select id="carPerson" className="input" value={selectedPersonId} onChange={(event) => setSelectedPersonId(event.target.value)} required>
                <option value="">—</option>
                {persons.map((person) => (
                  <option key={person.id} value={person.id}>
                    {personLabel(person)}
                  </option>
                ))}
              </select>
            )}
          </FormItem>

          <div className="grid grid-cols-3 gap-3">
            <FormItem label={t('cars.fields.title')} htmlFor="carTitle">
              <Input id="carTitle" value={title} onChange={(event) => setTitle(event.target.value)} required />
            </FormItem>
            <FormItem label={t('cars.fields.carType')} htmlFor="carType">
              <select id="carType" className="input" value={carType} onChange={(event) => setCarType(Number(event.target.value) as CarType)}>
                {CAR_TYPE_OPTIONS.map((value) => (
                  <option key={value} value={value}>
                    {t(`cars.carTypes.${value}`)}
                  </option>
                ))}
              </select>
            </FormItem>
            <FormItem label={t('cars.fields.plateType')} htmlFor="carPlateType">
              <select
                id="carPlateType"
                className="input"
                value={plateType}
                onChange={(event) => setPlateType(Number(event.target.value) as CarPlateType)}
              >
                {PLATE_TYPE_OPTIONS.map((value) => (
                  <option key={value} value={value}>
                    {t(`cars.plateTypes.${value}`)}
                  </option>
                ))}
              </select>
            </FormItem>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <FormItem label={t('cars.fields.plateString')} htmlFor="carPlateString">
              <Input id="carPlateString" value={plateString} onChange={(event) => setPlateString(event.target.value)} required />
            </FormItem>
            <FormItem label={t('cars.fields.modelName')} htmlFor="carModelName">
              <Input id="carModelName" value={modelName} onChange={(event) => setModelName(event.target.value)} />
            </FormItem>
            <FormItem label={t('cars.fields.color')} htmlFor="carColor">
              <Input id="carColor" value={color} onChange={(event) => setColor(event.target.value)} />
            </FormItem>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <FormItem label={t('cars.fields.tagNumber')} htmlFor="carTagNumber">
              <Input id="carTagNumber" value={tagNumber} onChange={(event) => setTagNumber(event.target.value)} />
            </FormItem>
            <FormItem label={t('cars.fields.parkPlaceGroups')} htmlFor="carParkPlaceGroups">
              <MultiSelectDropdown
                id="carParkPlaceGroups"
                options={parkPlaceGroups.map((group) => ({ value: group.id, label: group.title }))}
                selectedValues={parkPlaceGroupIds}
                onChange={setParkPlaceGroupIds}
              />
            </FormItem>
          </div>

          <FormItem label={t('cars.fields.carDescription')} htmlFor="carDescription">
            <Input id="carDescription" textArea rows={2} value={carDescription} onChange={(event) => setCarDescription(event.target.value)} />
          </FormItem>

          <div className="flex items-center gap-6 mb-5">
            <label className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-300 select-none">
              <input type="checkbox" checked={autoOpenDoor} onChange={(event) => setAutoOpenDoor(event.target.checked)} className="accent-primary" />
              {t('cars.fields.autoOpenDoor')}
            </label>
            <label className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-300 select-none">
              <input type="checkbox" checked={isActive} onChange={(event) => setIsActive(event.target.checked)} className="accent-primary" />
              {t('cars.fields.isActive')}
            </label>
          </div>

          <Button variant="solid" block type="submit" loading={isSubmitting}>
            {isSubmitting ? t('cars.saving') : t('cars.save')}
          </Button>
        </FormContainer>
      </form>
    </Dialog>
  );
}
