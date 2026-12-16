import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { getBuildingSpaceById } from '../api/buildingSpaceService';
import type { BuildingSpaceDetails } from '../types/buildingSpace';
import type { BuildingUnitSpace } from '../types/buildingUnit';
import { Spinner } from './ui';
import { MappedAccessFields } from './MappedAccessFields';
import { sortSpaces } from '../utils/buildingOrder';

/** A titled group of read-only fields of a space card; the fields sit in two columns, four in a wide card. */
function SpaceGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="min-w-0">
      <h6 className="mb-2 text-xs font-semibold text-primary">{title}</h6>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 @lg:grid-cols-4">{children}</dl>
    </section>
  );
}

function SpaceField({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }) {
  return (
    <div className={wide ? 'col-span-2 min-w-0 @lg:col-span-4' : 'min-w-0'}>
      <dt className="text-xs text-gray-500 dark:text-gray-400">{label}</dt>
      <dd className="text-sm [overflow-wrap:anywhere]"><bdi>{children}</bdi></dd>
    </div>
  );
}

const CHIP = 'rounded-md px-2 py-0.5 text-xs font-medium';

/** One space the unit owns: its details in groups. The locations and elevator floors are read from the space itself. */
function UnitSpaceCard({ space }: { space: BuildingUnitSpace }) {
  const { t } = useTranslation();
  // Kept with the space it was loaded for, so a reused card never shows another space's maps.
  const [loaded, setLoaded] = useState<{ spaceId: string; details?: BuildingSpaceDetails; failed?: boolean } | null>(null);

  useEffect(() => {
    let isCurrent = true;
    getBuildingSpaceById(space.id)
      .then((details) => isCurrent && setLoaded({ spaceId: space.id, details }))
      .catch(() => isCurrent && setLoaded({ spaceId: space.id, failed: true }));
    return () => {
      isCurrent = false;
    };
  }, [space.id]);

  const current = loaded?.spaceId === space.id ? loaded : null;
  const yesNo = (value: boolean) => (value ? t('persons.detail.yes') : t('persons.detail.no'));
  const none = '—';

  return (
    <article className="@container min-w-0 overflow-hidden rounded-xl border border-gray-200 dark:border-gray-700"
      aria-label={space.title}>
      <header className="flex flex-wrap items-center gap-2 border-b border-gray-200 bg-gray-50 px-4 py-3 dark:border-gray-700 dark:bg-gray-800/60">
        <h5 className="min-w-0 text-sm font-semibold [overflow-wrap:anywhere]"><bdi>{space.title}</bdi></h5>
        <span className={`${CHIP} bg-primary-subtle text-primary`}>{t(`buildingSpaces.spaceTypes.${space.spaceType}`)}</span>
        <span className={`${CHIP} ${space.isActive ? 'bg-success-subtle text-success' : 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300'}`}>
          {space.isActive ? t('buildingSpaces.fields.isActive') : t('buildingUnits.spaces.inactive')}
        </span>
      </header>

      <div className="space-y-4 p-4">
        <SpaceGroup title={t('buildingUnits.spaces.groups.general')}>
          <SpaceField label={t('buildingSpaces.fields.spaceNumber')}>{space.spaceNumber}</SpaceField>
          <SpaceField label={t('buildingSpaces.fields.spaceType')}>{t(`buildingSpaces.spaceTypes.${space.spaceType}`)}</SpaceField>
          <SpaceField label={t('buildingSpaces.fields.spaceNature')}>{t(`buildingSpaces.spaceNatures.${space.spaceNature}`)}</SpaceField>
          <SpaceField label={t('buildingSpaces.fields.isActive')}>{yesNo(space.isActive)}</SpaceField>
        </SpaceGroup>

        <SpaceGroup title={t('buildingUnits.spaces.groups.placement')}>
          <SpaceField label={t('buildingSpaces.fields.building')}>{space.buildingTitle || none}</SpaceField>
          <SpaceField label={t('buildingSpaces.fields.buildingFloor')}>{space.buildingFloorTitle || none}</SpaceField>
        </SpaceGroup>

        <SpaceGroup title={t('buildingUnits.spaces.groups.capacity')}>
          <SpaceField label={t('buildingSpaces.fields.area')}>{space.area != null ? space.area : none}</SpaceField>
          <SpaceField label={t('buildingSpaces.fields.capacity')}>{space.capacity != null ? space.capacity : none}</SpaceField>
          <SpaceField label={t('buildingSpaces.fields.isChargeable')}>{yesNo(space.isChargeable)}</SpaceField>
        </SpaceGroup>

        <section className="min-w-0">
          <h6 className="mb-2 text-xs font-semibold text-primary">{t('buildingUnits.spaces.groups.access')}</h6>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
            <MappedAccessFields
              locationsLabel={t('buildingSpaces.fields.locations')}
              elevatorFloorsLabel={t('buildingSpaces.fields.elevatorFloors')}
              locations={current?.details?.buildingSpaceLocationsFullInfo ?? null}
              elevatorFloors={current?.details?.buildingSpaceElevatorFloorsFullInfo ?? null}
              failed={Boolean(current?.failed)}
            />
          </dl>
          {current?.failed && (
            <p role="alert" className="mt-2 text-xs text-error">{t('buildingUnits.spaces.accessLoadError')}</p>
          )}
        </section>

        {space.description && (
          <SpaceGroup title={t('buildingUnits.spaces.groups.description')}>
            <SpaceField label={t('buildingSpaces.fields.description')} wide>{space.description}</SpaceField>
          </SpaceGroup>
        )}
      </div>
    </article>
  );
}

/** The spaces a unit owns, one card each, for the unit form's tab and the unit view dialog. Read-only. `null` = still loading. */
export function BuildingUnitSpaces({ spaces }: { spaces: readonly BuildingUnitSpace[] | null }) {
  const { t } = useTranslation();

  if (spaces === null) {
    return <div className="flex justify-center py-10"><Spinner size={28} /></div>;
  }
  if (spaces.length === 0) {
    return <p className="py-6 text-center text-sm text-gray-500 dark:text-gray-400">{t('buildingUnits.spaces.empty')}</p>;
  }

  const ordered = sortSpaces(spaces);

  return (
    <div className="space-y-4">
      <p className="text-sm text-gray-500 dark:text-gray-400">{t('buildingUnits.spaces.summary', { count: ordered.length })}</p>
      {ordered.map((space) => <UnitSpaceCard key={space.id} space={space} />)}
    </div>
  );
}
