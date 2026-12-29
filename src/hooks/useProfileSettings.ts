import { useCallback, useEffect, useRef, useState } from 'react';
import { getToken } from '../api/tokenStorage';

const SAVE_DELAY_MS = 500;

/**
 * The settings of a page that are kept in the signed-in user's profile: read once when the page opens, saved shortly after each change and
 * when the page closes. The page works without the profile: when it cannot be read or saved, the defaults or the present settings stay.
 * `read`, `save` and `defaults` must not change while the page is open.
 */
export function useProfileSettings<TSettings extends object>(
  read: (signal: AbortSignal) => Promise<TSettings>,
  save: (settings: TSettings, signal: AbortSignal) => Promise<void>,
  defaults: TSettings,
): [TSettings | null, (patch: Partial<TSettings>) => void] {
  const [settings, setSettings] = useState<TSettings | null>(null);
  const settingsRef = useRef<TSettings | null>(null);
  const savedRef = useRef('');
  // One save after another, so an older one never overwrites a newer one.
  const savesRef = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    const controller = new AbortController();
    read(controller.signal).catch(() => defaults).then((saved) => {
      if (controller.signal.aborted) return;
      savedRef.current = JSON.stringify(saved);
      setSettings(saved);
    });
    return () => controller.abort();
  }, [read, defaults]);

  const saveChanges = useCallback(() => {
    const current = settingsRef.current;
    const serialized = JSON.stringify(current);
    if (!current || serialized === savedRef.current) return;
    savedRef.current = serialized;
    savesRef.current = savesRef.current.then(() => save(current, new AbortController().signal)).catch(() => undefined);
  }, [save]);

  useEffect(() => {
    settingsRef.current = settings;
    const timer = setTimeout(saveChanges, SAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [settings, saveChanges]);

  // The page is left sooner than the delay; not after signing out, when nobody is there to save for.
  useEffect(() => () => {
    if (getToken()) saveChanges();
  }, [saveChanges]);

  const change = useCallback((patch: Partial<TSettings>) => {
    setSettings((current) => ({ ...(current ?? defaults), ...patch }));
  }, [defaults]);

  return [settings, change];
}
