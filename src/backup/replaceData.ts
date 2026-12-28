import type { Db, SqlValue } from '@/storage/db';
import { setSettings, START_ANSWERS } from '@/storage/settings';

import { ACTIVE_WORKOUT } from '@/workouts/workoutStore';

import { SAVED_SETTINGS, type Backup } from './backup';

const TABLES = ['diary_entries', 'foods', 'step_days', 'weights', 'chat_messages', 'workouts', 'routines', 'own_exercises'];
/** SQLite allows only so many values in one statement. */
const ROWS_AT_ONCE = 100;

const placeholders = (count: number) => Array(count).fill('?').join(', ');

/** When an edited file has the same day or barcode twice, the last one counts. */
async function insert(
  txn: Db,
  table: string,
  columns: readonly string[],
  rows: readonly SqlValue[][],
): Promise<void> {
  const row = `(${placeholders(columns.length)})`;
  for (let from = 0; from < rows.length; from += ROWS_AT_ONCE) {
    const some = rows.slice(from, from + ROWS_AT_ONCE);
    await txn.runAsync(
      `INSERT OR REPLACE INTO ${table} (${columns.join(', ')})
       VALUES ${some.map(() => row).join(', ')}`,
      ...some.flat(),
    );
  }
}

async function empty(txn: Db): Promise<void> {
  for (const table of TABLES) await txn.runAsync(`DELETE FROM ${table}`);
}

/** Replaces everything a backup can hold. Rejects, and changes nothing, when that fails. */
export async function restoreBackup(db: Db, backup: Backup): Promise<void> {
  await db.withExclusiveTransactionAsync(async (txn) => {
    await empty(txn);
    // A backup without a language must not undo the one just chosen on a new phone.
    const replaced = SAVED_SETTINGS.filter((key) => key !== 'language' || key in backup.settings);
    const old = [...replaced, START_ANSWERS, ACTIVE_WORKOUT];
    await txn.runAsync(
      `DELETE FROM settings WHERE key IN (${placeholders(old.length)})`,
      ...old,
    );
    if (Object.keys(backup.settings).length > 0) await setSettings(txn, backup.settings);
    await insert(
      txn,
      'diary_entries',
      ['date', 'meal', 'food', 'amount', 'created_at'],
      backup.diary.map((d) => [d.date, d.meal, JSON.stringify(d.food), d.amount, d.createdAt]),
    );
    await insert(
      txn,
      'foods',
      ['source', 'barcode', 'food', 'saved_at'],
      backup.foods.map((f) => [f.source, f.barcode, JSON.stringify(f.food), f.savedAt]),
    );
    await insert(
      txn,
      'step_days',
      ['date', 'steps', 'starts_at', 'ends_at'],
      backup.steps.map((s) => [s.date, s.steps, s.startsAt, s.endsAt]),
    );
    await insert(
      txn,
      'weights',
      ['date', 'kg'],
      backup.weights.map((w) => [w.date, w.kg]),
    );
    await insert(
      txn,
      'chat_messages',
      ['sender', 'text', 'used_details', 'sent_at'],
      backup.chat.map((c) => [c.from, c.text, c.usedDetails ? 1 : 0, c.sentAt]),
    );
    await insert(
      txn,
      'workouts',
      ['date', 'started_at', 'ended_at', 'title', 'exercises'],
      backup.workouts.map((w) => [w.date, w.startedAt, w.endedAt, w.title, JSON.stringify(w.exercises)]),
    );
    await insert(
      txn,
      'routines',
      ['name', 'exercises'],
      backup.routines.map((r) => [r.name, JSON.stringify(r.exercises)]),
    );
    await insert(
      txn,
      'own_exercises',
      ['id', 'exercise'],
      backup.ownExercises.map((e) => [e.id, JSON.stringify(e)]),
    );
  });
}

/** Empties the app's storage, apart from the settings to start again with. */
export async function deleteAllRows(db: Db, keep: Record<string, unknown>): Promise<void> {
  await db.withExclusiveTransactionAsync(async (txn) => {
    await empty(txn);
    await txn.runAsync('DELETE FROM settings');
    await setSettings(txn, keep);
  });
  // The rows are gone already. This also clears what they left behind in the files.
  for (const tidy of ['VACUUM', 'PRAGMA wal_checkpoint(TRUNCATE)']) {
    await db.execAsync(tidy).catch(() => {});
  }
}
