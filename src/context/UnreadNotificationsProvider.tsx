import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { getUnreadNotificationCount, markNotificationsAsRead } from '../api/notificationService';
import { UnreadNotificationsContext, type UnreadNotificationsValue } from './unreadNotificationsContext';

/** The backend has no push channel for notifications, so the count is asked again every minute while the tab is in front. */
const POLL_INTERVAL_MS = 60_000;
/** Coming back to the tab fires both visibilitychange and focus: one request is enough. */
const MIN_REFRESH_GAP_MS = 5_000;

/**
 * Keeps the signed-in user's unread system message count (Notification/GetUnreadCount) for the header bell and the «اعلان‌های من» page.
 * A failed request keeps the last count; the next turn asks again.
 */
export function UnreadNotificationsProvider({ children }: { children: ReactNode }) {
  const [count, setCount] = useState<number | null>(null);
  const [version, setVersion] = useState(0);
  const [requestId, setRequestId] = useState(0);
  const lastRequestAt = useRef(0);

  useEffect(() => {
    const controller = new AbortController();
    lastRequestAt.current = Date.now();
    getUnreadNotificationCount(controller.signal)
      .then((value) => { if (!controller.signal.aborted) setCount(value); })
      .catch(() => undefined);
    return () => controller.abort();
  }, [requestId]);

  useEffect(() => {
    const refreshWhenSeen = () => {
      if (document.visibilityState !== 'visible' || Date.now() - lastRequestAt.current < MIN_REFRESH_GAP_MS) return;
      setRequestId((id) => id + 1);
    };
    const timer = window.setInterval(refreshWhenSeen, POLL_INTERVAL_MS);
    document.addEventListener('visibilitychange', refreshWhenSeen);
    window.addEventListener('focus', refreshWhenSeen);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refreshWhenSeen);
      window.removeEventListener('focus', refreshWhenSeen);
    };
  }, []);

  const refresh = useCallback(() => setRequestId((id) => id + 1), []);
  const markAsRead = useCallback(async (notificationReceiveInfoIds: string[]) => {
    await markNotificationsAsRead(notificationReceiveInfoIds);
    setVersion((current) => current + 1);
    setRequestId((id) => id + 1);
  }, []);

  const value = useMemo<UnreadNotificationsValue>(() => ({ count, version, refresh, markAsRead }), [count, version, refresh, markAsRead]);

  return <UnreadNotificationsContext.Provider value={value}>{children}</UnreadNotificationsContext.Provider>;
}
