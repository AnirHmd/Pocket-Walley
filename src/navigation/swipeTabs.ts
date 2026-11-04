export const TAB_PATHS = ['/', '/scan', '/history', '/analytics'] as const;
export const TAB_ROUTES = [
  '/(tabs)',
  '/(tabs)/scan',
  '/(tabs)/history',
  '/(tabs)/analytics',
] as const;
export type TabRoute = (typeof TAB_ROUTES)[number];

interface Swipe {
  translationX: number;
  translationY: number;
  velocityX: number;
}

export function swipeTabTarget(pathname: string, swipe: Swipe): TabRoute | null {
  const current = TAB_PATHS.findIndex((path) => path === pathname);
  if (current < 0) return null;
  const { translationX: dx, translationY: dy, velocityX } = swipe;
  if (![dx, dy, velocityX].every(Number.isFinite)) return null;
  if (
    Math.abs(dx) < 64 &&
    !(Math.abs(dx) >= 35 && Math.abs(velocityX) >= 700 && dx * velocityX > 0)
  )
    return null;
  if (Math.abs(dx) < Math.abs(dy) * 2) return null;
  const next = current + (dx < 0 ? 1 : -1);
  return TAB_ROUTES[next] ?? null;
}
