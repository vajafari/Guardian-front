import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { getApplicationInfo } from '../api/applicationInfoService';
import type { ApplicationInfo } from '../types/applicationInfo';
import { ApplicationInfoContext, type ApplicationInfoValue } from './applicationInfoContext';

type State = { status: 'loading' } | { status: 'failed' } | { status: 'ready'; info: ApplicationInfo };

/** Loads the licence settings of this installation once, when the app starts (anonymous, so also on the login page). */
export function ApplicationInfoProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    getApplicationInfo()
      .then((info) => !cancelled && setState({ status: 'ready', info }))
      .catch(() => !cancelled && setState({ status: 'failed' }));
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const reload = useCallback(() => {
    setState({ status: 'loading' });
    setAttempt((value) => value + 1);
  }, []);

  const value = useMemo<ApplicationInfoValue>(
    () => ({ status: state.status, info: state.status === 'ready' ? state.info : null, reload }),
    [state, reload],
  );

  return <ApplicationInfoContext.Provider value={value}>{children}</ApplicationInfoContext.Provider>;
}
