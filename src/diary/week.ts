import {
  addUp,
  NUTRIENTS,
  nutrientsFor,
  type Nutrient,
  type Total,
} from '@/foods/food';

import { addDays, readDate } from './dates';
import type { Day } from './diaryStore';

/** How far from the calorie target still counts as close. */
const CLOSE = 0.1;

export type DayState = 'empty' | 'logged' | 'close';

export const addUpDay = ({ entries }: Pick<Day, 'entries'>) =>
  addUp(entries.map(({ food, amount }) => nutrientsFor(food, amount)));

/** Like `addUpDay`, but says "at least" when some food of the day could not be read. */
export function addUpKnown(day: Day): Record<Nutrient, Total> {
  const totals = addUpDay(day);
  if (day.unreadable === 0) return totals;
  return Object.fromEntries(
    NUTRIENTS.map((key) => [key, { ...totals[key], atLeast: true }]),
  ) as Record<Nutrient, Total>;
}

/** The seven days of the week this day is in, from Monday. */
export function weekOf(date: string): string[] {
  const sinceMonday = (readDate(date).getDay() + 6) % 7;
  return [0, 1, 2, 3, 4, 5, 6].map((day) => addDays(date, day - sinceMonday));
}

/** Days in a row with food, up to today. An empty today does not end it, since it is not over. */
export function countStreak(logged: ReadonlySet<string>, today: string): number {
  let date = logged.has(today) ? today : addDays(today, -1);
  let streak = 0;
  while (logged.has(date)) {
    streak++;
    date = addDays(date, -1);
  }
  return streak;
}

/** `calories` is null for a day without food. */
export function dayState(calories: number | null, target: number | null): DayState {
  if (calories === null) return 'empty';
  if (target === null) return 'logged';
  return Math.abs(Math.round(calories) - target) <= target * CLOSE ? 'close' : 'logged';
}

export type Average = { days: number; totals: Record<Nutrient, Total> };

/** Leaves out today, which is not over yet, and days without food. Null when nothing is left. */
export function averageDay(days: ReadonlyMap<string, Day>, today: string): Average | null {
  const finished = [...days]
    .filter(([date, { entries }]) => date !== today && entries.length > 0)
    .map(([, day]) => addUpDay(day));
  if (finished.length === 0) return null;
  const average = (key: Nutrient): Total => ({
    value: finished.reduce((sum, totals) => sum + totals[key].value, 0) / finished.length,
    atLeast: finished.some((totals) => totals[key].atLeast),
  });
  return {
    days: finished.length,
    totals: Object.fromEntries(NUTRIENTS.map((key) => [key, average(key)])) as Average['totals'],
  };
}
