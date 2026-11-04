import { swipeTabTarget } from '../swipeTabs';

const left = { translationX: -110, translationY: 5, velocityX: -100 };
const right = { translationX: 110, translationY: 5, velocityX: 100 };

it('moves through the tabs in menu order and supports the reverse direction', () => {
  expect(swipeTabTarget('/', left)).toBe('/(tabs)/scan');
  expect(swipeTabTarget('/scan', left)).toBe('/(tabs)/history');
  expect(swipeTabTarget('/history', left)).toBe('/(tabs)/analytics');
  expect(swipeTabTarget('/history', right)).toBe('/(tabs)/scan');
  expect(swipeTabTarget('/scan', right)).toBe('/(tabs)');
});

it('does not wrap around at the ends or change a receipt editor or another screen', () => {
  expect(swipeTabTarget('/', right)).toBeNull();
  expect(swipeTabTarget('/analytics', left)).toBeNull();
  expect(swipeTabTarget('/receipt/42', left)).toBeNull();
  expect(swipeTabTarget('/scan/review', left)).toBeNull();
});

it('ignores taps, vertical scrolling, diagonal movement and invalid coordinates', () => {
  expect(swipeTabTarget('/', { translationX: -5, translationY: 0, velocityX: -900 })).toBeNull();
  expect(swipeTabTarget('/', { translationX: -40, translationY: 200, velocityX: -900 })).toBeNull();
  expect(swipeTabTarget('/', { translationX: -100, translationY: 80, velocityX: 0 })).toBeNull();
  expect(swipeTabTarget('/', { ...left, translationX: Number.NaN })).toBeNull();
});

it('accepts a short, fast, intentional horizontal swipe', () => {
  expect(swipeTabTarget('/', { translationX: -40, translationY: 4, velocityX: -900 })).toBe(
    '/(tabs)/scan'
  );
});
