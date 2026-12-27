import { useEffect, useState } from 'react';
import { getAccessLevelDoors } from '../api/guardianControllerAccessLevelService';
import type { AccessLevelDoorFullInfo } from '../types/guardianControllerAccessLevel';

const NO_DOORS: AccessLevelDoorFullInfo[] = [];

export interface AccessLevelDoors {
  /** `null` while the doors are being read, and when they cannot be read (`failed`). */
  doors: AccessLevelDoorFullInfo[] | null;
  failed: boolean;
}

/**
 * The doors of an access level that the user may see: the choices of its counting doors.
 * '' (no level chosen, or its doors are not needed now) has no doors and reads nothing.
 */
export function useAccessLevelDoors(accessLevelId: string): AccessLevelDoors {
  // Kept with the level it was read for, so another level never shows the doors of the previous one.
  const [read, setRead] = useState<AccessLevelDoors & { accessLevelId: string } | null>(null);

  useEffect(() => {
    if (!accessLevelId) return;
    let isCurrent = true;
    getAccessLevelDoors(accessLevelId)
      .then((doors) => isCurrent && setRead({ accessLevelId, doors, failed: false }))
      .catch(() => isCurrent && setRead({ accessLevelId, doors: null, failed: true }));
    return () => {
      isCurrent = false;
    };
  }, [accessLevelId]);

  if (!accessLevelId) return { doors: NO_DOORS, failed: false };
  return read?.accessLevelId === accessLevelId ? read : { doors: null, failed: false };
}
