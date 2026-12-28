import { addDays, readDate } from '@/diary/dates';

/** `steps` is null when there is no data, which is not the same as 0. */
export type StepDay = { date: string; steps: number | null };

export type DayRange = { from: Date; to: Date };

/** From midnight to midnight where the phone is now. */
export const rangeOf = (date: string): DayRange => ({
  from: readDate(date),
  to: readDate(addDays(date, 1)),
});

/** The seven days up to and including this one, oldest first. */
export const weekEnding = (date: string): string[] =>
  [6, 5, 4, 3, 2, 1, 0].map((back) => addDays(date, -back));

/** Leaves out today, which is not over yet, and days without data. */
export function averageSteps(days: readonly StepDay[], today: string): number | null {
  const counted = days.flatMap(({ date, steps }) =>
    steps === null || date === today ? [] : [steps],
  );
  if (counted.length === 0) return null;
  return Math.round(counted.reduce((sum, steps) => sum + steps, 0) / counted.length);
}

export const chartSteps = (days: readonly StepDay[], target: number | null) =>
  days.map(({ date, steps }) => ({
    date,
    value: steps,
    ticked: target !== null && steps !== null && steps >= target,
  }));
