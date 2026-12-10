import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getBuildingUnitById } from '../api/buildingUnitService';
import { BuildingUnitError, type BuildingUnit, type BuildingUnitErrorCode } from '../types/buildingUnit';
import { toElevatorFloorGroups } from '../utils/elevatorFloorGroups';
import { Alert, Dialog, Spinner } from './ui';

interface BuildingUnitViewDialogProps {
  isOpen: boolean;
  unit: BuildingUnit | null;
  onClose: () => void;
}

export function BuildingUnitViewDialog({ isOpen, unit, onClose }: BuildingUnitViewDialogProps) {
  const { t } = useTranslation();
  // The units of a floor list come without their location and elevator-floor maps; GetById has them.
  // The result is kept with the unit it was loaded for, so another unit never shows it.
  const [loaded, setLoaded] = useState<{ source: BuildingUnit; details?: BuildingUnit; error?: BuildingUnitErrorCode } | null>(null);

  useEffect(() => {
    if (!isOpen || !unit) return;
    let isCurrent = true;
    getBuildingUnitById(unit.id)
      .then((details) => isCurrent && setLoaded({ source: unit, details }))
      .catch((err) => isCurrent && setLoaded({ source: unit, error: err instanceof BuildingUnitError ? err.code : 'load-failed' }));
    return () => {
      isCurrent = false;
    };
  }, [isOpen, unit]);

  if (!unit) {
    return null;
  }

  const current = loaded?.source === unit ? loaded : null;
  const details = current?.details ?? null;
  const loadError = current?.error ?? null;
  const shown = details ?? unit;
  const fields: Array<{ label: string; value: string }> = [
    { label: t('buildingUnits.fields.title'), value: String(shown.title) },
    { label: t('buildingUnits.fields.unitType'), value: t(`buildingUnits.unitTypes.${shown.unitType}`) },
    { label: t('buildingUnits.fields.buildingArea'), value: String(shown.buildingArea) },
    { label: t('buildingUnits.fields.residancePersons'), value: String(shown.residancePersons) },
    { label: t('buildingUnits.fields.telephoneNumbers'), value: shown.telephoneNumbers || '—' },
    { label: t('buildingUnits.fields.postalCode'), value: shown.postalCode || '—' },
    { label: t('buildingUnits.fields.isEmpty'), value: shown.isEmpty ? t('persons.detail.yes') : t('persons.detail.no') },
    { label: t('buildingUnits.fields.description'), value: shown.description || '—' },
  ];
  const elevatorFloorGroups = details ? toElevatorFloorGroups([], details.buildingUnitElevatorFloorsFullInfo) : [];

  return (
    <Dialog isOpen={isOpen} onClose={onClose} onRequestClose={onClose} width={560}>
      <h4 className="mb-4">{t('buildingUnits.viewTitle')}</h4>

      <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
        {fields.map((field) => (
          <div key={field.label} className="min-w-0">
            <dt className="text-xs text-gray-500 dark:text-gray-400">{field.label}</dt>
            <dd className="text-sm [overflow-wrap:anywhere]">{field.value}</dd>
          </div>
        ))}

        <div className="col-span-2 min-w-0">
          <dt className="text-xs text-gray-500 dark:text-gray-400">{t('buildingUnits.fields.locations')}</dt>
          <dd className="text-sm">
            {!details ? (
              loadError ? '—' : <Spinner size={16} />
            ) : details.buildingUnitLocationsFullInfo.length === 0 ? '—' : (
              <ul className="flex flex-wrap gap-1.5 pt-1">
                {details.buildingUnitLocationsFullInfo.map((location) => (
                  <li key={location.locationId} className="rounded-md bg-gray-100 px-2 py-0.5 dark:bg-gray-700"><bdi>{location.locationTitle}</bdi></li>
                ))}
              </ul>
            )}
          </dd>
        </div>

        <div className="col-span-2 min-w-0">
          <dt className="text-xs text-gray-500 dark:text-gray-400">{t('buildingUnits.fields.elevatorFloors')}</dt>
          <dd className="text-sm">
            {!details ? (
              loadError ? '—' : <Spinner size={16} />
            ) : elevatorFloorGroups.length === 0 ? '—' : (
              <ul className="space-y-1.5 pt-1">
                {elevatorFloorGroups.map((group) => (
                  <li key={group.elevatorId} className="flex min-w-0 flex-wrap items-center gap-1.5">
                    <span className="font-medium"><bdi>{group.elevatorTitle}</bdi>:</span>
                    {group.floors.map((floor) => (
                      <span key={floor.id} className="rounded-md bg-gray-100 px-2 py-0.5 dark:bg-gray-700"
                        title={`${t('elevators.floors.actualFloorNumber')}: ${floor.actualFloorNumber}`}>
                        <bdi>{floor.title}</bdi>
                      </span>
                    ))}
                  </li>
                ))}
              </ul>
            )}
          </dd>
        </div>
      </dl>

      {loadError && (
        <Alert type="danger" className="mt-4">{t(`buildingUnits.errors.${loadError}`)}</Alert>
      )}
    </Dialog>
  );
}
