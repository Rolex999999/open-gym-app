import { t } from '@/i18n';
import { formatDecimal, measure } from '@/i18n/measure';

import type { Food, Nutrient, Unit } from './food';

/** Texts to translate where they are shown. */
export const NUTRIENT_LABELS: Record<Nutrient, string> = {
  calories: 'Calories',
  proteinG: 'Protein',
  carbsG: 'Carbs',
  sugarsG: 'Sugars',
  fatG: 'Fat',
};

export const UNIT_LABELS: Record<Unit, string> = {
  g: 'Grams',
  ml: 'Millilitres',
  serving: 'Servings',
};

const oneDecimal = (n: number) => formatDecimal(Math.round(n * 10) / 10);

export const formatNutrient = (nutrient: Nutrient, value: number | null) =>
  value === null
    ? t('unknown')
    : nutrient === 'calories'
      ? measure(Math.round(value), 'kcal')
      : measure(oneDecimal(value), 'g');

export const formatAmount = (amount: number, unit: Unit) =>
  unit === 'serving'
    ? t('{n} servings', { n: Math.round(amount * 10) / 10 })
    : measure(oneDecimal(amount), unit);

/** Such as "145 kcal per 100 g". */
export function describeCalories({ nutrients, per, unit }: Food): string {
  const amount = unit === 'serving' && per === 1 ? t('serving') : formatAmount(per, unit);
  return t('{x} per {amount}', { x: formatNutrient('calories', nutrients.calories), amount });
}
