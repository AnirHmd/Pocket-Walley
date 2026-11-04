import { fireEvent, render, screen } from '@testing-library/react-native';
import { SavedProductSuggestions } from '../SavedProductSuggestions';
import { findSavedProducts } from '@/src/db/queries/items';
import { lightColors } from '@/src/theme/colors';
import { changeLanguage } from '@/src/i18n';

jest.mock('@/src/db/queries/items', () => ({ findSavedProducts: jest.fn() }));

beforeEach(() => {
  changeLanguage('fr');
  jest.mocked(findSavedProducts).mockResolvedValue([]);
});

it('offers an already saved product and returns its category when selected', async () => {
  const product = {
    name: 'Frites',
    unitPrice: 4.5,
    unit: 'each' as const,
    categoryId: 42,
    categoryName: 'Accompagnements',
  };
  jest.mocked(findSavedProducts).mockResolvedValue([product]);
  const onSelect = jest.fn();
  render(
    <SavedProductSuggestions
      visible
      name="frite"
      currency="CAD"
      onSelect={onSelect}
      colors={lightColors}
    />
  );
  expect(await screen.findByText('Frites')).toBeTruthy();
  expect(screen.getByText(/Dernier prix unitaire/)).toBeTruthy();
  expect(findSavedProducts).toHaveBeenCalledWith('frite', 'CAD');
  fireEvent.press(screen.getByRole('button', { name: 'Utiliser Frites' }));
  expect(onSelect).toHaveBeenCalledWith(product);
  expect(screen.queryByText('Frites')).toBeNull();
});
