import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';

import en from './locales/en.json';
import fr from './locales/fr.json';

const resources = {
  en: { translation: en },
  fr: { translation: fr },
};

const defaultLanguage = 'fr';

// eslint-disable-next-line import/no-named-as-default-member
i18next.use(initReactI18next).init({
  resources,
  lng: defaultLanguage,
  fallbackLng: 'fr',
  compatibilityJSON: 'v4',
  interpolation: {
    escapeValue: false,
  },
  react: {
    useSuspense: false,
  },
});

export default i18next;

export const changeLanguage = (lng: 'en' | 'fr') => {
  // eslint-disable-next-line import/no-named-as-default-member
  i18next.changeLanguage(lng);
};

export const SUPPORTED_LANGUAGES = [
  { code: 'fr', name: 'French', nativeName: 'Français (Canada)' },
  { code: 'en', name: 'English', nativeName: 'English' },
] as const;

export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number]['code'];
