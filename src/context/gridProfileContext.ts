import { createContext } from 'react';
import type { GridColumnLayout, GridProfile } from '../utils/gridProfile';

export interface GridProfileContextValue {
  profile: GridProfile | null | undefined;
  saveFailed: boolean;
  retryLoad: () => void;
  retrySave: () => void;
  updateLayout: (key: string, columns: readonly string[], layout: GridColumnLayout) => void;
}

export const GridProfileContext = createContext<GridProfileContextValue | null>(null);
