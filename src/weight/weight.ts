import { addDays } from '@/diary/dates';
import { getLanguage, isRightToLeft, t } from '@/i18n';
import { formatDecimal, measure } from '@/i18n/measure';
import { isDateString, isWithin, LIMITS } from '@/nutrition/profile';
import { KG_PER_LB, kgToLb, type Units } from '@/nutrition/units';

export type Weight = { date: string; kg: number };
/** `startKg` is the weight when the goal was set. */
export type WeightGoal = {
  kg: number;
  startKg: number;
  /** The day the person was congratulated. */
  celebratedOn?: string;
};

/** Null means no goal. */
export const isGoal = (value: unknown): value is WeightGoal | null => {
  if (typeof value !== 'object') return false;
  const goal = value as Record<keyof WeightGoal, unknown> | null;
  return (
    goal === null ||
    (isWithin(goal.kg, LIMITS.weightKg) &&
      isWithin(goal.startKg, LIMITS.weightKg) &&
      (goal.celebratedOn === undefined || isDateString(goal.celebratedOn)))
  );
};

const LOWEST_HEALTHY_BMI = 18.5;

export const bmiOf = (kg: number, heightCm: number) => kg / (heightCm / 100) ** 2;

/** Texts to translate where they are shown. */
const BMI_GROUPS = ['Underweight', 'Healthy', 'Overweight', 'Obese'] as const;

export function bmiGroup(bmi: number): (typeof BMI_GROUPS)[number] {
  if (bmi < LOWEST_HEALTHY_BMI) return BMI_GROUPS[0];
  if (bmi < 25) return BMI_GROUPS[1];
  return bmi < 30 ? BMI_GROUPS[2] : BMI_GROUPS[3];
}

/** The lowest goal weight that is not underweight, in kg with one decimal. */
export const lowestGoal = (heightCm: number) =>
  Math.ceil(LOWEST_HEALTHY_BMI * (heightCm / 100) ** 2 * 10 - 1e-6) / 10;

export const formatWeight = (kg: number, units: Units) =>
  units === 'imperial' ? measure(kgToLb(kg), 'lb') : measure(Math.round(kg * 10) / 10, 'kg');

/**
 * From the last weight on or before that day to the newest one. Null `days` means from the first.
 * Null without an older and a newer weight, since unknown is not the same as no change.
 */
export function changeOver(
  log: readonly Weight[],
  days: number | null,
  today: string,
): number | null {
  const newest = log.at(-1);
  if (!newest) return null;
  if (days === null) return log.length > 1 ? newest.kg - log[0].kg : null;
  const from = addDays(today, -days);
  const start = log.findLast(({ date }) => date <= from);
  return start && newest.date > from ? newest.kg - start.kg : null;
}

export function describeChange(kg: number | null, units: Units): string {
  if (kg === null) return t('Not enough data');
  const imperial = units === 'imperial';
  const rounded = Math.round((imperial ? kg / KG_PER_LB : kg) * 10) / 10;
  if (rounded === 0) return t('No change');
  // The invisible mark keeps the sign in front of the number in Urdu and Arabic.
  const mark = isRightToLeft(getLanguage()) ? '\u200e' : '';
  const amount = `${mark}${rounded > 0 ? '+' : '−'}${formatDecimal(Math.abs(rounded), true)}`;
  return measure(amount, imperial ? 'lb' : 'kg');
}

/** How much of the way to the goal is done, from 0 to 1. */
export function goalShare(start: number, now: number, goal: number): number {
  if (start === goal) return now === goal ? 1 : 0;
  return Math.min(1, Math.max(0, (now - start) / (goal - start)));
}

const isReached = ({ kg, startKg }: WeightGoal, now: number) =>
  startKg > kg ? now <= kg : startKg < kg && now >= kg;

/** Only once for each goal, and never below a healthy weight. */
export function shouldCelebrate(
  goal: WeightGoal,
  log: readonly Weight[],
  heightCm: number,
): boolean {
  const newest = log.at(-1);
  if (!newest || !isReached(goal, newest.kg)) return false;
  if (bmiOf(newest.kg, heightCm) < LOWEST_HEALTHY_BMI) return false;
  const { celebratedOn } = goal;
  if (celebratedOn === undefined) return true;
  // A corrected typing mistake does not count.
  const then = log.findLast(({ date }) => date <= celebratedOn);
  return !then || !isReached(goal, then.kg);
}

/** The weights of the last days. Null means all of them. */
export const since = (log: readonly Weight[], days: number | null, today: string) =>
  days === null ? [...log] : log.filter(({ date }) => date >= addDays(today, -days));

/** `day` counts from any fixed day. */
export type Point = { day: number; kg: number };

/** Averages neighbors, so a long history stays quick to draw. Keeps the first and last point. */
export function thin(points: readonly Point[], most: number): Point[] {
  if (points.length <= most) return [...points];
  const middle = points.slice(1, -1);
  const size = Math.ceil(middle.length / (most - 2));
  const averaged: Point[] = [];
  for (let i = 0; i < middle.length; i += size) {
    const group = middle.slice(i, i + size);
    const mean = (key: keyof Point) => group.reduce((sum, p) => sum + p[key], 0) / group.length;
    averaged.push({ day: mean('day'), kg: mean('kg') });
  }
  return [points[0], ...averaged, points[points.length - 1]];
}
