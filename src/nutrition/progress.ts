import type { Total } from '@/foods/food';
import { t } from '@/i18n';
import { measure } from '@/i18n/measure';

/** `share` is how full a bar is, from 0 to 1. */
export type Progress = { eaten: string; left: string | null; share: number | null };

/** Rounds first, so the numbers people see always add up. */
export function describeProgress(
  { value, atLeast }: Total,
  target: number | null,
  unit: 'kcal' | 'g',
): Progress {
  const rounded = Math.round(value);
  const orMore = (x: string) => (atLeast ? t('At least {x}', { x }) : x);
  if (target === null) return { eaten: orMore(measure(rounded, unit)), left: null, share: null };

  const over = rounded - target;
  const difference = { x: measure(Math.abs(over), unit) };
  return {
    eaten: orMore(t('{x} of {y}', { x: rounded, y: measure(target, unit) })),
    left:
      over > 0
        ? orMore(t('{x} over', difference))
        : atLeast
          ? t('Up to {x}', { x: t('{x} left', difference) })
          : t('{x} left', difference),
    share: target > 0 ? Math.min(1, value / target) : over > 0 ? 1 : 0,
  };
}
