import { useApplicationInfo } from '../context/useApplicationInfo';
import { hasFlag, MODULE_VISITOR } from '../types/applicationInfo';

/** Whether this installation has the visitor module. Until the licence is read it counts as present: the server ignores guest fields without it. */
export function useVisitorModule(): boolean {
  const { info } = useApplicationInfo();
  return info === null || hasFlag(info.modules, MODULE_VISITOR);
}
