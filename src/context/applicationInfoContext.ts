import { createContext } from 'react';
import type { ApplicationInfo } from '../types/applicationInfo';

export interface ApplicationInfoValue {
  status: 'loading' | 'failed' | 'ready';
  /** Null until loaded (and when loading failed). */
  info: ApplicationInfo | null;
  /** Loads the settings again, after a failure. */
  reload: () => void;
}

export const ApplicationInfoContext = createContext<ApplicationInfoValue | undefined>(undefined);
