/**
 * Estimates of the calories used above rest.
 * Weight training: 3.5 MET (2024 Adult Compendium of Physical Activities, code 02054), minus 1 for rest.
 */
const WORKOUT_MET_ABOVE_REST = 2.5;
const HOUR_MS = 3_600_000;
/** A forgotten workout must not count the whole night. */
const LONGEST_WORKOUT_MS = 4 * HOUR_MS;

const STEP_LENGTH = 0.415; // As a share of the height.
const WALKING_KCAL_PER_KG_KM = 0.5;

export const workoutCalories = (kg: number, ms: number): number =>
  (WORKOUT_MET_ABOVE_REST * kg * Math.min(LONGEST_WORKOUT_MS, Math.max(0, ms))) / HOUR_MS;

/** The part of a workout between two times. It counts for 4 hours at most, from its start. */
export const msBetween = (from: number, to: number, startedAt: number, endedAt: number): number =>
  Math.max(0, Math.min(endedAt, to, startedAt + LONGEST_WORKOUT_MS) - Math.max(startedAt, from));

export const stepCalories = (steps: number, kg: number, heightCm: number): number =>
  steps * STEP_LENGTH * (heightCm / 100_000) * WALKING_KCAL_PER_KG_KM * kg;

export type Burned = {
  rest: number;
  /** Null without step data. */
  steps: number | null;
  workouts: number;
  total: number;
};

/** Whole numbers that add up to the total. */
export function burnedOn(day: {
  restingPerDay: number;
  /** From 0 at midnight to 1 for a day that is over. */
  shareOfDay: number;
  kg: number;
  heightCm: number;
  steps: number | null;
  workoutMs: readonly number[];
}): Burned {
  const rest = Math.round(day.restingPerDay * day.shareOfDay);
  const steps = day.steps === null ? null : Math.round(stepCalories(day.steps, day.kg, day.heightCm));
  const workouts = Math.round(day.workoutMs.reduce((sum, ms) => sum + workoutCalories(day.kg, ms), 0));
  return { rest, steps, workouts, total: rest + (steps ?? 0) + workouts };
}
