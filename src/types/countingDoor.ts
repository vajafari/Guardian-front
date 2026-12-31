/**
 * IoTypeEnumeration for the passes that a traffic count counts: 1 entry, 2 exit, 3 both. A pass has the direction of its door. 3 counts every
 * pass, also the passes of a door without a direction.
 */
export type CountingIoType = 1 | 2 | 3;

/** Every value, in the order the forms and filters list them. */
export const COUNTING_IO_TYPE_OPTIONS: readonly CountingIoType[] = [1, 2, 3];

/**
 * A counting door of a temporary access or of a space with its titles: `countingDoorsFullInfo` / `buildingSpaceCountingDoorsFullInfo`
 * of their GetById. Only the doors the user may see are in it; a save keeps the others.
 */
export interface CountingDoorFullInfo {
  doorId: string;
  doorNumber: number;
  doorTitle: string;
  deviceId: string;
  deviceNumber: number;
  deviceTitle: string;
}
