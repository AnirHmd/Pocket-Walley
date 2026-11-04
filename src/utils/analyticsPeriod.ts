import type { ComparablePeriod, DateRange } from './periods';

export function selectedPeriodRange(period: ComparablePeriod, anchor: Date): DateRange {
  const y = anchor.getFullYear();
  const m = anchor.getMonth();
  const d = anchor.getDate();
  let start = new Date(y, m, d);
  let end = new Date(y, m, d + 1);
  if (period === 'week') {
    const monday = d - ((anchor.getDay() + 6) % 7);
    start = new Date(y, m, monday);
    end = new Date(y, m, monday + 7);
  } else if (period === 'month') {
    start = new Date(y, m, 1);
    end = new Date(y, m + 1, 1);
  } else if (period === 'year') {
    start = new Date(y, 0, 1);
    end = new Date(y + 1, 0, 1);
  }
  end.setMilliseconds(-1);
  return { start, end };
}

export function shiftPeriod(period: ComparablePeriod, anchor: Date, offset: number): Date {
  const y = anchor.getFullYear();
  const m = anchor.getMonth();
  const d = anchor.getDate();
  if (period === 'day' || period === 'week')
    return new Date(y, m, d + offset * (period === 'week' ? 7 : 1));
  const target = new Date(
    period === 'year' ? y + offset : y,
    period === 'month' ? m + offset : m,
    1
  );
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(d, lastDay));
  return target;
}

export function previousSelectedRange(period: ComparablePeriod, range: DateRange): DateRange {
  return selectedPeriodRange(period, shiftPeriod(period, range.start, -1));
}

export function selectedPeriodLabel(
  period: ComparablePeriod,
  anchor: Date,
  language: string
): string {
  const locale = language === 'fr' ? 'fr-CA' : 'en-CA';
  if (period === 'year') return String(anchor.getFullYear());
  if (period === 'month')
    return anchor.toLocaleDateString(locale, { month: 'long', year: 'numeric' });
  const format = (date: Date) =>
    date.toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' });
  if (period === 'day') return format(anchor);
  const range = selectedPeriodRange(period, anchor);
  return `${format(range.start)} – ${format(range.end)}`;
}
