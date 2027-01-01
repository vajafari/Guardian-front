import { useTranslation } from 'react-i18next';
import { HiOutlinePlus, HiOutlineTrash } from 'react-icons/hi';
import { getMyParkPlaceGroups } from '../api/visitorFormService';
import type { CarPlateType } from '../types/car';
import type { VisitorFormPlace } from '../types/visitorForm';
import { PLATE_TYPE_OPTIONS, convertPlateParts, emptyPlateParts, plateDisplayText } from '../utils/carPlate';
import type { VisitorCarField } from '../utils/visitorForm';
import { CarPlateInput } from './CarPlateInput';
import { ParkPlaceGroupField } from './ParkPlaceGroupField';
import { SearchableSelect } from './SearchableSelect';
import { Button, FormItem } from './ui';

interface VisitorCarFieldsProps {
  isResident: boolean;
  /** Where the guest goes. Its building has the group that the cars get when nobody chooses another one. */
  place: VisitorFormPlace | undefined;
  cars: readonly VisitorCarField[];
  onCarsChange: (cars: VisitorCarField[]) => void;
  /** '' = the group of the building. */
  parkPlaceGroupId: string;
  /** The group of the saved form: the user may have no access to its parking. */
  savedGroup: { id: string; title: string | null; parkingTitle: string | null } | null;
  onParkPlaceGroupChange: (parkPlaceGroupId: string) => void;
}

/** The cars of a guest, each with its plate only, and the park place group that all of them count in. A saved car is only shown or taken off. */
export function VisitorCarFields({ isResident, place, cars, onCarsChange, parkPlaceGroupId, savedGroup, onParkPlaceGroupChange }: VisitorCarFieldsProps) {
  const { t } = useTranslation();
  const acceptsCars = place?.acceptsVisitorCars ?? false;
  const buildingGroup = place?.visitorParkPlaceGroupId
    ? { id: place.visitorParkPlaceGroupId, title: place.visitorParkPlaceGroupTitle, parkingTitle: place.visitorParkingTitle } : null;
  const groupId = parkPlaceGroupId || buildingGroup?.id || '';

  const change = (key: number, values: Partial<VisitorCarField>) => onCarsChange(cars.map((car) => (car.key === key ? { ...car, ...values } : car)));
  const add = () => onCarsChange([...cars, { key: Math.max(0, ...cars.map(({ key }) => key)) + 1, savedPlate: null, plateType: 0, parts: emptyPlateParts(0) }]);

  return (
    <>
      <p className="text-xs text-gray-500 dark:text-gray-400 @sm:col-span-2">{t(acceptsCars ? 'visitorForms.carsHint' : 'visitorForms.carsNotAccepted')}</p>

      {cars.length > 0 && (
        <ul className="space-y-3 @sm:col-span-2">
          {cars.map((car, index) => {
            const title = t('visitorForms.carNumber', { number: index + 1 });
            const idOf = (field: string) => `visitorFormCar${car.key}${field}`;
            return (
              <li key={car.key} className="min-w-0 rounded-lg border border-gray-200 p-3 dark:border-gray-700">
                <div className="flex items-center gap-3">
                  <span className="text-sm font-semibold">{title}</span>
                  {car.savedPlate !== null && (
                    <span className="min-w-0 text-sm [overflow-wrap:anywhere]">
                      <bdi dir="ltr" className="font-semibold">{plateDisplayText(car.savedPlate)}</bdi>
                      <span className="text-gray-500 dark:text-gray-400"> · {t(`cars.plateTypes.${car.plateType}`)}</span>
                    </span>
                  )}
                  <Button type="button" variant="plain" size="xs" className="ms-auto shrink-0" icon={<HiOutlineTrash />}
                    aria-label={t('visitorForms.removeCar', { car: title })} title={t('visitorForms.removeCar', { car: title })}
                    onClick={() => onCarsChange(cars.filter(({ key }) => key !== car.key))} />
                </div>
                {car.savedPlate === null && (
                  <div className="mt-2 grid min-w-0 gap-x-5 gap-y-3 @sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] [&>.form-item]:mb-0 [&>.form-item]:min-w-0">
                    <FormItem label={t('cars.fields.plateType')} htmlFor={idOf('PlateType')}>
                      <SearchableSelect id={idOf('PlateType')} value={car.plateType} allowEmpty={false}
                        options={PLATE_TYPE_OPTIONS.map((type) => ({ value: String(type), label: t(`cars.plateTypes.${type}`) }))}
                        onChange={(value) => {
                          const plateType = Number(value) as CarPlateType;
                          change(car.key, { plateType, parts: convertPlateParts(car.plateType, plateType, car.parts) });
                        }} />
                    </FormItem>
                    <FormItem label={t('cars.fields.plateString')} htmlFor={idOf('Plate')} asterisk>
                      <CarPlateInput id={idOf('Plate')} plateType={car.plateType} parts={car.parts} onChange={(parts) => change(car.key, { parts })} />
                    </FormItem>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {acceptsCars && (
        <div className="@sm:col-span-2">
          <Button type="button" size="sm" icon={<HiOutlinePlus />} onClick={add}>{t('visitorForms.addCar')}</Button>
        </div>
      )}

      {cars.length > 0 && (
        <ParkPlaceGroupField id="visitorFormParkPlaceGroup" label={t('visitorForms.fields.parkPlaceGroup')} className="@sm:col-span-2"
          value={groupId} onChange={onParkPlaceGroupChange}
          read={isResident ? getMyParkPlaceGroups : undefined}
          knownGroup={savedGroup ?? buildingGroup} allowEmpty={!buildingGroup} hideWithoutChoices={isResident}
          hint={t(!groupId ? 'visitorForms.parkPlaceGroupNone' : isResident ? 'visitorForms.parkPlaceGroupResidentHint' : 'visitorForms.parkPlaceGroupHint')} />
      )}
    </>
  );
}
