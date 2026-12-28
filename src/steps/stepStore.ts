import type { Db } from '@/storage/db';
import { getSetting } from '@/storage/settings';

import { rangeOf, type DayRange } from './days';

type NewDay = {
  date: string;
  /** Null for a finished day without data. */
  steps: number | null;
  /** Left out when the day has its usual hours in the phone's time zone. */
  range?: DayRange;
};

/** Set when the person deleted everything, until they tap Count my steps again. */
export const STEPS_OFF = 'stepsOff';
export const areStepsOff = (db: Db): Promise<boolean> =>
  getSetting(db, STEPS_OFF, (value): value is boolean => typeof value === 'boolean', false);

/** Saves daily totals together. A newer total replaces the old one, but no data does not. */
export async function saveSteps(db: Db, days: readonly NewDay[]): Promise<void> {
  if (days.length === 0) return;
  // Reading may have begun before everything was deleted.
  if (await areStepsOff(db)) return;
  await db.runAsync(
    `INSERT INTO step_days (date, steps, starts_at, ends_at)
     VALUES ${days.map(() => '(?, ?, ?, ?)').join(', ')}
     ON CONFLICT(date) DO UPDATE SET
       steps = COALESCE(excluded.steps, steps), starts_at = excluded.starts_at, ends_at = excluded.ends_at`,
    ...days.flatMap(({ date, steps, range = rangeOf(date) }) => [
      date,
      steps === null ? null : Math.round(steps),
      range.from.getTime(),
      range.to.getTime(),
    ]),
  );
}

/** Saved totals by date, from the first to the last day. */
export async function loadSteps(db: Db, from: string, to: string): Promise<Map<string, number>> {
  const rows = await db.getAllAsync<{ date: string; steps: unknown }>(
    'SELECT date, steps FROM step_days WHERE date BETWEEN ? AND ? ORDER BY date',
    from,
    to,
  );
  return new Map(
    rows.flatMap(({ date, steps }) =>
      typeof steps === 'number' && steps >= 0 ? [[date, steps] as const] : [],
    ),
  );
}

/** When the saved days began and ended. */
export async function loadRanges(
  db: Db,
  dates: readonly string[],
): Promise<Map<string, DayRange>> {
  const rows = await db.getAllAsync<{ date: string; starts_at: unknown; ends_at: unknown }>(
    `SELECT date, starts_at, ends_at FROM step_days WHERE date IN (${dates.map(() => '?').join(', ')})`,
    ...dates,
  );
  return new Map(
    rows.flatMap(({ date, starts_at: from, ends_at: to }) =>
      typeof from === 'number' && typeof to === 'number' && from < to
        ? [[date, { from: new Date(from), to: new Date(to) }] as const]
        : [],
    ),
  );
}
