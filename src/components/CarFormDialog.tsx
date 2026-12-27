import { useEffect, useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlineSquares2X2 } from 'react-icons/hi2';
import { addPersonCar, updatePersonCar } from '../api/carService';
import { listParkPlaceGroups } from '../api/parkPlaceGroupService';
import { CarError, type Car, type CarErrorCode, type CarPlateType, type CarType, type CarVerificationStyle } from '../types/car';
import type { ParkPlaceGroup } from '../types/parkPlaceGroup';
import { composePlate, convertPlateParts, emptyPlateParts, parsePlate } from '../utils/carPlate';
import { Alert, Button, Dialog, FormContainer, FormItem, Input } from './ui';
import { CarPlateInput } from './CarPlateInput';
import { FormSection } from './FormSection';
import { FormTabList, FormTabPanel } from './FormTabs';
import { ParkPlaceGroupPickerDialog } from './ParkPlaceGroupPickerDialog';
import { PersonPickerField } from './PersonPickerField';
import { PickerField } from './PickerField';
import { useFormTabs } from '../hooks/useFormTabs';
import { withObjectName } from '../utils/objectTitle';
import { SearchableSelect } from './SearchableSelect';

interface CarFormDialogProps {
  isOpen: boolean;
  car: Car | null;
  personId: string | null;
  personDisplayName: string;
  /**
   * Adds the car for `personId` only (the person's form): the person is shown, not chosen, and the car is always a personal
   * car (no type field).
   */
  lockPerson?: boolean;
  /** Saves instead of the backend (a new person's form keeps the car until the person is saved). */
  save?: (car: Car, isEdit: boolean) => Promise<void>;
  onClose: () => void;
  onSaved: () => void;
}

/** Types a new car can get here: the backend saves personal cars only (visitor cars belong to visitor forms, not built). */
const NEW_CAR_TYPES: CarType[] = [1];
const PLATE_TYPE_OPTIONS: CarPlateType[] = [0, 2, 3, 4, 5, 6, 7, 1];
/** Tag or plate, plate only, tag only. */
const VERIFICATION_STYLE_OPTIONS: CarVerificationStyle[] = [3, 2, 1];
const CAR_TABS = ['details', 'traffic'] as const;
// A checkbox as a full-width tile, the height of an input, so it lines up with the fields beside it.
const checkTileClass = 'flex h-10 w-full cursor-pointer select-none items-center gap-2 rounded-lg border border-gray-200 px-3 text-sm text-gray-700 dark:border-gray-700 dark:text-gray-200';

export function CarFormDialog({ isOpen, car, personId, personDisplayName, lockPerson = false, save, onClose, onSaved }: CarFormDialogProps) {
  const { t } = useTranslation();
  const titleId = useId();
  const tabs = useFormTabs(titleId, CAR_TABS);
  const [selectedPersonId, setSelectedPersonId] = useState('');
  const [title, setTitle] = useState('');
  const [carType, setCarType] = useState<CarType>(1);
  const [plateType, setPlateType] = useState<CarPlateType>(0);
  const [plateParts, setPlateParts] = useState<string[]>(() => emptyPlateParts(0));
  /** A saved plate that does not fit its type's layout (typed as free text before): shown so it can be typed again. */
  const [unreadablePlate, setUnreadablePlate] = useState<string | null>(null);
  const [modelName, setModelName] = useState('');
  const [color, setColor] = useState('');
  const [tagNumber, setTagNumber] = useState('');
  const [verificationStyle, setVerificationStyle] = useState<CarVerificationStyle>(3);
  const [autoOpenDoor, setAutoOpenDoor] = useState(false);
  const [carDescription, setCarDescription] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [parkPlaceGroupIds, setParkPlaceGroupIds] = useState<string[]>([]);
  const [parkPlaceGroups, setParkPlaceGroups] = useState<ParkPlaceGroup[]>([]);
  const [isGroupPickerOpen, setIsGroupPickerOpen] = useState(false);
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
    setVerificationStyle(car?.verificationStyle ?? 3);
    setAutoOpenDoor(car?.autoOpenDoor ?? false);
    setCarDescription(car?.carDescription ?? '');
    setIsActive(car?.isActive ?? true);
    setParkPlaceGroupIds(car?.carParkPlaceGroups.map((group) => group.parkPlaceGroupId) ?? []);
    setIsGroupPickerOpen(false);
    setError(null);
  };

  useEffect(() => {
    if (isOpen) {
      reset();
      listParkPlaceGroups().then(setParkPlaceGroups).catch(() => setParkPlaceGroups([]));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, car]);

  const groupsById = new Map(parkPlaceGroups.map((group) => [group.id, group]));
  /** The chosen groups in the picker grid's order (priority, then title); one not in the list yet shows as «…». */
  const chosenGroups = parkPlaceGroupIds
    .map((id) => ({ id, title: groupsById.get(id)?.title ?? '…', priority: groupsById.get(id)?.priority ?? Number.MAX_SAFE_INTEGER }))
    .sort((first, second) => first.priority - second.priority || first.title.localeCompare(second.title))
    .map(({ id, title }) => ({ id, label: title }));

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
      carType: lockPerson ? 1 : carType,
      plateString: composePlate(plateType, plateParts),
      plateType,
      modelName: modelName || null,
      color: color || null,
      tagNumber: tagNumber || null,
      autoOpenDoor,
      carDescription: carDescription || null,
      startDateTime: null,
      endDateTime: null,
      verificationStyle,
      isActive,
      carParkPlaceGroups: parkPlaceGroupIds.map((parkPlaceGroupId) => ({ parkPlaceGroupId })),
    };

    try {
      if (save) {
        await save(payload, isEdit);
      } else if (isEdit) {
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
    <>
    <Dialog
      isOpen={isOpen}
      onClose={onClose}
      onRequestClose={onClose}
      width={720}
      aria={{ labelledby: titleId }}
      contentClassName="my-3 flex h-[min(44rem,calc(100dvh-1.5rem))] flex-col p-4 sm:my-2 sm:h-[min(44rem,calc(100dvh-1rem))] sm:px-6"
    >
      <h4 id={titleId} className="mb-3 shrink-0 pe-9">{isEdit ? withObjectName(t('cars.editTitle'), car?.title) : t('cars.addTitle')}</h4>

      <form onSubmit={handleSubmit} onInvalid={tabs.revealInvalidField} className="flex min-h-0 flex-1 flex-col">
        <FormTabList state={tabs} labelledBy={titleId} label={(tab) => t(`cars.formSections.${tab}`)} />

        <FormTabPanel state={tabs} tab="details">
          <FormContainer size="sm" className="space-y-2 [&_.form-label]:mb-1">
            <FormSection title={t('cars.formSections.car')}>
              <div className="grid min-w-0 gap-x-4 gap-y-3 @sm:col-span-2 @sm:grid-cols-2 @xl:grid-cols-3 [&>.form-item]:mb-0 [&>.form-item]:min-w-0">
                {!lockPerson && (
                  <FormItem label={t('cars.fields.carType')} htmlFor="carType">
                    {/* The type of a saved car cannot change (backend 19033). */}
                    <SearchableSelect id="carType" value={carType} disabled={isEdit}
                      onChange={(nextValue) => setCarType(Number(nextValue) as CarType)} allowEmpty={false}>
                      {(isEdit ? [carType] : NEW_CAR_TYPES).map((value) => (
                        <option key={value} value={value}>
                          {t(`cars.carTypes.${value}`)}
                        </option>
                      ))}
                    </SearchableSelect>
                  </FormItem>
                )}
                {/* A personal car belongs to a person, chosen on the person grid (one person). */}
                <FormItem label={t('cars.fields.person')} htmlFor="carPerson" asterisk className="@sm:col-span-2">
                  {isPersonFixed ? (
                    <Input id="carPerson" value={personDisplayName} disabled />
                  ) : (
                    <PersonPickerField id="carPerson" mode="single" required title={t('cars.fields.person')} profileKey="car-person-picker"
                      value={selectedPersonId ? [selectedPersonId] : []} onChange={(ids) => setSelectedPersonId(ids[0] ?? '')} />
                  )}
                </FormItem>
                <FormItem label={t('cars.fields.title')} htmlFor="carTitle" asterisk>
                  <Input id="carTitle" value={title} maxLength={200} onChange={(event) => setTitle(event.target.value)} required />
                </FormItem>
                <FormItem label={t('cars.fields.modelName')} htmlFor="carModelName">
                  <Input id="carModelName" value={modelName} maxLength={200} onChange={(event) => setModelName(event.target.value)} />
                </FormItem>
                <FormItem label={t('cars.fields.color')} htmlFor="carColor">
                  <Input id="carColor" value={color} maxLength={50} onChange={(event) => setColor(event.target.value)} />
                </FormItem>
                <div className="flex items-end">
                  <label className={checkTileClass}>
                    <input type="checkbox" checked={isActive} onChange={(event) => setIsActive(event.target.checked)} className="accent-primary" />
                    {t('cars.fields.isActive')}
                  </label>
                </div>
              </div>
            </FormSection>

            <FormSection title={t('cars.formSections.plate')}>
              <FormItem label={t('cars.fields.plateType')} htmlFor="carPlateType" className="@sm:col-span-2">
                <SearchableSelect id="carPlateType" value={plateType}
                  allowEmpty={false} onChange={(nextValue) => changePlateType(Number(nextValue) as CarPlateType)}>
                  {PLATE_TYPE_OPTIONS.map((value) => (
                    <option key={value} value={value}>
                      {t(`cars.plateTypes.${value}`)}
                    </option>
                  ))}
                </SearchableSelect>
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
          {/* Three titled sections, as on the details tab: parking, entry, notes. */}
          <FormContainer size="sm" className="space-y-2 [&_.form-label]:mb-1">
            <FormSection title={t('cars.formSections.parking')}>
              <FormItem label={t('cars.fields.parkPlaceGroups')} htmlFor="carParkPlaceGroups" className="@sm:col-span-2">
                <PickerField id="carParkPlaceGroups" mode="multiple" icon={HiOutlineSquares2X2} items={chosenGroups}
                  emptyText={t('cars.parkPlaceGroupPicker.none')} listLabel={t('cars.fields.parkPlaceGroups')}
                  onOpen={() => setIsGroupPickerOpen(true)}
                  onRemove={(groupId) => setParkPlaceGroupIds((ids) => ids.filter((id) => id !== groupId))} />
              </FormItem>
            </FormSection>

            <FormSection title={t('cars.formSections.entry')}>
              <FormItem label={t('cars.fields.tagNumber')} htmlFor="carTagNumber">
                <Input id="carTagNumber" dir="ltr" value={tagNumber} maxLength={100} onChange={(event) => setTagNumber(event.target.value)} />
              </FormItem>
              <FormItem label={t('cars.fields.verificationStyle')} htmlFor="carVerificationStyle">
                <SearchableSelect id="carVerificationStyle" value={verificationStyle} allowEmpty={false}
                  onChange={(nextValue) => setVerificationStyle(Number(nextValue) as CarVerificationStyle)}>
                  {VERIFICATION_STYLE_OPTIONS.map((value) => (
                    <option key={value} value={value}>
                      {t(`cars.verificationStyles.${value}`)}
                    </option>
                  ))}
                </SearchableSelect>
              </FormItem>
              <p className="text-xs text-gray-500 dark:text-gray-400 @sm:col-span-2">{t('cars.verificationStyleHint')}</p>
              <div className="flex items-end">
                <label className={checkTileClass}>
                  <input type="checkbox" checked={autoOpenDoor} onChange={(event) => setAutoOpenDoor(event.target.checked)} className="accent-primary" />
                  {t('cars.fields.autoOpenDoor')}
                </label>
              </div>
            </FormSection>

            <FormSection title={t('cars.formSections.notes')}>
              <FormItem label={t('cars.fields.carDescription')} htmlFor="carDescription" className="@sm:col-span-2">
                <Input id="carDescription" textArea rows={2} value={carDescription} onChange={(event) => setCarDescription(event.target.value)} />
              </FormItem>
            </FormSection>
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
    {isOpen && isGroupPickerOpen && (
      <ParkPlaceGroupPickerDialog
        selectedIds={parkPlaceGroupIds}
        onClose={() => setIsGroupPickerOpen(false)}
        onConfirm={(ids) => {
          setParkPlaceGroupIds(ids);
          setIsGroupPickerOpen(false);
        }}
      />
    )}
    </>
  );
}
