import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { HiOutlineBell, HiOutlineCheck } from 'react-icons/hi';
import { notificationShownAt } from '../api/notificationService';
import { useUnreadNotifications } from '../context/useUnreadNotifications';
import { useDateFormat } from '../hooks/useDateFormat';
import { useUnreadNotificationList } from '../hooks/useUnreadNotificationList';
import { formatDigits } from '../utils/dateTime';
// The raw kit button: the bell sits on every page, and marking one's own messages read must not hang on the current page's menu grants.
import Button from './ui/Button/Button';
import Spinner from './ui/Spinner';

const PANEL_ITEM_LIMIT = 6;
const BADGE_MAX = 99;

/** The header bell: the unread system message count, and a panel with the newest ones. */
export function NotificationBell() {
  const { t, i18n } = useTranslation();
  const { count } = useUnreadNotifications();
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const language = i18n.resolvedLanguage;

  useEffect(() => {
    if (!isOpen) return;
    const closeOnOutsideClick = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) setIsOpen(false);
    };
    document.addEventListener('mousedown', closeOnOutsideClick);
    return () => document.removeEventListener('mousedown', closeOnOutsideClick);
  }, [isOpen]);

  const unread = count ?? 0;
  const label = unread > 0
    ? t('notifications.inbox.bellLabel', { value: formatDigits(unread, language) })
    : t('notifications.inbox.title');
  const close = (returnFocus: boolean) => {
    setIsOpen(false);
    if (returnFocus) buttonRef.current?.focus();
  };

  return (
    <div ref={containerRef} className="relative"
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !isOpen) return;
        event.stopPropagation();
        close(true);
      }}>
      <Button ref={buttonRef} type="button" size="sm" variant="plain" icon={<HiOutlineBell aria-hidden="true" />}
        aria-label={label} title={label} aria-expanded={isOpen} aria-controls="notification-panel" aria-haspopup="dialog"
        onClick={() => setIsOpen((open) => !open)} />
      {unread > 0 && (
        <span aria-hidden="true" data-testid="notification-badge"
          className="pointer-events-none absolute -top-0.5 -end-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold leading-none text-white tabular-nums ring-2 ring-white dark:ring-gray-800">
          {unread > BADGE_MAX ? `${formatDigits(BADGE_MAX, language)}+` : formatDigits(unread, language)}
        </span>
      )}
      {isOpen && <NotificationPanel onClose={close} />}
    </div>
  );
}

function NotificationPanel({ onClose }: { onClose: (returnFocus: boolean) => void }) {
  const { t, i18n } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const { markAsRead } = useUnreadNotifications();
  const { items, failed, retry } = useUnreadNotificationList();
  // Messages marked here leave the panel at once, before the list comes back from the server.
  const [readIds, setReadIds] = useState<string[]>([]);
  // The message being marked, or 'all'.
  const [marking, setMarking] = useState<string | null>(null);
  const [markFailed, setMarkFailed] = useState(false);

  const unreadItems = (items ?? []).filter((item) => !readIds.includes(item.id));
  const restCount = unreadItems.length - PANEL_ITEM_LIMIT;
  const mark = async (ids: string[], target: string) => {
    setMarking(target);
    setMarkFailed(false);
    try {
      await markAsRead(ids);
      setReadIds((current) => [...current, ...ids]);
    } catch {
      setMarkFailed(true);
    } finally {
      setMarking(null);
    }
  };

  return (
    <div id="notification-panel" role="dialog" aria-labelledby="notification-panel-title"
      className="fixed inset-x-2 top-16 z-40 flex flex-col overflow-hidden rounded-xl border border-gray-200 bg-white shadow-xl ring-1 ring-black/5 sm:absolute sm:inset-x-auto sm:end-0 sm:top-full sm:mt-2 sm:w-96 dark:border-gray-600 dark:bg-gray-800">
      <div className="flex min-h-12 items-center justify-between gap-2 border-b border-gray-100 px-4 py-2 dark:border-gray-700">
        <h2 id="notification-panel-title" className="text-sm font-semibold">{t('notifications.inbox.panelTitle')}</h2>
        {unreadItems.length > 0 && (
          <Button type="button" size="xs" variant="plain" icon={<HiOutlineCheck aria-hidden="true" />}
            loading={marking === 'all'} onClick={() => void mark(unreadItems.map((item) => item.id), 'all')}>
            {t('notifications.inbox.markAllRead')}
          </Button>
        )}
      </div>
      <div className="max-h-[min(28rem,calc(100dvh-11rem))] overflow-y-auto">
        {items === null ? (
          failed ? (
            <div className="flex flex-col items-center gap-3 px-4 py-6 text-center text-sm">
              <p role="alert" className="text-red-600 dark:text-red-400">{t('notifications.loadError')}</p>
              <Button type="button" size="xs" onClick={retry}>{t('notifications.retry')}</Button>
            </div>
          ) : <div className="flex justify-center py-8"><Spinner size={22} /></div>
        ) : unreadItems.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-gray-500 dark:text-gray-400">{t('notifications.inbox.empty')}</p>
        ) : (
          <ul className="divide-y divide-gray-100 dark:divide-gray-700">
            {unreadItems.slice(0, PANEL_ITEM_LIMIT).map((item) => (
              <li key={item.id} className="flex gap-3 px-4 py-3">
                <span className="mt-1.5 size-2 shrink-0 rounded-full bg-primary" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p dir="auto" className="line-clamp-2 break-words text-sm font-semibold text-gray-900 dark:text-gray-100">{item.title}</p>
                  {item.body && <p dir="auto" className="mt-0.5 line-clamp-2 break-words text-sm font-normal text-gray-600 dark:text-gray-400">{item.body}</p>}
                  <time className="mt-1 block text-xs text-gray-500 dark:text-gray-400">{formatDateTime(notificationShownAt(item))}</time>
                </div>
                <Button type="button" size="xs" variant="plain" shape="circle" className="shrink-0 self-start"
                  icon={<HiOutlineCheck aria-hidden="true" />} loading={marking === item.id}
                  aria-label={t('notifications.inbox.markReadOf', { title: item.title })} title={t('notifications.inbox.markRead')}
                  onClick={() => void mark([item.id], item.id)} />
              </li>
            ))}
          </ul>
        )}
      </div>
      {markFailed && <p role="alert" className="border-t border-gray-100 px-4 py-2 text-xs text-red-600 dark:border-gray-700 dark:text-red-400">{t('notifications.inbox.markError')}</p>}
      <div className="flex items-center justify-between gap-2 border-t border-gray-100 px-4 py-2.5 text-sm dark:border-gray-700">
        <span className="text-xs text-gray-500 dark:text-gray-400">
          {restCount > 0 && t('notifications.inbox.more', { count: restCount, value: formatDigits(restCount, i18n.resolvedLanguage) })}
        </span>
        <Link to="/my-notifications" className="font-semibold text-primary hover:underline" onClick={() => onClose(false)}>
          {t('notifications.inbox.viewAll')}
        </Link>
      </div>
    </div>
  );
}
