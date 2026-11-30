import { createContext } from 'react';

export interface MenuAccessValue {
  /** True once the current user's grants are known (or could not be loaded). */
  isReady: boolean;
  /** Whether the user may open a page unlocked by any of these menu codes; `null` means the page needs no permission. */
  canAccess: (codes: number[] | null) => boolean;
}

export const MenuAccessContext = createContext<MenuAccessValue | undefined>(undefined);
