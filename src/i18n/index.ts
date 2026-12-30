import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import LanguageDetector from 'i18next-browser-languagedetector';
import en from './locales/en.json';
import fa from './locales/fa.json';
import ar from './locales/ar.json';

export const SUPPORTED_LANGUAGES = ['en', 'fa', 'ar'] as const;
export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number];

export const RTL_LANGUAGES: SupportedLanguage[] = ['fa', 'ar'];

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: {
      en: { translation: en },
      fa: { translation: fa },
      ar: { translation: ar },
    },
    fallbackLng: 'en',
    supportedLngs: SUPPORTED_LANGUAGES,
    interpolation: {
      escapeValue: false,
    },
    detection: {
      order: ['localStorage', 'navigator'],
      caches: ['localStorage'],
      lookupLocalStorage: 'guardian.language',
    },
  });

// While developing, a changed text is shown at once. Without this the browser would load the whole page again, and what is typed on it would be lost.
import.meta.hot?.accept(['./locales/en.json', './locales/fa.json', './locales/ar.json'], (changed) => {
  SUPPORTED_LANGUAGES.forEach((language, index) => {
    if (changed[index]) i18n.addResourceBundle(language, 'translation', changed[index].default, true, true);
  });
  void i18n.changeLanguage(i18n.language);
});

export default i18n;
