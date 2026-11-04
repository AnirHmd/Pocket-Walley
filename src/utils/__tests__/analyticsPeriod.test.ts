import { selectedPeriodRange, previousSelectedRange, shiftPeriod } from '../analyticsPeriod';
import { fillBuckets } from '../charts';

describe('selected analytics periods', () => {
  it('includes a full past month, without including the first day of the following month', () => {
    const range = selectedPeriodRange('month', new Date(2026, 9, 20));
    expect(range.start).toEqual(new Date(2026, 9, 1));
    expect(range.end).toEqual(new Date(2026, 9, 31, 23, 59, 59, 999));
    expect(fillBuckets('month', [{ date: '2026-10-26', amount: 18.37 }], range.end)).toHaveLength(
      31
    );
    expect(
      fillBuckets('month', [{ date: '2026-10-26', amount: 18.37 }], range.end)[25].amount
    ).toBe(18.37);
  });

  it('clamps dates when navigating from a 31-day month into February', () => {
    expect(shiftPeriod('month', new Date(2026, 0, 31), 1)).toEqual(new Date(2026, 1, 28));
    expect(shiftPeriod('month', new Date(2024, 0, 31), 1)).toEqual(new Date(2024, 1, 29));
    expect(shiftPeriod('year', new Date(2024, 1, 29), 1)).toEqual(new Date(2025, 1, 28));
  });

  it('crosses year boundaries and compares the selected month with its predecessor', () => {
    const january = selectedPeriodRange('month', new Date(2026, 0, 1));
    const previous = previousSelectedRange('month', january);
    expect(previous.start).toEqual(new Date(2025, 11, 1));
    expect(previous.end).toEqual(new Date(2025, 11, 31, 23, 59, 59, 999));
  });

  it('uses Monday through Sunday for a selected week', () => {
    const week = selectedPeriodRange('week', new Date(2026, 10, 8));
    expect(week.start).toEqual(new Date(2026, 10, 2));
    expect(week.end).toEqual(new Date(2026, 10, 8, 23, 59, 59, 999));
    expect(previousSelectedRange('week', week).start).toEqual(new Date(2026, 9, 26));
  });

  it('keeps leap day and year charts within the selected dates', () => {
    const day = selectedPeriodRange('day', new Date(2024, 1, 29));
    expect(fillBuckets('day', [{ date: '2024-02-29', amount: 10 }], day.end)).toEqual([
      { key: '2024-02-29', amount: 10, isCurrent: true },
    ]);
    const year = selectedPeriodRange('year', new Date(2024, 1, 29));
    expect(fillBuckets('year', [], year.end)).toHaveLength(12);
    expect(year.end).toEqual(new Date(2024, 11, 31, 23, 59, 59, 999));
  });
});
