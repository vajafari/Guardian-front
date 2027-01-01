import { useEffect, useId, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { getBuildingSpaceById } from '../api/buildingSpaceService';
import {
  acceptsVisitors, BuildingSpaceError, type BuildingSpaceDetails, type BuildingSpaceErrorCode, type BuildingSpaceFullInfo, type SpaceNature,
} from '../types/buildingSpace';
import { Alert, Dialog, Spinner } from './ui';
import { MappedElevatorFloorsField } from './MappedElevatorFloorsField';
import { useVisitorModule } from '../hooks/useVisitorModule';

interface BuildingSpaceViewDialogProps {
  space: BuildingSpaceFullInfo | null;
  onClose: () => void;
}

const EXCLUSIVE: SpaceNature = 1;

export function BuildingSpaceViewDialog({ space, onClose }: BuildingSpaceViewDialogProps) {
  const { t, i18n } = useTranslation();
  const titleId = useId();
  const hasVisitorModule = useVisitorModule();
  // The grid row has the titles but not the elevator-floor map and the counting doors; GetById has them.
  // The result is kept with the space it was loaded for, so another space never shows it.
  const [loaded, setLoaded] = useState<{ source: BuildingSpaceFullInfo; details?: BuildingSpaceDetails; error?: BuildingSpaceErrorCode } | null>(null);

  useEffect(() => {
    if (!space) return;
    let isCurrent = true;
    getBuildingSpaceById(space.id)
      .then((details) => isCurrent && setLoaded({ source: space, details }))
      .catch((err) => isCurrent && setLoaded({ source: space, error: err instanceof BuildingSpaceError ? err.code : 'load-failed' }));
    return () => {
      isCurrent = false;
    };
  }, [space]);

  if (!space) {
    return null;
  }

  const current = loaded?.source === space ? loaded : null;
  const details = current?.details ?? null;
  const loadError = current?.error ?? null;
  const hasVisitors = hasVisitorModule && acceptsVisitors(space.spaceType);
  const yesNo = (value: boolean) => (value ? t('persons.detail.yes') : t('persons.detail.no'));
  const pending = loadError ? '—' : <Spinner size={16} />;
  const countingDoors = details?.buildingSpaceCountingDoorsFullInfo ?? [];
  const countingDoorTitles = countingDoors.map((door) => `${door.deviceTitle} — ${door.doorTitle}`).join(i18n.dir() === 'rtl' ? '، ' : ', ');
  const fields: Array<{ label: string; value: ReactNode; wide?: boolean }> = [
    { label: t('buildingSpaces.fields.title'), value: space.title },
    { label: t('buildingSpaces.fields.spaceNumber'), value: space.spaceNumber },
    { label: t('buildingSpaces.fields.spaceType'), value: t(`buildingSpaces.spaceTypes.${space.spaceType}`) },
    { label: t('buildingSpaces.fields.spaceNature'), value: t(`buildingSpaces.spaceNatures.${space.spaceNature}`) },
    { label: t('buildingSpaces.fields.building'), value: space.buildingTitle },
    { label: t('buildingSpaces.fields.buildingFloor'), value: space.buildingFloorTitle || '—' },
    // Only an exclusive space has an owner and can be charged; only a shared one is reserved or joined.
    ...(space.spaceNature === EXCLUSIVE
      ? [
          { label: t('buildingSpaces.fields.ownerBuildingUnit'), value: space.ownerBuildingUnitTitle || t('buildingSpaces.ownedByBuilding') },
          { label: t('buildingSpaces.fields.isChargeable'), value: yesNo(space.isChargeable) },
        ]
      : [
          { label: t('buildingSpaces.fields.isReservable'), value: yesNo(space.isReservable) },
          { label: t('buildingSpaces.fields.isMembershipEnabled'), value: yesNo(space.isMembershipEnabled) },
        ]),
    { label: t('buildingSpaces.fields.area'), value: space.area != null ? String(space.area) : '—' },
    { label: t('buildingSpaces.fields.capacity'), value: space.capacity != null ? String(space.capacity) : '—' },
    { label: t('buildingSpaces.fields.accessLevel'), value: space.accessLevelTitle || t('accessLevels.picker.none') },
    ...(hasVisitors ? [{ label: t('buildingSpaces.fields.visitorAccessLevel'), value: space.visitorAccessLevelTitle || t('accessLevels.picker.none') }] : []),
    { label: t('buildingSpaces.fields.isActive'), value: yesNo(space.isActive) },
    // Only memberships have a traffic count; doors chosen before the membership was turned off are still there.
    ...(space.isMembershipEnabled || countingDoors.length > 0
      ? [
          { label: t('countingDoors.doors'), value: details ? countingDoorTitles || '—' : pending, wide: true },
          { label: t('countingDoors.ioType'), value: !details ? pending : details.countingIoType ? t(`countingDoors.ioTypes.${details.countingIoType}`) : '—', wide: true },
        ]
      : []),
    { label: t('buildingSpaces.fields.description'), value: space.description || '—', wide: true },
  ];

  return (
    <Dialog isOpen onClose={onClose} onRequestClose={onClose} width={680} aria={{ labelledby: titleId }}>
      <h4 id={titleId} className="mb-4 pe-9">{t('buildingSpaces.viewTitle')}</h4>

      <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
        {fields.map((field) => (
          <div key={field.label} className={field.wide ? 'col-span-2 min-w-0' : 'min-w-0'}>
            <dt className="text-xs text-gray-500 dark:text-gray-400">{field.label}</dt>
            <dd className="text-sm [overflow-wrap:anywhere]"><bdi>{field.value}</bdi></dd>
          </div>
        ))}

        <MappedElevatorFloorsField label={t('buildingSpaces.fields.elevatorFloors')}
          elevatorFloors={details?.buildingSpaceElevatorFloorsFullInfo ?? null} failed={Boolean(loadError)} />
        {hasVisitors && (
          <MappedElevatorFloorsField label={t('buildingSpaces.fields.visitorElevatorFloors')}
            elevatorFloors={details?.buildingSpaceVisitorElevatorFloorsFullInfo ?? null} failed={Boolean(loadError)} />
        )}
      </dl>

      {loadError && (
        <Alert type="danger" className="mt-4">{t(`buildingSpaces.errors.${loadError}`)}</Alert>
      )}
    </Dialog>
  );
}
