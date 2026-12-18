import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { HiOutlineBell, HiOutlineCheck, HiOutlineCheckCircle, HiOutlineCog } from 'react-icons/hi';
import { notificationShownAt, type UnreadNotification } from '../api/notificationService';
import { Alert, Button, Card, Spinner } from '../components/ui';
import { useUnreadNotifications } from '../context/useUnreadNotifications';
import { useDateFormat } from '../hooks/useDateFormat';
import { useUnreadNotificationList } from '../hooks/useUnreadNotificationList';
import { formatDigits } from '../utils/dateTime';

/**
 * «اعلان‌های من»: every due unread system message of the signed-in user, newest first.
 * A message read here stays on the page, faded, until the page is opened again, so the list does not jump under the pointer.
 */
export function MyNotificationsPage() {
  const { t, i18n } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const { markAsRead } = useUnreadNotifications();
  const { items, failed, retry } = useUnreadNotificationList();
  const [readItems, setReadItems] = useState<UnreadNotification[]>([]);
  // The message being marked, or 'all'.
  const [marking, setMarking] = useState<string | null>(null);
  const [markFailed, setMarkFailed] = useState(false);

  const unreadItems = (items ?? []).filter((item) => !readItems.some(({ id }) => id === item.id));
  const shown = [
    ...unreadItems.map((item) => ({ item, isRead: false })),
    ...readItems.map((item) => ({ item, isRead: true })),
  ].sort((a, b) => Date.parse(notificationShownAt(b.item)) - Date.parse(notificationShownAt(a.item)));

  const mark = async (targets: UnreadNotification[], target: string) => {
    setMarking(target);
    setMarkFailed(false);
    try {
      await markAsRead(targets.map(({ id }) => id));
      setReadItems((current) => [...current, ...targets.filter((item) => !current.some(({ id }) => id === item.id))]);
    } catch {
      setMarkFailed(true);
    } finally {
      setMarking(null);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="mb-1">{t('notifications.inbox.title')}</h1>
            <p className="text-sm text-gray-600 dark:text-gray-300">{t('notifications.inbox.hint')}</p>
            {items !== null && (
              <p className="mt-2 text-sm font-semibold" data-testid="unread-count-line">
                {unreadItems.length > 0
                  ? t('notifications.inbox.unreadCount', { count: unreadItems.length, value: formatDigits(unreadItems.length, i18n.resolvedLanguage) })
                  : t('notifications.inbox.allRead')}
              </p>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <Link to="/my-notification-settings"
              className="button inline-flex h-9 items-center gap-1.5 rounded-xl border border-gray-300 bg-white px-3 text-sm font-semibold text-gray-600 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100 dark:hover:bg-gray-700">
              <HiOutlineCog className="text-lg" aria-hidden="true" />
              {t('notifications.mine')}
            </Link>
            {unreadItems.length > 0 && (
              <Button type="button" size="sm" variant="solid" icon={<HiOutlineCheck aria-hidden="true" />}
                loading={marking === 'all'} onClick={() => void mark(unreadItems, 'all')}>
                {t('notifications.inbox.markAllRead')}
              </Button>
            )}
          </div>
        </div>
      </Card>

      {markFailed && <Alert type="danger">{t('notifications.inbox.markError')}</Alert>}
      {failed && items !== null && (
        <Alert type="warning">
          <span className="flex flex-wrap items-center justify-between gap-2">
            {t('notifications.inbox.refreshError')}
            <Button type="button" size="xs" onClick={retry}>{t('notifications.retry')}</Button>
          </span>
        </Alert>
      )}

      <Card>
        {items === null ? (
          failed ? (
            <div className="flex flex-col items-center gap-3 py-6 text-center">
              <p role="alert" className="text-red-600 dark:text-red-400">{t('notifications.loadError')}</p>
              <Button type="button" size="sm" onClick={retry}>{t('notifications.retry')}</Button>
            </div>
          ) : <div className="flex justify-center py-8"><Spinner size={24} /></div>
        ) : shown.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-10 text-center">
            <span className="flex size-12 items-center justify-center rounded-full bg-gray-100 text-2xl text-gray-400 dark:bg-gray-700" aria-hidden="true">
              <HiOutlineBell />
            </span>
            <p className="font-semibold">{t('notifications.inbox.empty')}</p>
            <p className="text-sm text-gray-500 dark:text-gray-400">{t('notifications.inbox.emptyHint')}</p>
          </div>
        ) : (
          <ul className="-my-2 divide-y divide-gray-200 dark:divide-gray-700">
            {shown.map(({ item, isRead }) => (
              <li key={item.id} className="flex gap-3 py-4" data-read={isRead}>
                <span className={`mt-2 size-2.5 shrink-0 rounded-full ${isRead ? 'bg-gray-300 dark:bg-gray-600' : 'bg-primary'}`} aria-hidden="true" />
                <div className={`min-w-0 flex-1 ${isRead ? 'opacity-60' : ''}`}>
                  <h2 dir="auto" className="break-words text-base font-semibold">{item.title}</h2>
                  {item.body && <p dir="auto" className="mt-1 whitespace-pre-line break-words text-sm font-normal text-gray-700 dark:text-gray-300">{item.body}</p>}
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                    <time className="text-xs text-gray-500 dark:text-gray-400">{formatDateTime(notificationShownAt(item))}</time>
                    {isRead ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-gray-500 dark:text-gray-400">
                        <HiOutlineCheckCircle className="text-base" aria-hidden="true" />
                        {t('notifications.inbox.read')}
                      </span>
                    ) : (
                      <Button type="button" size="xs" icon={<HiOutlineCheck aria-hidden="true" />} loading={marking === item.id}
                        aria-label={t('notifications.inbox.markReadOf', { title: item.title })} onClick={() => void mark([item], item.id)}>
                        {t('notifications.inbox.markRead')}
                      </Button>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
