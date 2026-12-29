import { useEffect } from 'react';

/**
 * Keeps the screen on, and the computer from going to sleep, while the page is open and in front, like a film does. The browser lets go
 * whenever the page is hidden, so it is asked again when the page comes back. It works only on https; where the browser cannot or will not
 * do it (an old one, a low battery), the screen goes off as usual.
 */
export function useKeepScreenOn(): void {
  useEffect(() => {
    // One request after another, so there is never more than one lock to let go of.
    let held: Promise<WakeLockSentinel | undefined> = Promise.resolve(undefined);
    const hold = () => {
      if (document.hidden) return;
      held = held.then((lock) => (lock && !lock.released ? lock : navigator.wakeLock?.request('screen'))).catch(() => undefined);
    };
    hold();
    document.addEventListener('visibilitychange', hold);
    return () => {
      document.removeEventListener('visibilitychange', hold);
      void held.then((lock) => lock?.release());
    };
  }, []);
}
