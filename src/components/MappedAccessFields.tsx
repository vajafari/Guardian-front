import { useTranslation } from 'react-i18next';
import { toElevatorFloorGroups, type MappedElevatorFloor } from '../utils/elevatorFloorGroups';
import { Spinner } from './ui';

/**
 * The locations and elevator floors given to a unit or space, as two full-width rows of a two-column details `<dl>`.
 * `null` lists are still loading (a spinner, or '—' once `failed`).
 */
export function MappedAccessFields({ locationsLabel, elevatorFloorsLabel, locations, elevatorFloors, failed }: {
  locationsLabel: string;
  elevatorFloorsLabel: string;
  locations: ReadonlyArray<{ locationId: string; locationTitle: string }> | null;
  elevatorFloors: readonly MappedElevatorFloor[] | null;
  failed: boolean;
}) {
  const { t } = useTranslation();
  const elevatorFloorGroups = elevatorFloors ? toElevatorFloorGroups([], elevatorFloors) : [];
  const pending = failed ? '—' : <Spinner size={16} />;

  return (
    <>
      <div className="col-span-2 min-w-0">
        <dt className="text-xs text-gray-500 dark:text-gray-400">{locationsLabel}</dt>
        <dd className="text-sm">
          {!locations ? pending : locations.length === 0 ? '—' : (
            <ul className="flex flex-wrap gap-1.5 pt-1">
              {locations.map((location) => (
                <li key={location.locationId} className="rounded-md bg-gray-100 px-2 py-0.5 dark:bg-gray-700"><bdi>{location.locationTitle}</bdi></li>
              ))}
            </ul>
          )}
        </dd>
      </div>

      <div className="col-span-2 min-w-0">
        <dt className="text-xs text-gray-500 dark:text-gray-400">{elevatorFloorsLabel}</dt>
        <dd className="text-sm">
          {!elevatorFloors ? pending : elevatorFloorGroups.length === 0 ? '—' : (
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
    </>
  );
}
