import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { getApplicationInfo } from '../api/applicationInfoService';
import type { ApplicationInfo } from '../types/applicationInfo';
import { ApplicationInfoContext, type ApplicationInfoValue } from './applicationInfoContext';

type State = { status: 'loading' } | { status: 'failed' } | { status: 'ready'; info: ApplicationInfo };

/** Loads the licence of this installation when the app starts (anonymous, so also on the login page). */
export function ApplicationInfoProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    getApplicationInfo()
      .then((info) => !cancelled && setState({ status: 'ready', info }))
      .catch(() => !cancelled && setState((current) => (current.status === 'ready' ? current : { status: 'failed' })));
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const reload = useCallback(() => {
    setState((current) => (current.status === 'ready' ? current : { status: 'loading' }));
    setAttempt((value) => value + 1);
  }, []);

  const value = useMemo<ApplicationInfoValue>(
    () => ({ status: state.status, info: state.status === 'ready' ? state.info : null, reload }),
    [state, reload],
  );

  return <ApplicationInfoContext.Provider value={value}>{children}</ApplicationInfoContext.Provider>;
}
