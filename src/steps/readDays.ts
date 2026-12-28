import type { Db } from '@/storage/db';

import { readDay } from './healthConnect';
import { loadRanges, saveSteps } from './stepStore';

/**
 * Reads and saves several days. Days without data are left out of `read`.
 * One day that cannot be read does not stop the others.
 */
export async function readDays(
  db: Db,
  dates: readonly string[],
  today: string,
  now: Date,
): Promise<{ read: Map<string, number>; failed: boolean }> {
  if (dates.length === 0) return { read: new Map(), failed: false };
  // After travelling, a finished day keeps the hours it had where it was walked.
  const ranges = await loadRanges(db, dates).catch(() => new Map());
  ranges.delete(today);
  const results = await Promise.allSettled(
    dates.map((date) => readDay(date, now, ranges.get(date))),
  );
  const days = results.flatMap((result, i) =>
    result.status === 'fulfilled'
      ? [{ date: dates[i], steps: result.value, range: ranges.get(dates[i]) }]
      : [],
  );
  // Days without data are saved for their hours. Today may still get steps.
  const finished = days.filter(({ date, steps }) => steps !== null || date !== today);
  await saveSteps(db, finished).catch(() => {});
  return {
    read: new Map(days.flatMap(({ date, steps }) => (steps === null ? [] : [[date, steps]]))),
    failed: results.some(({ status }) => status === 'rejected'),
  };
}
