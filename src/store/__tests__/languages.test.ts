import AsyncStorage from '@react-native-async-storage/async-storage';
import { usePreferencesStore } from '../preferences';
import i18n, { SUPPORTED_LANGUAGES } from '../../i18n';

it('only registers French and English for the interface', () => {
  expect(SUPPORTED_LANGUAGES.map((language) => language.code)).toEqual(['fr', 'en']);
  expect(i18n.hasResourceBundle('es', 'translation')).toBe(false);
});

it('replaces a previously saved Spanish preference with French without resetting onboarding or the theme', async () => {
  await AsyncStorage.setItem(
    'user-preferences',
    JSON.stringify({
      state: {
        language: 'es',
        colorScheme: 'dark',
        hasCompletedOnboarding: true,
      },
      version: 0,
    })
  );
  await usePreferencesStore.persist.rehydrate();
  expect(usePreferencesStore.getState()).toMatchObject({
    language: 'fr',
    colorScheme: 'dark',
    hasCompletedOnboarding: true,
  });
  expect(i18n.language).toBe('fr');
});
