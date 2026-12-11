import { useEffect, useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { addPersonCar, updatePersonCar } from '../api/carService';
import { searchPersonsByFullName } from '../api/personService';
import { listParkPlaceGroups } from '../api/parkPlaceGroupService';
import { CarError, type Car, type CarErrorCode, type CarPlateType, type CarType, type CarVerificationStyle } from '../types/car';
import type { PersonSummary } from '../types/person';
import type { ParkPlaceGroup } from '../types/parkPlaceGroup';
import { composePlate, convertPlateParts, emptyPlateParts, parsePlate } from '../utils/carPlate';
import { Alert, Button, Dialog, FormContainer, FormItem, Input } from './ui';
import { CarPlateInput } from './CarPlateInput';
import { FormSection } from './FormSection';
import { MultiSelectDropdown } from './MultiSelectDropdown';

interface CarFormDialogProps {
  isOpen: boolean;
  car: Car | null;
  personId: string | null;
  personDisplayName: string;
  /** Adds the car for `personId` only (the person's form): the person is shown, not chosen. */
  lockPerson?: boolean;
  onClose: () => void;
  onSaved: () => void;
}

const CAR_TYPE_OPTIONS: CarType[] = [1, 2];
const PLATE_TYPE_OPTIONS: CarPlateType[] = [0, 2, 3, 4, 5, 6, 7, 1];

function personLabel(person: PersonSummary): string {
  return [person.firstName, person.lastName].filter(Boolean).join(' ') || person.personNumberOnDevice.toString();
}

/** The car form in three titled sections: owner and car, plate (typed in parts by plate type), traffic and parking. */
export function CarFormDialog({ isOpen, car, personId, personDisplayName, lockPerson = false, onClose, onSaved }: CarFormDialogProps) {
  const { t } = useTranslation();
  const titleId = useId();
  const [selectedPersonId, setSelectedPersonId] = useState('');
  const [persons, setPersons] = useState<PersonSummary[]>([]);
  const [title, setTitle] = useState('');
  const [carType, setCarType] = useState<CarType>(1);
  const [plateType, setPlateType] = useState<CarPlateType>(0);
  const [plateParts, setPlateParts] = useState<string[]>(() => emptyPlateParts(0));
  /** A saved plate that does not fit its type's layout (typed as free text before): shown so it can be typed again. */
  const [unreadablePlate, setUnreadablePlate] = useState<string | null>(null);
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
  const isPersonFixed = isEdit || lockPerson;

  const reset = () => {
    const savedPlateType = car?.plateType ?? 0;
    const savedParts = car ? parsePlate(savedPlateType, car.plateString) : null;
    setSelectedPersonId(personId ?? '');
    setTitle(car?.title ?? '');
    setCarType(car?.carType ?? 1);
    setPlateType(savedPlateType);
    setPlateParts(savedParts ?? emptyPlateParts(savedPlateType));
    setUnreadablePlate(car && !savedParts && car.plateString ? car.plateString : null);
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
      if (!isPersonFixed) {
        searchPersonsByFullName('', { itemsPerPage: 500 }).then(setPersons);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, car]);

  const changePlateType = (next: CarPlateType) => {
    setPlateParts(convertPlateParts(plateType, next, plateParts));
    setPlateType(next);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);

    const payload: Car = {
      id: car?.id ?? crypto.randomUUID(),
      title,
      carType,
      plateString: composePlate(plateType, plateParts),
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
    <Dialog
      isOpen={isOpen}
      onClose={onClose}
      onRequestClose={onClose}
      width={720}
      aria={{ labelledby: titleId }}
      contentClassName="flex max-h-[calc(100dvh-4rem)] flex-col sm:max-h-[calc(100dvh-8rem)]"
    >
      <h4 id={titleId} className="mb-4 shrink-0 pe-9">{isEdit ? t('cars.editTitle') : t('cars.addTitle')}</h4>

      <form onSubmit={handleSubmit} className="flex min-h-0 flex-col">
        <FormContainer className="min-h-0 space-y-4 overflow-y-auto pe-1">
          <FormSection title={t('cars.formSections.car')}>
            <FormItem label={t('cars.fields.person')} htmlFor="carPerson" asterisk className="@sm:col-span-2">
              {isPersonFixed ? (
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
            <FormItem label={t('cars.fields.title')} htmlFor="carTitle" asterisk>
              <Input id="carTitle" value={title} maxLength={200} onChange={(event) => setTitle(event.target.value)} required />
            </FormItem>
            <FormItem label={t('cars.fields.carType')} htmlFor="carType">
              {/* The type of a saved car cannot change (backend 19033). */}
              <select id="carType" className="input" value={carType} disabled={isEdit}
                onChange={(event) => setCarType(Number(event.target.value) as CarType)}>
                {CAR_TYPE_OPTIONS.map((value) => (
                  <option key={value} value={value}>
                    {t(`cars.carTypes.${value}`)}
                  </option>
                ))}
              </select>
            </FormItem>
            <FormItem label={t('cars.fields.modelName')} htmlFor="carModelName">
              <Input id="carModelName" value={modelName} maxLength={200} onChange={(event) => setModelName(event.target.value)} />
            </FormItem>
            <FormItem label={t('cars.fields.color')} htmlFor="carColor">
              <Input id="carColor" value={color} maxLength={50} onChange={(event) => setColor(event.target.value)} />
            </FormItem>
          </FormSection>

          <FormSection title={t('cars.formSections.plate')}>
            <FormItem label={t('cars.fields.plateType')} htmlFor="carPlateType" className="@sm:col-span-2">
              <select id="carPlateType" className="input" value={plateType}
                onChange={(event) => changePlateType(Number(event.target.value) as CarPlateType)}>
                {PLATE_TYPE_OPTIONS.map((value) => (
                  <option key={value} value={value}>
                    {t(`cars.plateTypes.${value}`)}
                  </option>
                ))}
              </select>
            </FormItem>
            <FormItem label={t('cars.fields.plateString')} htmlFor="carPlateString" asterisk className="@sm:col-span-2">
              {unreadablePlate && (
                <Alert type="warning" className="mb-2">
                  {t('cars.plate.unreadable', { plate: unreadablePlate })}
                </Alert>
              )}
              <CarPlateInput id="carPlateString" plateType={plateType} parts={plateParts} onChange={setPlateParts} />
            </FormItem>
          </FormSection>

          <FormSection title={t('cars.formSections.traffic')}>
            <FormItem label={t('cars.fields.tagNumber')} htmlFor="carTagNumber">
              <Input id="carTagNumber" dir="ltr" value={tagNumber} maxLength={100} onChange={(event) => setTagNumber(event.target.value)} />
            </FormItem>
            <FormItem label={t('cars.fields.parkPlaceGroups')} htmlFor="carParkPlaceGroups">
              <MultiSelectDropdown
                id="carParkPlaceGroups"
                options={parkPlaceGroups.map((group) => ({ value: group.id, label: group.title }))}
                selectedValues={parkPlaceGroupIds}
                onChange={setParkPlaceGroupIds}
              />
            </FormItem>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 @sm:col-span-2">
              <label className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-300 select-none">
                <input type="checkbox" checked={autoOpenDoor} onChange={(event) => setAutoOpenDoor(event.target.checked)} className="accent-primary" />
                {t('cars.fields.autoOpenDoor')}
              </label>
              <label className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-300 select-none">
                <input type="checkbox" checked={isActive} onChange={(event) => setIsActive(event.target.checked)} className="accent-primary" />
                {t('cars.fields.isActive')}
              </label>
            </div>
            <FormItem label={t('cars.fields.carDescription')} htmlFor="carDescription" className="@sm:col-span-2">
              <Input id="carDescription" textArea rows={2} value={carDescription} onChange={(event) => setCarDescription(event.target.value)} />
            </FormItem>
          </FormSection>
        </FormContainer>

        <div className="mt-4 shrink-0 border-t border-gray-200 pt-4 dark:border-gray-700">
          {error && (
            <Alert type="danger" className="mb-3">
              {t(`cars.errors.${error}`)}
            </Alert>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" disabled={isSubmitting} onClick={onClose}>
              {t('common.cancel')}
            </Button>
            <Button variant="solid" type="submit" loading={isSubmitting}>
              {isSubmitting ? t('cars.saving') : t('cars.save')}
            </Button>
          </div>
        </div>
      </form>
    </Dialog>
  );
}
