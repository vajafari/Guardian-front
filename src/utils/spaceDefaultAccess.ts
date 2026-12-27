import type { Building } from '../types/building';
import type { BuildingFloor } from '../types/buildingFloor';
import type { SpaceType } from '../types/buildingSpace';
import type { Elevator } from '../types/elevator';

/** The kinds of space that get elevator floors by themselves: a parking and a storage room. */
export const SPACE_TYPES_WITH_DEFAULT_ACCESS: readonly SpaceType[] = [1, 2];

export interface SpaceDefaultAccess {
  /** The floors of the building's elevators that stop at the floor of the space. */
  elevatorFloorIds: string[];
  /** How many elevators the building has, to tell when there is none. */
  elevatorCount: number;
}

/**
 * The elevator floors a new space gets by its type: the floor of each of the building's elevators that stops at the floor of the space
 * (none while the space has no floor). `null` when the type has no rule or no building is chosen. The doors of a space are not guessed:
 * they come from its access level.
 */
export function spaceDefaultAccess({ spaceType, building, floor, elevators }: {
  spaceType: SpaceType;
  building: Pick<Building, 'id'> | undefined;
  floor: Pick<BuildingFloor, 'floorActualNumber'> | undefined;
  elevators: readonly Elevator[];
}): SpaceDefaultAccess | null {
  if (!building || !SPACE_TYPES_WITH_DEFAULT_ACCESS.includes(spaceType)) return null;

  const buildingElevators = elevators.filter((elevator) => elevator.buildingId === building.id);
  return {
    elevatorFloorIds: floor
      ? buildingElevators.flatMap((elevator) => elevator.elevatorFloors
        .filter((elevatorFloor) => elevatorFloor.actualFloorNumber === floor.floorActualNumber)
        .map((elevatorFloor) => elevatorFloor.id))
      : [],
    elevatorCount: buildingElevators.length,
  };
}

/** `current` with the ids of `extra` added (each once). */
export const withIds = (current: readonly string[], extra: readonly string[]) => [...new Set([...current, ...extra])];
