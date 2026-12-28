import type { Elevator } from '../types/elevator';

export interface ElevatorFloorGroup {
  elevatorId: string;
  elevatorTitle: string;
  /** The elevator's building, to tell same-named elevators apart; unknown for a mapped floor whose elevator is not in the list. */
  buildingTitle?: string;
  /** `isAlwaysFree` is unknown for a mapped floor whose elevator is not in the list. */
  floors: Array<{ id: string; title: string; actualFloorNumber: number; isAlwaysFree?: boolean }>;
}

/** An elevator floor already mapped to the entity, as the backend's *ElevatorFloorFullInfo rows give it. */
export interface MappedElevatorFloor {
  elevatorFloorId: string;
  elevatorId: string;
  elevatorTitle: string;
  elevatorFloorTitle: string;
  actualFloorNumber: number;
}

/**
 * The elevators to pick from, each with its floors in floor order, sorted by building and title. Floors already mapped
 * but missing from `elevators` (e.g. the elevator list could not be loaded) are added, so they stay visible and can
 * still be removed.
 */
export function toElevatorFloorGroups(
  elevators: ReadonlyArray<Elevator & { buildingTitle?: string }>,
  mapped: readonly MappedElevatorFloor[],
): ElevatorFloorGroup[] {
  const groups = new Map<string, ElevatorFloorGroup>(elevators.map((elevator) => [elevator.id, {
    elevatorId: elevator.id,
    elevatorTitle: elevator.title,
    buildingTitle: elevator.buildingTitle,
    floors: elevator.elevatorFloors.map(({ id, title, actualFloorNumber, isAlwaysFree }) => ({ id, title, actualFloorNumber, isAlwaysFree })),
  }]));
  for (const row of mapped) {
    const group = groups.get(row.elevatorId) ?? { elevatorId: row.elevatorId, elevatorTitle: row.elevatorTitle, floors: [] };
    if (!group.floors.some((floor) => floor.id === row.elevatorFloorId)) {
      group.floors.push({ id: row.elevatorFloorId, title: row.elevatorFloorTitle, actualFloorNumber: row.actualFloorNumber });
    }
    groups.set(row.elevatorId, group);
  }
  return [...groups.values()]
    .map((group) => ({ ...group, floors: [...group.floors].sort((a, b) => a.actualFloorNumber - b.actualFloorNumber) }))
    .sort((a, b) => (a.buildingTitle ?? '').localeCompare(b.buildingTitle ?? '') || a.elevatorTitle.localeCompare(b.elevatorTitle));
}
