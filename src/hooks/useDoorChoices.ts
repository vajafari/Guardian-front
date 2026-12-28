import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { listPlateCameras } from '../api/cameraService';
import { listElevators } from '../api/elevatorService';
import { listParkings } from '../api/parkingService';
import type { SearchableSelectOption } from '../components/SearchableSelect';
import { useApplicationInfo } from '../context/useApplicationInfo';
import { hasFlag, MODULE_ELEVATOR, MODULE_PARKING } from '../types/applicationInfo';
import { DOOR_USAGE_OPTIONS, ELEVATOR_DOOR, PARKING_DOOR, type BuildingDoor, type DoorUsage } from '../types/buildingDoor';
import type { CameraListItem } from '../types/camera';
import type { ElevatorFullInfo } from '../types/elevator';
import type { ParkingFullInfo } from '../types/parking';
import { installPlaceTitle } from '../utils/installPlace';

/** What the saved door points to now, with its names. */
export type SavedDoorChoice = Pick<BuildingDoor, 'id' | 'doorUsage' | 'elevatorId' | 'elevatorTitle' | 'parkingId' | 'parkingTitle' | 'readerCameraId' | 'readerCameraTitle'>;

export interface DoorChoices {
  status: 'loading' | 'ready' | 'failed';
  retry: () => void;
  /** The plate recognition cameras the user may see, each with its place. */
  plateCameras: readonly CameraListItem[];
  /** The choices of one door: what the user may see, and what the saved door has now even when the user may not see it. */
  of: (saved: SavedDoorChoice | null, takenCameraIds?: ReadonlySet<string>) => {
    usages: DoorUsage[];
    elevators: SearchableSelectOption[];
    parkings: SearchableSelectOption[];
    cameras: SearchableSelectOption[];
  };
}

function withSaved(options: SearchableSelectOption[], id: string | null | undefined, title: string | null | undefined): SearchableSelectOption[] {
  return id && title && !options.some((option) => option.value === id) ? [{ value: id, label: title }, ...options] : options;
}

/** The elevators, parkings and plate recognition cameras that a door may point to, read while `isOpen`. */
export function useDoorChoices(isOpen: boolean): DoorChoices {
  const { t } = useTranslation();
  const { info } = useApplicationInfo();
  const [lists, setLists] = useState<{ elevators: ElevatorFullInfo[]; parkings: ParkingFullInfo[]; cameras: CameraListItem[] }>(
    { elevators: [], parkings: [], cameras: [] });
  const [status, setStatus] = useState<DoorChoices['status']>('loading');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    Promise.all([listElevators(), listParkings(), listPlateCameras()]).then(([elevators, parkings, cameras]) => {
      if (!active) return;
      setLists({ elevators, parkings, cameras });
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

  /** Without the licence settings nothing is held back; the backend does not check the module either. */
  const isLicensed = (module: number) => info === null || hasFlag(info.modules, module);

  return {
    status,
    retry: () => setAttempt((value) => value + 1),
    plateCameras: lists.cameras,
    of: (saved, takenCameraIds) => ({
      usages: DOOR_USAGE_OPTIONS.filter((usage) => usage === saved?.doorUsage
        || (usage === ELEVATOR_DOOR ? isLicensed(MODULE_ELEVATOR) : usage === PARKING_DOOR ? isLicensed(MODULE_PARKING) : true)),
      elevators: withSaved(lists.elevators.map(({ id, title, buildingTitle }) => ({ value: id, label: title, description: buildingTitle })),
        saved?.elevatorId, saved?.elevatorTitle),
      parkings: withSaved(lists.parkings.map(({ id, title, buildingTitle }) => ({ value: id, label: title, description: buildingTitle })),
        saved?.parkingId, saved?.parkingTitle),
      cameras: withSaved(lists.cameras.map((camera) => {
        const { id, title, isActive, doorId, doorTitle } = camera;
        // A camera reads for one door only.
        const isOfAnotherDoor = doorId ? doorId !== saved?.id : takenCameraIds?.has(id) ?? false;
        return {
          value: id,
          label: isActive ? title : t('accessLevels.picker.inactive', { title }),
          description: isOfAnotherDoor
            ? doorTitle ? t('buildingDoors.cameraOfDoor', { title: doorTitle }) : t('buildingDoors.cameraOfAnotherDoor')
            : installPlaceTitle(camera),
          disabled: isOfAnotherDoor,
        };
      }), saved?.readerCameraId, saved?.readerCameraTitle),
    }),
  };
}
