/**
 * User Preferences Store
 * Language, appearance and the home currency the dashboard leads with.
 * The parser hints use Canadian defaults; ambiguous printed dates need confirmation.
 */

import { useMemo } from 'react';
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Appearance } from 'react-native';
import {
  type Currency,
  getCurrency,
  getNumberLocale,
  formatPrice as formatPriceUtil,
  formatAmountInput as formatAmountInputUtil,
} from '../config/currency';
import { changeLanguage as i18nChangeLanguage, SupportedLanguage } from '../i18n';

export type ColorScheme = 'light' | 'dark';
export type DateFormat = 'DMY' | 'MDY' | 'YMD';
export type DecimalSeparator = '.' | ',';

interface PreferencesState {
  language: SupportedLanguage;
  colorScheme: ColorScheme;
  /** Canadian dollar for this local adaptation. */
  homeCurrency: Currency;
  dateFormat: DateFormat;
  decimalSeparator: DecimalSeparator;

  hasCompletedOnboarding: boolean;
  llmRefinementEnabled: boolean;

  setLanguage: (lang: SupportedLanguage) => void;
  setColorScheme: (scheme: ColorScheme) => void;
  setLlmRefinementEnabled: (enabled: boolean) => void;
  completeOnboarding: () => void;
  resetOnboarding: () => void;

  /** Formats in `currencyCode`, or the home currency when omitted. */
  formatPrice: (amount: number | null, currencyCode?: string | null) => string;
  formatAmountInput: (amount: number | null | undefined, decimals?: number) => string;
}

/**
 * Canadian defaults
 */
const CANADA_DEFAULTS = {
  dateFormat: 'YMD' as DateFormat,
  decimalSeparator: '.' as DecimalSeparator,
};

function deviceHomeCurrency(): Currency {
  return getCurrency('CAD');
}

/**
 * Initial preferences for the French Canadian adaptation
 */
function getInitialPreferences(): {
  language: SupportedLanguage;
  colorScheme: ColorScheme;
  dateFormat: DateFormat;
  decimalSeparator: DecimalSeparator;
} {
  const language: SupportedLanguage = 'fr';

  const raw = Appearance.getColorScheme();
  const colorScheme: ColorScheme = raw === 'dark' ? 'dark' : 'light';

  return {
    language,
    colorScheme,
    dateFormat: CANADA_DEFAULTS.dateFormat,
    decimalSeparator: CANADA_DEFAULTS.decimalSeparator,
  };
}

const initialPrefs = getInitialPreferences();

export const usePreferencesStore = create<PreferencesState>()(
  persist(
    (set, get) => ({
      language: initialPrefs.language,
      colorScheme: initialPrefs.colorScheme,
      homeCurrency: deviceHomeCurrency(),
      dateFormat: initialPrefs.dateFormat,
      decimalSeparator: initialPrefs.decimalSeparator,
      hasCompletedOnboarding: false,
      llmRefinementEnabled: false,

      setLanguage: (lang: SupportedLanguage) => {
        i18nChangeLanguage(lang);
        set({ language: lang });
      },

      setColorScheme: (scheme: ColorScheme) => {
        set({ colorScheme: scheme });
      },

      setLlmRefinementEnabled: (enabled: boolean) => set({ llmRefinementEnabled: enabled }),

      completeOnboarding: () => {
        set({ hasCompletedOnboarding: true });
      },

      resetOnboarding: () => {
        set({ hasCompletedOnboarding: false });
      },

      formatPrice: (amount: number | null, currencyCode?: string | null) => {
        const { homeCurrency, language } = get();
        return formatPriceUtil(
          amount,
          getCurrency(currencyCode ?? homeCurrency.code),
          getNumberLocale(language)
        );
      },

      formatAmountInput: (amount: number | null | undefined, decimals?: number) =>
        formatAmountInputUtil(amount, getNumberLocale(get().language), decimals),
    }),
    {
      name: 'user-preferences',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        language: state.language,
        colorScheme: state.colorScheme,
        dateFormat: state.dateFormat,
        decimalSeparator: state.decimalSeparator,
        hasCompletedOnboarding: state.hasCompletedOnboarding,
        llmRefinementEnabled: state.llmRefinementEnabled,
      }),
      onRehydrateStorage: () => (state) => {
        if (state) {
          state.language = state.language === 'en' ? 'en' : 'fr';
          state.homeCurrency = deviceHomeCurrency();
          i18nChangeLanguage(state.language);
        }
      },
    }
  )
);

/**
 * Amount formatters for the current UI language. They are rebuilt when the
 * language or home currency changes, so memoised consumers (React Compiler)
 * re-format instead of keeping the old language's output.
 */
export function useFormatPrice() {
  const language = usePreferencesStore((state) => state.language);
  const homeCurrency = usePreferencesStore((state) => state.homeCurrency);

  return useMemo(() => {
    const locale = getNumberLocale(language);
    return {
      formatPrice: (amount: number | null, currencyCode?: string | null) =>
        formatPriceUtil(amount, getCurrency(currencyCode ?? homeCurrency.code), locale),
      formatAmountInput: (amount: number | null | undefined, decimals?: number) =>
        formatAmountInputUtil(amount, locale, decimals),
      homeCurrency,
    };
  }, [language, homeCurrency]);
}
