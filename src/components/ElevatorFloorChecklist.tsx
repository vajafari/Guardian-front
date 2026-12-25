import { useMemo } from 'react';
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
  /** Shows the chosen floors without changing them. */
  readOnly?: boolean;
}

/**
 * Elevator floors in the app's one checkbox tree (`CheckTree`): each elevator (with its building) heads its floors; its own
 * checkbox chooses or clears all of them.
 */
export function ElevatorFloorChecklist({
  id, label, groups, selectedIds, onChange, isLoading = false, emptyText, notice, readOnly,
}: ElevatorFloorChecklistProps) {
  const nodes = useMemo<CheckTreeNode[]>(() => groups.map((group) => ({
    id: `elevator-${group.elevatorId}`,
    label: group.elevatorTitle,
    detail: group.buildingTitle || undefined,
    selectable: false,
    children: group.floors.map((floor) => ({
      id: floor.id,
      label: floor.title,
      detail: `(${floor.actualFloorNumber})`,
      children: [],
    })),
  })), [groups]);
  return (
    <CheckTree id={id} label={label} nodes={nodes} selectedIds={selectedIds} onChange={onChange} readOnly={readOnly}
      isLoading={isLoading} emptyText={emptyText} notice={notice} />
  );
}
