import { useEffect, useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlineChevronDown } from 'react-icons/hi';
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
import { FormTabList, FormTabPanel } from './FormTabs';
import { MultiSelectDropdown } from './MultiSelectDropdown';
import { useFormTabs } from '../hooks/useFormTabs';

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
const CAR_TABS = ['details', 'traffic'] as const;

function personLabel(person: PersonSummary): string {
  return [person.firstName, person.lastName].filter(Boolean).join(' ') || person.personNumberOnDevice.toString();
}

export function CarFormDialog({ isOpen, car, personId, personDisplayName, lockPerson = false, onClose, onSaved }: CarFormDialogProps) {
  const { t } = useTranslation();
  const titleId = useId();
  const tabs = useFormTabs(titleId, CAR_TABS);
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
    tabs.setActiveTab('details');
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
      contentClassName="my-3 flex h-[min(44rem,calc(100dvh-1.5rem))] flex-col p-4 sm:my-2 sm:h-[min(44rem,calc(100dvh-1rem))] sm:px-6"
    >
      <h4 id={titleId} className="mb-3 shrink-0 pe-9">{isEdit ? t('cars.editTitle') : t('cars.addTitle')}</h4>

      <form onSubmit={handleSubmit} onInvalid={tabs.revealInvalidField} className="flex min-h-0 flex-1 flex-col">
        <FormTabList state={tabs} labelledBy={titleId} label={(tab) => t(`cars.formSections.${tab}`)} />

        <FormTabPanel state={tabs} tab="details">
          <FormContainer size="sm" className="space-y-2 [&_.form-label]:mb-1">
            <FormSection title={t('cars.formSections.car')}>
              <div className="grid min-w-0 gap-x-4 gap-y-3 @sm:col-span-2 @sm:grid-cols-2 @xl:grid-cols-3 [&>.form-item]:mb-0 [&>.form-item]:min-w-0">
                <FormItem label={t('cars.fields.person')} htmlFor="carPerson" asterisk className="@sm:col-span-2 @xl:col-span-1">
                  {isPersonFixed ? (
                    <Input id="carPerson" value={personDisplayName} disabled />
                  ) : (
                    <select id="carPerson" className="input h-10" value={selectedPersonId} onChange={(event) => setSelectedPersonId(event.target.value)} required>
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
                  <select id="carType" className="input h-10" value={carType} disabled={isEdit}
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
              </div>
            </FormSection>

            <FormSection title={t('cars.formSections.plate')}>
              <FormItem label={t('cars.fields.plateType')} htmlFor="carPlateType" className="@sm:col-span-2">
                <div className="relative">
                  <select id="carPlateType" className="input h-11 truncate pe-9 [color-scheme:light] dark:[color-scheme:dark]"
                    value={plateType} onChange={(event) => changePlateType(Number(event.target.value) as CarPlateType)}>
                    {PLATE_TYPE_OPTIONS.map((value) => (
                      <option key={value} value={value}>
                        {t(`cars.plateTypes.${value}`)}
                      </option>
                    ))}
                  </select>
                  <HiOutlineChevronDown aria-hidden="true"
                    className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-gray-500 dark:text-gray-400" />
                </div>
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
          </FormContainer>
        </FormTabPanel>

        <FormTabPanel state={tabs} tab="traffic">
          <FormContainer className="@container">
            <div className="grid min-w-0 gap-x-5 gap-y-4 @sm:grid-cols-2 [&>.form-item]:mb-0 [&>.form-item]:min-w-0">
              <FormItem label={t('cars.fields.tagNumber')} htmlFor="carTagNumber">
                <Input id="carTagNumber" dir="ltr" value={tagNumber} maxLength={100} onChange={(event) => setTagNumber(event.target.value)} />
              </FormItem>
              <FormItem label={t('cars.fields.parkPlaceGroups')} htmlFor="carParkPlaceGroups">
                <MultiSelectDropdown
                  id="carParkPlaceGroups"
                  inline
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
            </div>
          </FormContainer>
        </FormTabPanel>

        <div className="mt-3 shrink-0 border-t border-gray-200 pt-3 dark:border-gray-700">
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
