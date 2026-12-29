import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { dateToLocalIsoDate, formatIsoDate, formatTimeWithSeconds, isolateLtr } from '../utils/dateTime';

/** The time and day of the browser, for a monitoring page that stays open. Its own component, so a tick does not render the page again. */
export function WallClock() {
  const { i18n } = useTranslation();
  const language = i18n.resolvedLanguage;
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="flex flex-col items-end leading-tight" data-testid="wall-clock">
      <span className="text-lg font-bold tabular-nums">{isolateLtr(formatTimeWithSeconds(now, language))}</span>
      <span className="text-xs text-gray-500 dark:text-gray-400">{formatIsoDate(dateToLocalIsoDate(now), language)}</span>
    </div>
  );
}
