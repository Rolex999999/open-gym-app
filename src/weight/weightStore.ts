import type { Db } from '@/storage/db';

import type { Weight } from './weight';

/** Oldest first. */
export const listWeights = (db: Db): Promise<Weight[]> =>
  db.getAllAsync<Weight>('SELECT date, kg FROM weights ORDER BY date');

/** Replaces an earlier weight of the same day. */
export async function saveWeight(db: Db, date: string, kg: number): Promise<void> {
  await db.runAsync(
    'INSERT INTO weights (date, kg) VALUES (?, ?) ON CONFLICT(date) DO UPDATE SET kg = excluded.kg',
    date,
    kg,
  );
}

export async function removeWeight(db: Db, date: string): Promise<void> {
  await db.runAsync('DELETE FROM weights WHERE date = ?', date);
}
