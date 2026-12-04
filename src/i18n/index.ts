import i18next from 'i18next';
import en from './locales/en.json';
import hi from './locales/hi.json';

export const defaultNS = 'translation';
export const resources = {
  en: { translation: en },
  hi: { translation: hi },
} as const;

export const initI18n = (initialLang: 'en' | 'hi' | 'mr' = 'en') => {
  if (!i18next.isInitialized) {
    i18next.init({
      initImmediate: false,
      compatibilityJSON: 'v3',
      lng: initialLang,
      fallbackLng: 'en',
      resources,
      interpolation: {
        escapeValue: false,
      },
    });
  } else {
    // Ensure newly added keys in locale JSONs apply across Metro Fast Refresh
    i18next.addResourceBundle('en', defaultNS, en, true, true);
    i18next.addResourceBundle('hi', defaultNS, hi, true, true);
  }
  return i18next;
};

/**
 * Translates `key` synchronously with a guaranteed readable fallback string.
 */
export function translateWithFallback(key: string, fallback: string): string {
  initI18n();
  const translated = i18next.t(key, { defaultValue: fallback });
  if (!translated || translated === key) {
    return fallback;
  }
  return translated;
}

export default i18next;
