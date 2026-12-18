import { useEffect, useState } from 'react';
import { getUnreadNotifications, type UnreadNotification } from '../api/notificationService';
import { useUnreadNotifications } from '../context/useUnreadNotifications';

type ListState = { key: string; items: UnreadNotification[] | null; failed: boolean };

/**
 * The unread system messages of the signed-in user, for the header bell's panel and the «اعلان‌های من» page.
 * Loads on mount and again when the unread count changes or a message is marked read; while a reload runs the last list stays on screen.
 */
export function useUnreadNotificationList() {
  const { count, version } = useUnreadNotifications();
  const [retryCount, setRetryCount] = useState(0);
  const key = `${version}|${count}|${retryCount}`;
  const [state, setState] = useState<ListState>({ key: '', items: null, failed: false });

  useEffect(() => {
    const controller = new AbortController();
    getUnreadNotifications(controller.signal)
      .then((items) => { if (!controller.signal.aborted) setState({ key, items, failed: false }); })
      .catch(() => { if (!controller.signal.aborted) setState((current) => ({ key, items: current.items, failed: true })); });
    return () => controller.abort();
  }, [key]);

  return {
    /** The last list the server gave, newest first; null before its first answer. */
    items: state.items,
    /** A request for the current state is still running. */
    isLoading: state.key !== key,
    /** The last request failed (the previous list, if any, is still in `items`). */
    failed: state.key === key && state.failed,
    retry: () => setRetryCount((current) => current + 1),
  };
}
