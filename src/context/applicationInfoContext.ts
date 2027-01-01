import { createContext } from 'react';
import type { ApplicationInfo } from '../types/applicationInfo';

export interface ApplicationInfoValue {
  status: 'loading' | 'failed' | 'ready';
  /** Null until loaded (and when loading failed). */
  info: ApplicationInfo | null;
  /** Loads the settings again: after a failure, or for the present counts. What is already shown stays until the answer comes. */
  reload: () => void;
}

export const ApplicationInfoContext = createContext<ApplicationInfoValue | undefined>(undefined);
