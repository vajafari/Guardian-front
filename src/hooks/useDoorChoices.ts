import { useEffect, useState } from 'react';
import { listPlateCameras } from '../api/cameraService';
import { listAllDevices } from '../api/deviceService';
import { listElevators } from '../api/elevatorService';
import { listParkings } from '../api/parkingService';
import type { EquipmentChoices } from '../components/EquipmentPicker';
import type { SearchableSelectOption } from '../components/SearchableSelect';
import { useApplicationInfo } from '../context/useApplicationInfo';
import { hasFlag, MODULE_ELEVATOR, MODULE_PARKING } from '../types/applicationInfo';
import { DOOR_USAGE_OPTIONS, ELEVATOR_DOOR, PARKING_DOOR, type BuildingDoor, type DoorUsage } from '../types/buildingDoor';
import type { CameraListItem } from '../types/camera';
import { deviceKindOf, type DeviceFullInfo } from '../types/device';
import type { ElevatorFullInfo } from '../types/elevator';
import type { ParkingFullInfo } from '../types/parking';
import { toCameraCells } from '../utils/cameraGrid';
import { toDeviceGridCells } from '../utils/deviceGrid';
import type { EquipmentKind } from '../utils/doorEquipment';
import { toElevatorGridCells } from '../utils/elevatorGrid';

interface DoorLists {
  boards: readonly DeviceFullInfo[];
  /** Every device that is not a board, each with its place and the door it reads for. */
  readers: readonly DeviceFullInfo[];
  /** The plate recognition cameras, each with its place and the door it reads for. */
  plateCameras: readonly CameraListItem[];
  elevators: readonly ElevatorFullInfo[];
  parkings: readonly ParkingFullInfo[];
}

/** A reader or a plate camera with the door it reads for. */
export type DoorReader = Pick<DeviceFullInfo, 'id' | 'title' | 'doorId' | 'doorTitle'>;
export type EquipmentPickers = { [K in EquipmentKind]: EquipmentChoices<K> };

export interface DoorChoices extends DoorLists {
  status: 'loading' | 'ready' | 'failed';
  retry: () => void;
  /**
   * The choices of the two drop-downs of one door: its usage and its parking. What the saved door has now is always among them, also when
   * the licence does not allow it any more or the user may not see it.
   */
  of: (saved: Pick<BuildingDoor, 'doorUsage' | 'parkingId' | 'parkingTitle'> | null) => { usages: DoorUsage[]; parkings: SearchableSelectOption[] };
  /**
   * The rows of the pickers of readers, plate cameras and elevators. A reader or a camera reads for only one door. `doorOf` answers which
   * door that is, or null when it is free. When that door keeps it, `refusal` is the text that tells the user why it cannot be chosen.
   */
  pickers: (doorOf: (reader: DoorReader, kind: EquipmentKind) => { id: string; title: string; refusal?: string } | null) => EquipmentPickers;
}

const NO_LISTS: DoorLists = { boards: [], readers: [], plateCameras: [], elevators: [], parkings: [] };

/**
 * Reads what can be chosen for a door: the boards, readers, plate cameras, elevators and parkings that the user may see. The lists are
 * read again each time `isOpen` becomes true.
 */
export function useDoorChoices(isOpen: boolean): DoorChoices {
  const { info } = useApplicationInfo();
  const [lists, setLists] = useState(NO_LISTS);
  const [status, setStatus] = useState<DoorChoices['status']>('loading');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    Promise.all([listAllDevices(), listPlateCameras(), listElevators(), listParkings()]).then(([devices, plateCameras, elevators, parkings]) => {
      if (!active) return;
      setLists({
        boards: devices.filter((device) => deviceKindOf(device.producerNumber) === 'board'),
        readers: devices.filter((device) => deviceKindOf(device.producerNumber) === 'reader'),
        plateCameras, elevators, parkings,
      });
      setStatus('ready');
    }).catch(() => {
      if (active) setStatus('failed');
    });
    return () => {
      active = false;
      // The next opening, or another attempt, starts reading again.
      setStatus('loading');
    };
  }, [isOpen, attempt]);

  const retry = () => setAttempt((value) => value + 1);
  /** Without the licence settings nothing is held back; the backend does not check the module either. */
  const isLicensed = (module: number) => info === null || hasFlag(info.modules, module);

  return {
    ...lists,
    status,
    retry,
    of: (saved) => {
      const parkings = lists.parkings.map(({ id, title, buildingTitle }) => ({ value: id, label: title, description: buildingTitle }));
      return {
        usages: DOOR_USAGE_OPTIONS.filter((usage) => usage === saved?.doorUsage
          || (usage === ELEVATOR_DOOR ? isLicensed(MODULE_ELEVATOR) : usage === PARKING_DOOR ? isLicensed(MODULE_PARKING) : true)),
        parkings: saved?.parkingId && saved.parkingTitle && !parkings.some(({ value }) => value === saved.parkingId)
          ? [{ value: saved.parkingId, label: saved.parkingTitle }, ...parkings] : parkings,
      };
    },
    pickers: (doorOf) => {
      const refusals = new Map<string, string>();
      const doorCells = (reader: DoorReader, kind: EquipmentKind) => {
        const door = doorOf(reader, kind);
        if (door?.refusal) refusals.set(reader.id, door.refusal);
        return { DoorId: door?.id ?? '', DoorTitle: door?.title ?? '' };
      };
      const common = { status, onRetry: retry };
      const refusal = ({ Id }: { Id: string }) => refusals.get(Id) ?? null;
      return {
        reader: { ...common, refusal, rows: lists.readers.map((reader) => ({ ...toDeviceGridCells(reader), ...doorCells(reader, 'reader') })) },
        camera: { ...common, refusal, rows: lists.plateCameras.map((camera) => ({ ...toCameraCells(camera), ...doorCells(camera, 'camera') })) },
        elevator: { ...common, rows: lists.elevators.map(toElevatorGridCells) },
      };
    },
  };
}
