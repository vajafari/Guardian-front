import { useTranslation } from 'react-i18next';
import type { ElevatorFullInfo } from '../types/elevator';
import type { ElevatorFloorPersonFullInfo } from '../types/elevatorFloorPerson';
import { toElevatorFloorGroups } from '../utils/elevatorFloorGroups';
import { ElevatorFloorChecklist } from './ElevatorFloorChecklist';
import { Alert, Button } from './ui';

/**
 * The elevator floors given to the person by hand, as checkboxes per elevator; saved with the person (Elevator/SavePersonElevatorFloors).
 * Floors the person gets through a contract are not listed here (they follow the contract's unit or space).
 */
export function PersonElevatorFloorsTab({ elevators, elevatorsFailed, mapped, mappedFailed, onRetry, selectedIds, onChange, isLoading,
  readOnly, isDirty }: {
  elevators: readonly ElevatorFullInfo[];
  /** The elevator list could not be loaded: only the person's own floors are shown. */
  elevatorsFailed: boolean;
  mapped: readonly ElevatorFloorPersonFullInfo[];
  /** The person's floors could not be loaded: nothing can be changed (saving would remove them). */
  mappedFailed: boolean;
  onRetry: () => void;
  selectedIds: readonly string[];
  onChange: (ids: string[]) => void;
  isLoading: boolean;
  readOnly: boolean;
  isDirty: boolean;
}) {
  const { t } = useTranslation();

  if (mappedFailed) {
    return (
      <Alert type="danger">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span>{t('persons.elevatorFloors.loadError')}</span>
          <Button type="button" size="xs" onClick={onRetry}>{t('persons.retry')}</Button>
        </div>
      </Alert>
    );
  }

  // The person's rows carry no floor title: a floor of an elevator missing from the list is shown by its number.
  const groups = toElevatorFloorGroups(elevators, mapped.map((row) => ({
    elevatorFloorId: row.elevatorFloorId,
    elevatorId: row.elevatorId,
    elevatorTitle: row.elevatorTitle,
    elevatorFloorTitle: String(row.actualFloorNumber),
    actualFloorNumber: row.actualFloorNumber,
  })));

  return (
    <div>
      <p className="mb-3 text-sm text-gray-500 dark:text-gray-400">
        {t(readOnly ? 'persons.elevatorFloors.hintReadOnly' : 'persons.elevatorFloors.hint')}
      </p>
      {isDirty && <Alert type="info" className="mb-3">{t('persons.elevatorFloors.unsaved')}</Alert>}
      <fieldset disabled={readOnly} className="min-w-0 disabled:opacity-70">
        <ElevatorFloorChecklist
          id="personElevatorFloors"
          label={t('persons.elevatorFloors.label')}
          groups={groups}
          selectedIds={selectedIds}
          onChange={onChange}
          isLoading={isLoading}
          emptyText={t('persons.elevatorFloors.empty')}
          notice={elevatorsFailed ? t('persons.elevatorFloors.elevatorsLoadError') : null}
        />
      </fieldset>
    </div>
  );
}
