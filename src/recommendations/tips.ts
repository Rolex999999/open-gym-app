import type { Total } from '@/foods/food';
import { t } from '@/i18n';
import type { Profile } from '@/nutrition/profile';
import type { Nutrition, Targets } from '@/nutrition/targets';

import { proteinFoods } from './proteinFoods';

export type Tip = { id: string; text: string };
export type PastDay = { date: string; calories: Total; proteinG: Total; unreadable: number };
export type TipInput = {
  date: string;
  hour: number;
  profile: Profile | null;
  targets: Targets | null;
  /** How many foods are logged today. */
  entries: number;
  calories: Total;
  proteinG: Total;
  /** Null when unknown. */
  steps: number | null;
  /** The days before today that have food. */
  week: readonly PastDay[];
};

const MOST_TIPS = 3;
const AFTERNOON = 15;
const EVENING = 21;
/** Under this share of the calorie target, the day is hardly logged. */
const LITTLE = 0.25;
const PROTEIN_LEFT = 15;
const CALORIES_LEFT = 150;
/** Up to 10% away from a target counts as fine. */
const FINE = 0.1;
const STEPS_LEFT = 500;
const STEPS_A_MINUTE = 100;
const LONGEST_WALK = 6000;
const DAYS_BEFORE = 7;
const ENOUGH_DAYS = 4;
/** A past day with less than this share of the calorie target was probably not fully logged. */
const COMPLETE = 0.5;

function listFoods(foods: readonly string[]): string {
  const [a, b, c] = foods.map((food) => t(food));
  const text = c ? t('{a}, {b} or {c}', { a, b, c }) : b ? t('{a} or {b}', { a, b }) : a;
  return text;
}

function foodTips(input: TipInput, profile: Profile, target: Nutrition): Tip[] {
  const { date, hour, entries, calories, proteinG } = input;
  if (entries === 0) return [{ id: 'log', text: t('Add what you eat to get food tips.') }];
  if (hour >= AFTERNOON && calories.value < target.calories * LITTLE) {
    return [{ id: 'little', text: t('Little food is logged today, so tips would be guesses.') }];
  }

  const tips: Tip[] = [];
  // Rounded first, so the numbers match the cards.
  const eaten = Math.round(calories.value);
  const protein = target.proteinG - Math.round(proteinG.value);
  if (protein >= PROTEIN_LEFT && target.calories - eaten >= CALORIES_LEFT) {
    const foods = proteinFoods(profile.diet, profile.allergies, date);
    const sentences = [
      proteinG.atLeast
        ? t('You have up to {x} g of protein left today.', { x: protein })
        : t('You have {x} g of protein left today.', { x: protein }),
    ];
    if (foods.length > 0) {
      const sentence = t('{foods} would help.', { foods: listFoods(foods) });
      sentences.push(sentence[0].toUpperCase() + sentence.slice(1));
      if (profile.allergies.length > 0) sentences.push(t('Check labels for allergens.'));
    }
    tips.push({ id: 'protein', text: sentences.join(' ') });
  }
  if (eaten > target.calories * (1 + FINE)) {
    tips.push({
      id: 'over',
      text: t('You are {x} kcal over today. One day makes little difference.', {
        x: eaten - target.calories,
      }),
    });
  }
  return tips;
}

function stepTips({ hour, steps }: TipInput, { steps: target, notes }: Targets): Tip[] {
  if (steps === null) return [];
  const left = target - steps;
  if (left <= 0) return [{ id: 'stepsReached', text: t('You reached your step target today.') }];
  if (left < STEPS_LEFT || hour >= EVENING || notes.includes('professionalAdvice')) return [];
  const hint =
    left > LONGEST_WALK
      ? t('{n} steps left. A few short walks count too.', { n: left })
      : t('{n} steps left, about a {minutes}-minute walk.', {
          n: left,
          minutes: Math.round(left / STEPS_A_MINUTE),
        });
  return [{ id: 'stepsLeft', text: hint }];
}

function weekTips(week: readonly PastDay[], target: Nutrition): Tip[] {
  const complete = week.filter(
    ({ calories, proteinG, unreadable }) =>
      calories.value >= target.calories * COMPLETE && !proteinG.atLeast && unreadable === 0,
  );
  const low = complete.filter(({ proteinG }) => proteinG.value < target.proteinG * (1 - FINE));
  if (low.length < ENOUGH_DAYS) return [];
  const text =
    complete.length === DAYS_BEFORE
      ? t('You were under your protein target on {low} of the last 7 days.', { low: low.length })
      : t('You were under your protein target on {low} of {n} days with enough food logged.', {
          low: low.length,
          n: complete.length,
        });
  return [{ id: 'week', text }];
}

/**
 * The most useful tips for today. Never praises eating less, and says nothing about amounts of
 * food to people without calorie targets.
 */
export function getTips(input: TipInput): Tip[] {
  const { profile, targets } = input;
  if (!profile || !targets) return [];
  const { nutrition } = targets;
  return [
    ...(nutrition ? foodTips(input, profile, nutrition) : []),
    ...stepTips(input, targets),
    ...(nutrition ? weekTips(input.week, nutrition) : []),
  ].slice(0, MOST_TIPS);
}
