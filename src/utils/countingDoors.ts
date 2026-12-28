import type { CountingIoType } from '../types/countingDoor';
import type { AccessLevelDoorFullInfo } from '../types/guardianControllerAccessLevel';

/**
 * The chosen counting doors that are doors of the level: a counting door is always one of the level's doors, so another level drops the
 * others. While the doors of the level are not known (`null`: being read, or not readable) the choice stays as it is.
 */
export function countingDoorIdsOfLevel(chosenIds: string[], levelDoors: readonly AccessLevelDoorFullInfo[] | null): string[] {
  return levelDoors ? chosenIds.filter((id) => levelDoors.some((door) => door.doorId === id)) : chosenIds;
}

/** Whether passes of a door are counted under a counted direction: a pass has the direction of its door, and 3 (both) counts every pass. */
export function isDoorCounted(door: AccessLevelDoorFullInfo, countingIoType: CountingIoType): boolean {
  return countingIoType === 3 || door.doorIoType === countingIoType;
}
