import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { ElevatorFloorGroup } from '../utils/elevatorFloorGroups';
import { CheckTree, type CheckTreeNode } from './CheckTree';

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

/**
 * Elevator floors in the app's one checkbox tree (`CheckTree`): each elevator (with its building) heads its floors; its own
 * checkbox chooses or clears all of them. A floor that is always free says so; it can be chosen like the others.
 */
export function ElevatorFloorChecklist({
  id, label, groups, selectedIds, onChange, isLoading = false, emptyText, notice,
}: ElevatorFloorChecklistProps) {
  const { t } = useTranslation();
  const nodes = useMemo<CheckTreeNode[]>(() => groups.map((group) => ({
    id: `elevator-${group.elevatorId}`,
    label: group.elevatorTitle,
    detail: group.buildingTitle || undefined,
    selectable: false,
    children: group.floors.map((floor) => ({
      id: floor.id,
      label: floor.title,
      detail: floor.isAlwaysFree ? `(${floor.actualFloorNumber}) ${t('elevators.floors.isAlwaysFree')}` : `(${floor.actualFloorNumber})`,
      children: [],
    })),
  })), [groups, t]);
  return (
    <CheckTree id={id} label={label} nodes={nodes} selectedIds={selectedIds} onChange={onChange}
      isLoading={isLoading} emptyText={emptyText} notice={notice} />
  );
}
