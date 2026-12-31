import type { IconType } from 'react-icons';
import { HiOutlineFingerPrint, HiOutlineSwitchVertical, HiOutlineVideoCamera } from 'react-icons/hi';
import type { PickerItem } from '../components/PickerField';
import { ELEVATOR_DOOR, PARKING_DOOR, type BuildingDoorBase, type BuildingDoorTitles, type DoorUsage } from '../types/buildingDoor';

/** What a door is connected to besides the ports of its board. Each is defined on its own page and only chosen for the door. */
export const EQUIPMENT_KINDS = ['reader', 'camera', 'elevator'] as const;
export type EquipmentKind = typeof EQUIPMENT_KINDS[number];
/** What reads for a door. In the board designer these two stand on the canvas; an elevator is only a setting of its door. */
export const READER_KINDS = ['reader', 'camera'] as const satisfies readonly EquipmentKind[];
export type ReaderKind = typeof READER_KINDS[number];

export const EQUIPMENT_ICONS: Record<EquipmentKind, IconType> = {
  reader: HiOutlineFingerPrint, camera: HiOutlineVideoCamera, elevator: HiOutlineSwitchVertical,
};

/** The field of a door that keeps the id of its reader, camera or elevator. */
export const EQUIPMENT_FIELDS = {
  reader: 'readerDeviceId', camera: 'readerCameraId', elevator: 'elevatorId',
} as const satisfies Record<EquipmentKind, keyof BuildingDoorBase>;

const TITLE_FIELDS = {
  reader: 'readerDeviceTitle', camera: 'readerCameraTitle', elevator: 'elevatorTitle',
} as const satisfies Record<EquipmentKind, keyof BuildingDoorTitles>;

/** A camera is only for a parking door and an elevator only for an elevator door; a reader is for every door. */
export function fitsDoorUsage(kind: EquipmentKind, usage: DoorUsage): boolean {
  return kind === 'reader' || usage === (kind === 'camera' ? PARKING_DOOR : ELEVATOR_DOOR);
}

/** Only a parking door may be read by its camera alone. */
export function needsReaderDevice({ doorUsage, readerCameraId }: Pick<BuildingDoorBase, 'doorUsage' | 'readerCameraId'>): boolean {
  return doorUsage !== PARKING_DOOR || !readerCameraId;
}

/**
 * The reader, camera or elevator of a saved door, for its picker field. The title comes with the door, so it is known also when the user
 * may not see the record itself.
 */
export function savedEquipment(door: BuildingDoorBase & BuildingDoorTitles | null | undefined, kind: EquipmentKind): PickerItem[] {
  const id = door?.[EQUIPMENT_FIELDS[kind]];
  return id ? [{ id, label: door[TITLE_FIELDS[kind]] ?? '—' }] : [];
}
