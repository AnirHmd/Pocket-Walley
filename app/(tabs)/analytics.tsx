import { useState, useCallback, useRef } from 'react';
import { View, Text, ScrollView, ActivityIndicator, RefreshControl, Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useFocusEffect } from 'expo-router';
import { BarChart } from 'react-native-gifted-charts';
import { useDatabaseReady } from '@/src/db/provider';
import {
  getAnalyticsSummary,
  getPeriodComparison,
  getTotalsByCurrency,
} from '@/src/db/queries/analytics';
import { pickPrimaryCurrency } from '@/src/utils/currencyTotals';
import { CurrencySelector } from '@/src/components/ui/CurrencySelector';
import { useFormatPrice, usePreferencesStore } from '@/src/store/preferences';
import { useAppColors } from '@/src/hooks/useAppColors';
import { useLayout } from '@/src/hooks/useLayout';
import { EmptyState } from '@/src/components/ui/EmptyState';
import { Amount } from '@/src/components/ui/Amount';
import { ReadingColumn } from '@/src/components/ui/ReadingColumn';
import { ScreenHeader } from '@/src/components/ui/ScreenHeader';
import { SectionHeader } from '@/src/components/ui/SectionHeader';
import { SegmentedControl } from '@/src/components/ui/SegmentedControl';
import { RankedList } from '@/src/components/analytics/RankedList';
import { fonts } from '@/src/theme/type';
import { getCurrency, getNumberLocale } from '@/src/config/currency';
import { createScopedLogger } from '@/src/utils/debug';
import { selectedPeriodRange, selectedPeriodLabel } from '@/src/utils/analyticsPeriod';
import { PeriodNavigator } from '@/src/components/analytics/PeriodNavigator';
import { categoryLabel } from '@/src/utils/categoryLabel';
import { axisLabels, fillBuckets, niceScale, type Bucket } from '@/src/utils/charts';
import { describeChange, type ComparablePeriod } from '@/src/utils/periods';

const logger = createScopedLogger('Analytics');

const CHART_HEIGHT = 180;
/** Wide enough for `31` or a narrow weekday, centred under a bar narrower than it. */
const X_LABEL_WIDTH = 24;

type AnalyticsData = Awaited<ReturnType<typeof getAnalyticsSummary>>;

function bucketLabel(
  bucket: Bucket,
  period: ComparablePeriod,
  language: 'en' | 'es' | 'fr',
  today: number
): string {
  const [year, month, day] = bucket.key.split('-').map(Number);
  if (period === 'day') return String(day);
  if (period === 'year') {
    return new Date(year, month - 1, 1).toLocaleDateString(
      language === 'fr' ? 'fr-CA' : language === 'es' ? 'es-ES' : 'en-CA',
      {
        month: 'narrow',
      }
    );
  }
  if (period === 'week') {
    return new Date(year, month - 1, day).toLocaleDateString(
      language === 'fr' ? 'fr-CA' : language === 'es' ? 'es-ES' : 'en-CA',
      { weekday: 'narrow' }
    );
  }
  const roundDay = day % 5 === 0 && today - day >= 3;
  return day === 1 || roundDay || bucket.isCurrent ? String(day) : '';
}

export default function AnalyticsScreen() {
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  const colors = useAppColors();
  const { isReady } = useDatabaseReady();
  const { formatPrice, homeCurrency } = useFormatPrice();
  const language = usePreferencesStore((state) => state.language);
  const layout = useLayout();

  const chartWidth = Math.max(240, layout.contentWidth - 40 - 56);

  const [period, setPeriod] = useState<ComparablePeriod>('month');
  const [anchor, setAnchor] = useState(() => new Date());
  const [shownAnchor, setShownAnchor] = useState(() => new Date());
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [previousTotal, setPreviousTotal] = useState(0);
  const [shownPeriod, setShownPeriod] = useState<ComparablePeriod>('month');
  const [chosenCurrency, setChosenCurrency] = useState<string | null>(null);
  const [activeCurrency, setActiveCurrency] = useState(homeCurrency.code);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const hasDataRef = useRef(false);
  const requestRef = useRef(0);
  const [isUpdating, setIsUpdating] = useState(false);
  const [loadError, setLoadError] = useState(false);

  const loadAnalytics = useCallback(
    async (refresh = false) => {
      if (!isReady) return;
      const request = ++requestRef.current;
      const range = selectedPeriodRange(period, anchor);
      setIsUpdating(true);
      setLoadError(false);

      if (refresh) {
        setIsRefreshing(true);
      } else if (!hasDataRef.current) {
        setIsLoading(true);
      }
      try {
        const totals = await getTotalsByCurrency(period, range);
        if (request !== requestRef.current) return;
        const currency =
          chosenCurrency && totals.some((total) => total.currency === chosenCurrency)
            ? chosenCurrency
            : pickPrimaryCurrency(totals, homeCurrency.code);
        const [analyticsData, comparison] = await Promise.all([
          getAnalyticsSummary(period, currency, range),
          getPeriodComparison(period, currency, range),
        ]);
        if (request !== requestRef.current) return;
        hasDataRef.current = true;
        setData(analyticsData);
        setPreviousTotal(comparison.previous);
        setShownPeriod(period);
        setShownAnchor(anchor);
        setActiveCurrency(currency);
      } catch (error) {
        if (request !== requestRef.current) return;
        setLoadError(true);
        logger.error('Failed to load analytics:', error);
      } finally {
        if (request === requestRef.current) {
          setIsLoading(false);
          setIsRefreshing(false);
          setIsUpdating(false);
        }
      }
    },
    [isReady, period, anchor, chosenCurrency, homeCurrency.code]
  );

  const money = (amount: number | null) => formatPrice(amount, activeCurrency);

  useFocusEffect(
    useCallback(() => {
      loadAnalytics();
      return () => {
        requestRef.current += 1;
      };
    }, [loadAnalytics])
  );

  const periodOptions: { value: ComparablePeriod; label: string }[] = [
    { value: 'day', label: t('analytics.day') },
    { value: 'week', label: t('analytics.week') },
    { value: 'month', label: t('analytics.month') },
    { value: 'year', label: t('analytics.year') },
  ];
  const periodLabel = selectedPeriodLabel(shownPeriod, shownAnchor, language);

  if (!isReady || isLoading) {
    return (
      <View
        className="flex-1 bg-background dark:bg-background-dark justify-center items-center"
        style={{ paddingTop: insets.top }}
      >
        <ActivityIndicator size="large" color={colors.action} />
      </View>
    );
  }

  const hasData = !!data && data.receiptCount > 0;
  const shownRange = selectedPeriodRange(shownPeriod, shownAnchor);
  const buckets = data ? fillBuckets(shownPeriod, data.spendingByDay, shownRange.end) : [];
  const scale = niceScale(Math.max(0, ...buckets.map((bucket) => bucket.amount)));
  const barSlot = chartWidth / Math.max(buckets.length, 1);
  const barWidth = Math.max(3, Math.min(24, Math.floor(barSlot * 0.6)));
  const barData = buckets.map((bucket) => ({
    value: bucket.amount,
    label: bucketLabel(bucket, shownPeriod, language, shownRange.end.getDate()),
    frontColor: bucket.isCurrent ? colors.action : colors.chartRest,
  }));

  const change = data ? describeChange(data.total, previousTotal) : null;
  const comparisonText = change
    ? t(`analytics.${change.direction}`, {
        amount: money(change.delta),
      })
    : null;

  const secondary = { fontFamily: fonts.regular, fontSize: 13, color: colors.textSecondary };
  const categoryRows =
    data?.spendingByCategory
      .filter((item) => item.amount > 0)
      .slice(0, 6)
      .map((item) => ({
        key: String(item.categoryId),
        label: categoryLabel(item.categoryName, t),
        amount: money(item.amount),
        share: item.percentage,
      })) ?? [];
  const storeRows =
    data?.spendingByStore.slice(0, 5).map((store) => ({
      key: String(store.storeId),
      label: store.storeName || t('scan.unknownStore'),
      amount: money(store.amount),
      share: store.percentage,
      meta: t('common.receiptCount', { count: store.receiptCount }),
    })) ?? [];

  return (
    <View
      className="flex-1 bg-background dark:bg-background-dark"
      style={{ paddingTop: insets.top }}
    >
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingBottom: insets.bottom + 20 }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => loadAnalytics(true)}
            tintColor={colors.action}
            colors={[colors.action]}
          />
        }
      >
        <ReadingColumn>
          <ScreenHeader title={t('analytics.title')} />
          <View className="px-5 py-3 gap-3">
            <SegmentedControl
              options={periodOptions}
              value={period}
              onChange={setPeriod}
              accessibilityLabel={t('analytics.title')}
            />
            <PeriodNavigator
              period={period}
              anchor={anchor}
              onChange={setAnchor}
              colors={colors}
              language={language}
            />
            {isUpdating && (
              <ActivityIndicator accessibilityLabel={t('common.loading')} color={colors.action} />
            )}
            {loadError && (
              <Pressable accessibilityRole="button" onPress={() => loadAnalytics()}>
                <Text style={{ color: colors.error, fontFamily: fonts.regular }}>
                  {t('errors.loadFailed')}
                </Text>
              </Pressable>
            )}
            {data && data.currencies.length > 1 ? (
              <CurrencySelector
                currencies={data.currencies}
                selected={activeCurrency}
                onSelect={setChosenCurrency}
                accessibilityLabel={t('receipt.currency')}
              />
            ) : null}
          </View>
        </ReadingColumn>

        {!hasData || !data ? (
          <ReadingColumn>
            <View className="py-20">
              <EmptyState
                icon="stats-chart-outline"
                title={t('analytics.noData')}
                description={t('analytics.noDataDesc')}
              />
            </View>
          </ReadingColumn>
        ) : (
          <View className="w-full mx-auto px-5" style={{ maxWidth: layout.contentWidth }}>
            <View className="mt-3">
              <Text style={{ ...secondary, fontSize: 15 }}>{periodLabel}</Text>
              <Amount size="hero" className="mt-1">
                {money(data.total)}
              </Amount>
              {comparisonText ? (
                <Text style={{ ...secondary, marginTop: 6 }}>{comparisonText}</Text>
              ) : null}
              <Text style={{ ...secondary, marginTop: comparisonText ? 2 : 6 }}>
                {t('analytics.averagePerReceipt', { amount: money(data.average) })}
              </Text>
            </View>

            <View className="mt-8">
              <SectionHeader title={t('analytics.spendingOverTime')} />
              <View style={{ marginLeft: -8 }}>
                <BarChart
                  data={barData}
                  width={chartWidth}
                  height={CHART_HEIGHT}
                  barWidth={barWidth}
                  spacing={Math.max(1, Math.floor(barSlot - barWidth))}
                  initialSpacing={Math.max(1, Math.floor((barSlot - barWidth) / 2))}
                  barBorderRadius={2}
                  labelWidth={X_LABEL_WIDTH}
                  maxValue={scale.top}
                  noOfSections={scale.sections}
                  stepValue={scale.step}
                  yAxisThickness={0}
                  xAxisThickness={1}
                  xAxisColor={colors.border}
                  rulesColor={colors.border}
                  rulesType="solid"
                  yAxisLabelWidth={52}
                  yAxisTextStyle={{
                    color: colors.textTertiary,
                    fontSize: 12,
                    fontFamily: fonts.regular,
                  }}
                  xAxisLabelTextStyle={{
                    color: colors.textTertiary,
                    fontSize: 12,
                    fontFamily: fonts.regular,
                    width: X_LABEL_WIDTH,
                    marginLeft: (barWidth - X_LABEL_WIDTH) / 2,
                    textAlign: 'center',
                  }}
                  yAxisLabelTexts={axisLabels(
                    scale,
                    getCurrency(activeCurrency),
                    getNumberLocale(language)
                  )}
                  isAnimated={false}
                  disablePress
                />
              </View>
            </View>

            <View className={layout.columns === 2 ? 'flex-row gap-8 mt-8' : 'mt-8'}>
              {categoryRows.length > 0 && (
                <View className={layout.columns === 2 ? 'flex-1' : 'mb-8'}>
                  <SectionHeader title={t('analytics.byCategory')} />
                  <RankedList rows={categoryRows} />
                </View>
              )}
              {storeRows.length > 0 && (
                <View className={layout.columns === 2 ? 'flex-1' : ''}>
                  <SectionHeader title={t('analytics.byStore')} />
                  <RankedList rows={storeRows} />
                </View>
              )}
            </View>
          </View>
        )}
      </ScrollView>
    </View>
  );
}
