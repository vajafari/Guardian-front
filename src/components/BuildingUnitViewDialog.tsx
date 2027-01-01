import { useEffect, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getBuildingUnitById } from '../api/buildingUnitService';
import {
  BuildingUnitError, type BuildingUnit, type BuildingUnitErrorCode, type BuildingUnitFullInfo,
} from '../types/buildingUnit';
import { Alert, Dialog } from './ui';
import { MappedElevatorFloorsField } from './MappedElevatorFloorsField';
import { BuildingUnitSpaces } from './BuildingUnitSpaces';
import { useVisitorModule } from '../hooks/useVisitorModule';

interface BuildingUnitViewDialogProps {
  isOpen: boolean;
  /** A row of the units grid (`BuildingUnitFullInfo`) also shows the unit's building and floor. */
  unit: BuildingUnit | BuildingUnitFullInfo | null;
  onClose: () => void;
}

export function BuildingUnitViewDialog({ isOpen, unit, onClose }: BuildingUnitViewDialogProps) {
  const { t } = useTranslation();
  const titleId = useId();
  const hasVisitors = useVisitorModule();
  // The units of a floor list come without their elevator-floor map; GetById has it.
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
  const spaces = details?.spacesFullInfo ?? [];
  const fields: Array<{ label: string; value: string }> = [
    ...('floorTitle' in unit ? [
      { label: t('buildingUnits.fields.building'), value: unit.buildingTitle || '—' },
      { label: t('buildingUnits.fields.buildingFloor'), value: unit.floorTitle || '—' },
    ] : []),
    { label: t('buildingUnits.fields.title'), value: String(shown.title) },
    { label: t('buildingUnits.fields.unitType'), value: t(`buildingUnits.unitTypes.${shown.unitType}`) },
    { label: t('buildingUnits.fields.buildingArea'), value: String(shown.buildingArea) },
    { label: t('buildingUnits.fields.residancePersons'), value: String(shown.residancePersons) },
    { label: t('buildingUnits.fields.telephoneNumbers'), value: shown.telephoneNumbers || '—' },
    { label: t('buildingUnits.fields.postalCode'), value: shown.postalCode || '—' },
    { label: t('buildingUnits.fields.isEmpty'), value: shown.isEmpty ? t('persons.detail.yes') : t('persons.detail.no') },
    // The title of the level comes with the lists, not with GetById.
    { label: t('buildingUnits.fields.accessLevel'), value: unit.accessLevelTitle || t('accessLevels.picker.none') },
    ...(hasVisitors ? [{ label: t('buildingUnits.fields.visitorAccessLevel'), value: unit.visitorAccessLevelTitle || t('accessLevels.picker.none') }] : []),
    { label: t('buildingUnits.fields.description'), value: shown.description || '—' },
  ];

  return (
    <Dialog isOpen={isOpen} onClose={onClose} onRequestClose={onClose} width={680} aria={{ labelledby: titleId }}
      contentClassName="my-4 flex max-h-[calc(100dvh-2rem)] flex-col sm:my-6 sm:max-h-[calc(100dvh-3rem)]">
      <h4 id={titleId} className="mb-4 shrink-0">{t('buildingUnits.viewTitle')}</h4>

      {/* The unit's spaces can make the dialog long: its body scrolls, the heading stays. */}
      <div className="min-h-0 flex-1 overflow-y-auto pe-1">
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
          {fields.map((field) => (
            <div key={field.label} className="min-w-0">
              <dt className="text-xs text-gray-500 dark:text-gray-400">{field.label}</dt>
              <dd className="text-sm [overflow-wrap:anywhere]">{field.value}</dd>
            </div>
          ))}

          <MappedElevatorFloorsField label={t('buildingUnits.fields.elevatorFloors')}
            elevatorFloors={details?.buildingUnitElevatorFloorsFullInfo ?? null} failed={Boolean(loadError)} />
          {hasVisitors && (
            <MappedElevatorFloorsField label={t('buildingUnits.fields.visitorElevatorFloors')}
              elevatorFloors={details?.buildingUnitVisitorElevatorFloorsFullInfo ?? null} failed={Boolean(loadError)} />
          )}
        </dl>

        {spaces.length > 0 && (
          <section className="mt-6">
            <h5 className="mb-3">{t('buildingUnits.spaces.title')}</h5>
            <BuildingUnitSpaces spaces={spaces} />
          </section>
        )}

        {loadError && (
          <Alert type="danger" className="mt-4">{t(`buildingUnits.errors.${loadError}`)}</Alert>
        )}
      </div>
    </Dialog>
  );
}
