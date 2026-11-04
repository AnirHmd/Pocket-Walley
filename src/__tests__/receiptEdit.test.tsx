import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import ReceiptDetailScreen from '@/app/receipt/[id]';
import { getReceiptById, updateReceipt } from '@/src/db/queries/receipts';
import { getItemsByReceiptId, createItem, updateItem } from '@/src/db/queries/items';
import { getCategories, findOrCreateCategory } from '@/src/db/queries/categories';
import { usePreferencesStore } from '@/src/store/preferences';
import type { Receipt } from '@/src/db/schema/receipts';

jest.mock('@/src/db/client', () => ({ db: {} }));
jest.mock('@/src/utils/toast', () => ({ showSuccessToast: jest.fn(), showErrorToast: jest.fn() }));
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ id: '42' }),
  useRouter: () => ({ back: jest.fn() }),
}));
jest.mock('@/src/db/provider', () => ({ useDatabaseReady: () => ({ isReady: true }) }));
jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Ionicons' }));
jest.mock('expo-image', () => ({ Image: 'Image' }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@shopify/flash-list', () => ({ FlashList: () => null }));
jest.mock('@/src/db/queries/receipts', () => ({
  getReceiptById: jest.fn(),
  updateReceipt: jest.fn(),
  deleteReceipt: jest.fn(),
}));
jest.mock('@/src/db/queries/items', () => ({
  getItemsByReceiptId: jest.fn(),
  createItem: jest.fn(),
  updateItem: jest.fn(),
  deleteItem: jest.fn(),
  findSavedProducts: jest.fn(async () => []),
}));
jest.mock('@/src/db/queries/categories', () => ({
  getCategories: jest.fn(),
  findOrCreateCategory: jest.fn(),
}));
jest.mock('@/src/db/queries/stores', () => ({ findOrCreateStore: jest.fn() }));
jest.mock('@/src/db/queries/categorization', () => ({
  ...jest.requireActual('@/src/db/queries/categorization'),
  recordUserCorrection: jest.fn(),
}));

const date = new Date(2026, 9, 26, 14, 38, 3);
jest.setTimeout(20000);
const category = {
  id: 99,
  name: 'Rangement',
  icon: 'pricetag-outline',
  color: '#93BD57',
  parentId: null,
  keywords: [],
  isDefault: false,
  createdAt: date,
  syncId: null,
};
const receipt: Receipt = {
  id: 42,
  storeId: null,
  dateTime: date,
  totalAmount: 1837,
  currency: 'CAD',
  subtotal: 1598,
  taxAmount: 239,
  discountAmount: null,
  paymentMethod: 'card',
  imagePath: null,
  pdfPath: null,
  rawText: '',
  processingStatus: 'completed',
  confidence: 90,
  notes: null,
  createdAt: date,
  updatedAt: date,
  syncId: null,
};

beforeEach(() => {
  act(() => usePreferencesStore.getState().setLanguage('fr'));
  jest.mocked(getReceiptById).mockResolvedValue({ receipt, store: null, items: [] });
  jest.mocked(getItemsByReceiptId).mockResolvedValue(
    [1, 2].map((id) => ({
      item: {
        id,
        receiptId: 42,
        name: `Cintre ${id}`,
        normalizedName: `cintre ${id}`,
        price: 799,
        quantity: 1,
        unitPrice: 799,
        unit: 'each',
        categoryId: null,
        confidence: 100,
        isManuallyEdited: false,
        createdAt: date,
        syncId: null,
      },
      category: null,
    }))
  );
  jest.mocked(getCategories).mockResolvedValue([]);
  jest.mocked(findOrCreateCategory).mockResolvedValue(category);
});

it('creates a category when adding an article to a saved receipt, and keeps the taxes on save', async () => {
  render(<ReceiptDetailScreen />);
  await act(async () => {});
  fireEvent.press(screen.getByLabelText('Modifier le reçu'));
  fireEvent.press(screen.getByText('Ajouter un article'));
  fireEvent.press(screen.getByRole('button', { name: 'Choisir une catégorie' }));
  fireEvent.changeText(screen.getByLabelText('Nom de la nouvelle catégorie'), 'Rangement');
  fireEvent.press(screen.getByRole('button', { name: 'Créer et sélectionner' }));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Rangement' })).toBeTruthy());
  fireEvent.changeText(screen.getByPlaceholderText('Nom de l’article'), 'Boîte');
  fireEvent.changeText(screen.getByPlaceholderText('0,00'), '3,50');
  const saveButtons = screen.getAllByRole('button', { name: 'Enregistrer' });
  fireEvent.press(saveButtons[saveButtons.length - 1]);
  fireEvent.press(screen.getByRole('button', { name: 'Enregistrer' }));
  await waitFor(() =>
    expect(createItem).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Boîte',
        normalizedName: 'boite',
        categoryId: 99,
        price: 350,
        unitPrice: 350,
      })
    )
  );
  expect(updateReceipt).toHaveBeenCalledWith(
    42,
    expect.objectContaining({ totalAmount: 2187, taxAmount: 239, subtotal: 1948 })
  );
});

it('adds a multiline note without changing the receipt amounts, timestamp or products', async () => {
  render(<ReceiptDetailScreen />);
  await act(async () => {});
  fireEvent.press(screen.getByText('Ajouter une note…'));
  fireEvent.changeText(screen.getByLabelText('Notes'), '  Garantie de deux ans\nÀ conserver  ');
  fireEvent.press(screen.getByLabelText('Enregistrer'));
  await waitFor(() =>
    expect(updateReceipt).toHaveBeenCalledWith(
      42,
      expect.objectContaining({
        notes: 'Garantie de deux ans\nÀ conserver',
        totalAmount: 1837,
        taxAmount: 239,
        dateTime: date,
      })
    )
  );
  expect(updateItem).not.toHaveBeenCalled();
  expect(createItem).not.toHaveBeenCalled();
});

it('can remove an existing note by saving an empty field', async () => {
  jest
    .mocked(getReceiptById)
    .mockResolvedValue({ receipt: { ...receipt, notes: 'Ancienne note' }, store: null, items: [] });
  render(<ReceiptDetailScreen />);
  await act(async () => {});
  fireEvent.press(screen.getByLabelText('Modifier le reçu'));
  expect(screen.getByLabelText('Notes')).toHaveProp('value', 'Ancienne note');
  fireEvent.changeText(screen.getByLabelText('Notes'), '   ');
  fireEvent.press(screen.getByLabelText('Enregistrer'));
  await waitFor(() =>
    expect(updateReceipt).toHaveBeenCalledWith(42, expect.objectContaining({ notes: null }))
  );
});
