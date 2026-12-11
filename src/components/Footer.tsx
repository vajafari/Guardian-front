import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { calendarOf, formatDigits, isoToCalendar, todayIsoDate } from '../utils/dateTime';

export function Footer() {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage;
  // The current year in the language's calendar (۱۴۰۵ in fa, 1448 in ar, 2026 in en).
  const year = isoToCalendar(todayIsoDate(), calendarOf(language))?.year ?? new Date().getFullYear();

  return (
    <footer className="px-6 py-3 text-center text-xs text-gray-500 dark:text-gray-400 border-t border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800">
      {/* The copyright text opens what this installation's licence allows. */}
      <Link to="/about" title={t('footer.aboutTitle')} className="hover:text-primary hover:underline">
        {t('footer.copyright', { year: formatDigits(year, language) })}
      </Link>
    </footer>
  );
}
