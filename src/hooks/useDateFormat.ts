import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { formatApiDate, formatApiDateTime, formatApiTime, isolateLtr } from '../utils/dateTime';

/**
 * Formatters for API date values outside GridView (detail pages, plain tables), in the current UI language's calendar
 * (fa → Solar Hijri, ar → Umm al-Qura, else Gregorian) and the browser's time zone. An empty value becomes '—'.
 */
export function useDateFormat() {
  const { i18n } = useTranslation();
  const language = i18n.resolvedLanguage;
  return useMemo(() => ({
    language,
    /** A calendar day: "yyyy/MM/dd". */
    formatDate: (value: string | null | undefined) => formatApiDate(value, language) || '—',
    /** An instant: "yyyy/MM/dd HH:mm" in local time. */
    formatDateTime: (value: string | null | undefined) => isolateLtr(formatApiDateTime(value, language)) || '—',
    /** An instant's local time: "HH:mm". */
    formatTime: (value: string | null | undefined) => formatApiTime(value, language) || '—',
  }), [language]);
}
