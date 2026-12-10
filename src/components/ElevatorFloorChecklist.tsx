import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlineOfficeBuilding } from 'react-icons/hi';
import type { ElevatorFloorGroup } from '../utils/elevatorFloorGroups';
import { Alert, Spinner } from './ui';

interface ElevatorFloorChecklistProps {
  id: string;
  label: string;
  groups: readonly ElevatorFloorGroup[];
  selectedIds: readonly string[];
  onChange: (selected: string[]) => void;
  isLoading?: boolean;
  /** Shown when there is no elevator to pick from. */
  emptyText: string;
  /** A warning above the list, e.g. when the elevator list could not be loaded. */
  notice?: string | null;
}

/** Checkboxes for the floors of each elevator, grouped by elevator. */
export function ElevatorFloorChecklist({
  id, label, groups, selectedIds, onChange, isLoading = false, emptyText, notice,
}: ElevatorFloorChecklistProps) {
  const { t } = useTranslation();
  const headingId = useId();
  const selected = new Set(selectedIds);

  const toggle = (floorId: string, checked: boolean) => {
    onChange(checked ? [...selectedIds, floorId] : selectedIds.filter((selectedId) => selectedId !== floorId));
  };

  return (
    <fieldset id={id} aria-busy={isLoading || undefined}
      className="min-w-0 rounded-lg border border-gray-200 px-4 pb-4 pt-1 dark:border-gray-700">
      <legend className="px-1 text-sm font-semibold">{label}</legend>
      {notice && <Alert type="warning" showIcon className="mb-3 mt-2">{notice}</Alert>}
      {isLoading ? (
        <div className="flex justify-center py-6"><Spinner size={24} /></div>
      ) : groups.length === 0 ? (
        <p className="py-4 text-center text-sm text-gray-500 dark:text-gray-400">{emptyText}</p>
      ) : (
        // One section per elevator, separated by a rule; a nested fieldset would put each title on a border line.
        <div className="divide-y divide-gray-100 dark:divide-gray-700">
          {groups.map((group, index) => (
            <div key={group.elevatorId} role="group" aria-labelledby={`${headingId}-${index}`} className="min-w-0 py-3 last:pb-0">
              <div id={`${headingId}-${index}`} className="mb-2.5 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
                <bdi className="text-sm font-semibold text-gray-900 dark:text-gray-100">{group.elevatorTitle}</bdi>
                {group.buildingTitle && (
                  <span className="flex min-w-0 items-center gap-1 text-xs text-gray-500 dark:text-gray-400">
                    <HiOutlineOfficeBuilding aria-hidden="true" className="shrink-0 text-sm" />
                    <bdi className="min-w-0 truncate">{group.buildingTitle}</bdi>
                  </span>
                )}
              </div>
              {group.floors.length === 0 ? (
                <p className="text-sm text-gray-500 dark:text-gray-400">{t('elevators.floorsEmpty')}</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {group.floors.map((floor) => (
                    <label key={floor.id}
                      title={`${t('elevators.floors.actualFloorNumber')}: ${floor.actualFloorNumber}`}
                      className="flex min-w-0 cursor-pointer items-center gap-2 rounded-md border border-gray-200 px-2.5 py-1.5 text-sm hover:bg-gray-50 has-[:checked]:border-primary has-[:checked]:bg-primary-subtle has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-primary dark:border-gray-600 dark:hover:bg-gray-700">
                      <input type="checkbox" className="shrink-0 accent-primary" checked={selected.has(floor.id)}
                        onChange={(event) => toggle(floor.id, event.target.checked)} />
                      <bdi className="min-w-0 [overflow-wrap:anywhere]">{floor.title}</bdi>
                      <span className="shrink-0 text-xs text-gray-500 tabular-nums dark:text-gray-400">({floor.actualFloorNumber})</span>
                    </label>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </fieldset>
  );
}
