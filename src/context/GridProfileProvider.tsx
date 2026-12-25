import { useEffect, useRef, useState, type ReactNode } from 'react';
import { getGridProfile, saveGridProfile } from '../api/gridProfileService';
import { writeGridColumnLayout, type GridColumnLayout, type GridProfile } from '../utils/gridProfile';
import { GridProfileContext } from './gridProfileContext';

const SAVE_DELAY_MS = 350;

export function GridProfileProvider({ children }: { children: ReactNode }) {
  const [snapshot, setSnapshot] = useState<{ profile: GridProfile | null | undefined; revision: number }>({ profile: undefined, revision: 0 });
  const { profile, revision } = snapshot;
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [savedRevision, setSavedRevision] = useState(0);
  const [failedRevision, setFailedRevision] = useState<number>();
  const [isSaving, setIsSaving] = useState(false);
  const session = useRef<AbortController | null>(null);
  const saveFailed = failedRevision === revision;

  useEffect(() => {
    const controller = new AbortController();
    session.current = controller;
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    // Let Strict Mode's first setup clean up before issuing the session request.
    queueMicrotask(() => {
      if (controller.signal.aborted) return;
      getGridProfile(controller.signal)
        .then((loaded) => {
          if (!controller.signal.aborted) setSnapshot({ profile: loaded, revision: 0 });
        })
        .catch(() => {
          if (!controller.signal.aborted) setSnapshot({ profile: null, revision: 0 });
        });
    });
    return () => controller.abort();
  }, [loadAttempt]);

  useEffect(() => {
    const signal = session.current?.signal;
    if (!profile || revision === savedRevision || isSaving || saveFailed || !signal || signal.aborted) return;
    const timer = setTimeout(() => {
      setIsSaving(true);
      saveGridProfile(profile, signal)
        .then(() => {
          if (!signal.aborted) setSavedRevision(revision);
        })
        .catch(() => {
          if (!signal.aborted) setFailedRevision(revision);
        })
        .finally(() => {
          if (!signal.aborted) setIsSaving(false);
        });
    }, SAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [isSaving, profile, revision, saveFailed, savedRevision]);

  const retryLoad = () => {
    if (profile !== null) return;
    setSnapshot({ profile: undefined, revision: 0 });
    setLoadAttempt((attempt) => attempt + 1);
  };

  const updateLayout = (key: string, columns: readonly string[], layout: GridColumnLayout) => {
    setSnapshot((current) => current.profile ? {
      profile: writeGridColumnLayout(current.profile, key, columns, layout),
      revision: current.revision + 1,
    } : current);
  };

  return (
    <GridProfileContext.Provider value={{
      profile, saveFailed, retryLoad, retrySave: () => setFailedRevision(undefined), updateLayout,
    }}>
      {children}
    </GridProfileContext.Provider>
  );
}
