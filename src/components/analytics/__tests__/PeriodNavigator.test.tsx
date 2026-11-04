import { fireEvent, render, screen } from '@testing-library/react-native';
import { PeriodNavigator } from '../PeriodNavigator';
import { lightColors } from '../../../theme/colors';
import { changeLanguage } from '../../../i18n';

jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Ionicons' }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
beforeEach(() => changeLanguage('fr'));

it('can move to the previous month and jump directly to another month and year', () => {
  const onChange = jest.fn();
  render(
    <PeriodNavigator
      period="month"
      anchor={new Date(2026, 10, 3)}
      onChange={onChange}
      colors={lightColors}
      language="fr"
    />
  );
  fireEvent.press(screen.getByRole('button', { name: 'Période précédente' }));
  expect(onChange).toHaveBeenLastCalledWith(new Date(2026, 9, 3));
  fireEvent.press(screen.getByRole('button', { name: 'Choisir une date ou une période' }));
  fireEvent.changeText(screen.getByLabelText('Mois'), '2');
  fireEvent.changeText(screen.getByLabelText('Année'), '2024');
  fireEvent.press(screen.getByRole('button', { name: 'Terminé' }));
  expect(onChange).toHaveBeenLastCalledWith(new Date(2024, 1, 1));
});

it('rejects an invalid day rather than moving into the following month', () => {
  const onChange = jest.fn();
  render(
    <PeriodNavigator
      period="day"
      anchor={new Date(2026, 10, 3)}
      onChange={onChange}
      colors={lightColors}
      language="fr"
    />
  );
  fireEvent.press(screen.getByRole('button', { name: 'Choisir une date ou une période' }));
  fireEvent.changeText(screen.getByLabelText('Jour'), '31');
  fireEvent.changeText(screen.getByLabelText('Mois'), '2');
  fireEvent.press(screen.getByRole('button', { name: 'Terminé' }));
  expect(screen.getByRole('alert')).toBeTruthy();
  expect(onChange).not.toHaveBeenCalled();
});
