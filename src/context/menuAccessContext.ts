import { createContext } from 'react';

export interface MenuAccessValue {
  /** True once the current user's grants are known (or could not be loaded). */
  isReady: boolean;
  /** The system admin: more than a group of the Admin access type, which only passes the menu checks. */
  isSystemAdmin: boolean;
  /** Whether the user may open a page unlocked by any of these menu codes; `null` means the page needs no permission. */
  canAccess: (codes: number[] | null) => boolean;
  /** Whether the user may change data on a page unlocked by these menu codes (edit access on any of them); `null` means no permission needed. */
  canEdit: (codes: number[] | null) => boolean;
}

export const MenuAccessContext = createContext<MenuAccessValue | undefined>(undefined);
