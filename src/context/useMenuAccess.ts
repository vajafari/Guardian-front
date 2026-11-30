import { useContext } from 'react';
import { MenuAccessContext, type MenuAccessValue } from './menuAccessContext';

export function useMenuAccess(): MenuAccessValue {
  const context = useContext(MenuAccessContext);
  if (!context) {
    throw new Error('useMenuAccess must be used within a MenuAccessProvider');
  }
  return context;
}
