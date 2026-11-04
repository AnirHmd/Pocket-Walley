import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { usePreferencesStore } from '../store/preferences';
import { selectedPeriodLabel, selectedPeriodRange, shiftPeriod } from '../utils/analyticsPeriod';
import AnalyticsScreen from '@/app/(tabs)/analytics';
import {
  getAnalyticsSummary,
  getPeriodComparison,
  getTotalsByCurrency,
} from '@/src/db/queries/analytics';

beforeEach(() => {
  act(() => usePreferencesStore.getState().setLanguage('en'));
  jest.mocked(getAnalyticsSummary).mockReset().mockResolvedValue(monthData);
  jest
    .mocked(getPeriodComparison)
    .mockReset()
    .mockResolvedValue({ current: 123.53, previous: 72.35 });
  jest
    .mocked(getTotalsByCurrency)
    .mockReset()
    .mockResolvedValue([{ currency: 'EUR', total: 123.53 }]);
});

jest.mock('@/src/components/ui/EmptyState', () => ({ EmptyState: () => null }));
jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Ionicons' }));
jest.mock('react-native-gifted-charts', () => ({ BarChart: () => null }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('expo-router', () => ({
  useFocusEffect: (effect: () => void) => jest.requireActual('react').useEffect(effect, [effect]),
}));
jest.mock('@/src/db/provider', () => ({ useDatabaseReady: () => ({ isReady: true }) }));
jest.mock('@/src/db/queries/analytics', () => ({
  getAnalyticsSummary: jest.fn(),
  getPeriodComparison: jest.fn(),
  getTotalsByCurrency: jest.fn(),
}));

const monthData = {
  total: 123.53,
  average: 24.71,
  receiptCount: 5,
  currencies: ['EUR'],
  spendingByDay: [],
  spendingByCategory: [],
  spendingByStore: [],
};

// A whole screen renders here; under a full parallel run that can pass the 5 s default.
jest.setTimeout(20000);

describe('AnalyticsScreen', () => {
  it('keeps describing the period it is showing while the next one loads', async () => {
    jest.mocked(getAnalyticsSummary).mockResolvedValueOnce(monthData);
    jest.mocked(getPeriodComparison).mockResolvedValue({ current: 123.53, previous: 72.35 });
    jest.mocked(getTotalsByCurrency).mockResolvedValue([{ currency: 'EUR', total: 123.53 }]);

    render(<AnalyticsScreen />);
    await act(async () => {});
    const monthLabel = selectedPeriodLabel('month', new Date(), 'en');
    expect(screen.getAllByText(monthLabel)).toHaveLength(2);

    jest.mocked(getAnalyticsSummary).mockReturnValueOnce(new Promise(() => {}));
    fireEvent.press(screen.getByRole('button', { name: 'Year' }));
    await act(async () => {});

    expect(screen.getAllByText(monthLabel)).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Year' })).toBeTruthy();
  });

  it('queries the previous calendar month when the previous arrow is pressed', async () => {
    render(<AnalyticsScreen />);
    await act(async () => {});
    fireEvent.press(screen.getByRole('button', { name: 'Previous period' }));
    await act(async () => {});
    expect(getAnalyticsSummary).toHaveBeenLastCalledWith(
      'month',
      'EUR',
      selectedPeriodRange('month', shiftPeriod('month', new Date(), -1))
    );
  });

  it('ignores an older request that completes after the latest navigation', async () => {
    render(<AnalyticsScreen />);
    await act(async () => {});
    let resolvePrevious!: (value: typeof monthData) => void;
    let resolveLatest!: (value: typeof monthData) => void;
    jest.mocked(getAnalyticsSummary).mockReturnValueOnce(
      new Promise((resolve) => {
        resolvePrevious = resolve;
      })
    );
    fireEvent.press(screen.getByRole('button', { name: 'Previous period' }));
    await act(async () => {});
    jest.mocked(getAnalyticsSummary).mockReturnValueOnce(
      new Promise((resolve) => {
        resolveLatest = resolve;
      })
    );
    fireEvent.press(screen.getByRole('button', { name: 'Next period' }));
    await act(async () => {});
    await act(async () => {
      resolveLatest({ ...monthData, total: 200 });
    });
    await act(async () => {
      resolvePrevious({ ...monthData, total: 900 });
    });
    expect(screen.getByText('€200.00')).toBeTruthy();
    expect(screen.queryByText('€900.00')).toBeNull();
  });
});
