import { formatNumber, t } from '.';

export type Measure = 'kcal' | 'g' | 'ml' | 'kg' | 'lb' | 'cm' | 'ft' | 'in';

/** Such as "1,200 kcal". */
export const measure = (value: number | string, unit: Measure): string =>
  t(`{x} ${unit}`, { x: typeof value === 'number' ? formatNumber(value) : value });

/** One decimal at most, and exactly one when `always`. */
export const formatDecimal = (value: number, always = false): string =>
  formatNumber(value, { maximumFractionDigits: 1, minimumFractionDigits: always ? 1 : 0 });
