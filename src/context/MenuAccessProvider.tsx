import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { getCurrentUserAccess } from '../api/accountService';
import type { CurrentUserAccess } from '../types/account';
import { MenuAccessContext, type MenuAccessValue } from './menuAccessContext';

type State = { status: 'loading' } | { status: 'failed' } | { status: 'ready'; access: CurrentUserAccess };

/**
 * Loads the signed-in user's menu grants once (Account/GetCurrentUser — the JWT is encrypted, so the claims can't be read client-side).
 * If they can't be loaded the UI fails open: the backend still enforces every permission, this only hides what the user can't use.
 */
export function MenuAccessProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>({ status: 'loading' });

  useEffect(() => {
    let cancelled = false;
    getCurrentUserAccess()
      .then((access) => !cancelled && setState({ status: 'ready', access }))
      .catch(() => !cancelled && setState({ status: 'failed' }));
    return () => {
      cancelled = true;
    };
  }, []);

  const value = useMemo<MenuAccessValue>(
    () => ({
      isReady: state.status !== 'loading',
      isSystemAdmin: state.status === 'ready' && state.access.isSystemAdmin,
      canAccess: (codes) => {
        if (codes === null) return true;
        if (state.status === 'loading') return false;
        if (state.status === 'failed' || state.access.isUnrestricted) return true;
        return codes.some((code) => state.access.menuCodes.includes(code));
      },
      canEdit: (codes) => {
        if (codes === null) return true;
        if (state.status === 'loading') return false;
        if (state.status === 'failed' || state.access.isUnrestricted) return true;
        return codes.some((code) => state.access.editMenuCodes.includes(code));
      },
    }),
    [state],
  );

  return <MenuAccessContext.Provider value={value}>{children}</MenuAccessContext.Provider>;
}
