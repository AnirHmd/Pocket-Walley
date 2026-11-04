import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { CategoryPickerModal } from '../modals/CategoryPickerModal';
import { findOrCreateCategory } from '@/src/db/queries/categories';
import { lightColors } from '@/src/theme/colors';
import { changeLanguage } from '@/src/i18n';

jest.mock('@/src/db/queries/categories', () => ({ findOrCreateCategory: jest.fn() }));
jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Ionicons' }));
jest.mock('@shopify/flash-list', () => ({ FlashList: () => null }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

beforeEach(() => changeLanguage('fr'));

it('persists a new category before selecting it', async () => {
  const category = {
    id: 42,
    name: 'Frites',
    icon: 'pricetag-outline',
    color: '#93BD57',
    parentId: null,
    keywords: [],
    isDefault: false,
    createdAt: new Date(),
    syncId: null,
  };
  jest.mocked(findOrCreateCategory).mockResolvedValue(category);
  const onCreated = jest.fn();
  const onSelect = jest.fn();
  render(
    <CategoryPickerModal
      visible
      onClose={jest.fn()}
      onSelect={onSelect}
      onCreated={onCreated}
      categories={[]}
      selectedCategoryId={null}
      colors={lightColors}
    />
  );
  fireEvent.changeText(screen.getByLabelText('Nom de la nouvelle catégorie'), 'Frites');
  fireEvent.press(screen.getByRole('button', { name: 'Créer et sélectionner' }));
  await waitFor(() => expect(onSelect).toHaveBeenCalledWith(42));
  expect(findOrCreateCategory).toHaveBeenCalledWith('Frites');
  expect(onCreated).toHaveBeenCalledWith(category);
});

it('keeps the form open when saving fails', async () => {
  jest.mocked(findOrCreateCategory).mockRejectedValue(new Error('Storage unavailable'));
  const onSelect = jest.fn();
  render(
    <CategoryPickerModal
      visible
      onClose={jest.fn()}
      onSelect={onSelect}
      categories={[]}
      selectedCategoryId={null}
      colors={lightColors}
    />
  );
  fireEvent.changeText(screen.getByLabelText('Nom de la nouvelle catégorie'), 'Frites');
  fireEvent.press(screen.getByRole('button', { name: 'Créer et sélectionner' }));
  expect(await screen.findByRole('alert')).toBeTruthy();
  expect(onSelect).not.toHaveBeenCalled();
});
