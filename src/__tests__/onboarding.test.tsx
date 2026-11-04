import { act, fireEvent, render, screen } from '@testing-library/react-native';
import OnboardingScreen from '@/app/onboarding';
import { usePreferencesStore } from '@/src/store/preferences';

jest.mock('expo-router', () => ({ useRouter: () => ({ replace: jest.fn() }) }));
jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Ionicons' }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

describe('OnboardingScreen', () => {
  beforeEach(() => act(() => usePreferencesStore.getState().setLanguage('fr')));
  it('scrolls, so the sample ticket and controls fit short phones', () => {
    render(<OnboardingScreen />);
    expect(screen.getByTestId('onboarding-scroll')).toBeTruthy();
  });

  it('offers French and English, and can switch to English', () => {
    render(<OnboardingScreen />);
    expect(screen.getByRole('button', { name: 'Français' })).toBeTruthy();
    expect(screen.queryByText('ES')).toBeNull();
    expect(screen.queryByText('Español')).toBeNull();
    fireEvent.press(screen.getByRole('button', { name: 'English' }));
    expect(usePreferencesStore.getState().language).toBe('en');
  });
});
