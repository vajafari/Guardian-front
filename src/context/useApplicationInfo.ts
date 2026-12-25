import { useContext } from 'react';
import { ApplicationInfoContext, type ApplicationInfoValue } from './applicationInfoContext';

export function useApplicationInfo(): ApplicationInfoValue {
  const context = useContext(ApplicationInfoContext);
  if (!context) {
    throw new Error('useApplicationInfo must be used within an ApplicationInfoProvider');
  }
  return context;
}
