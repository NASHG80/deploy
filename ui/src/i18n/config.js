import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './locales/en.json';
import hi from './locales/hi.json';
import mr from './locales/mr.json';

// Read persisted language from localStorage before Zustand hydrates
function getStoredLanguage() {
  try {
    const raw = localStorage.getItem('fitnet-settings');
    if (!raw) return 'en';
    return JSON.parse(raw)?.state?.language ?? 'en';
  } catch {
    return 'en';
  }
}

i18n
  .use(initReactI18next)
  .init({
    resources: {
      en: { translation: en },
      hi: { translation: hi },
      mr: { translation: mr },
    },
    lng:           getStoredLanguage(),
    fallbackLng:   'en',
    interpolation: { escapeValue: false },
  });

export default i18n;
