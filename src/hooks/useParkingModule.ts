import { useApplicationInfo } from '../context/useApplicationInfo';
import { hasFlag, MODULE_PARKING } from '../types/applicationInfo';

/** Whether this installation has the parking module. Until the licence is read it counts as present: the server ignores the cars of guests without it. */
export function useParkingModule(): boolean {
  const { info } = useApplicationInfo();
  return info === null || hasFlag(info.modules, MODULE_PARKING);
}
