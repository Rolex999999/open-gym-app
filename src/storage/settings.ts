import type { Db } from './db';

/** The answers of a new person who has not finished the questions yet. */
export const START_ANSWERS = 'startAnswers';

/** Reads a setting. Missing or damaged values give the fallback. */
export async function getSetting<T>(
  db: Db,
  key: string,
  isValid: (value: unknown) => value is T,
  fallback: T,
): Promise<T> {
  const row = await db.getFirstAsync<{ value: string }>(
    'SELECT value FROM settings WHERE key = ?',
    key,
  );
  if (!row) return fallback;
  try {
    const value: unknown = JSON.parse(row.value);
    return isValid(value) ? value : fallback;
  } catch {
    return fallback;
  }
}

/** Saves JSON-friendly values together: all of them or none. Never use this for API keys. */
export async function setSettings(db: Db, values: Record<string, unknown>): Promise<void> {
  const rows = Object.entries(values);
  await db.runAsync(
    `INSERT INTO settings (key, value) VALUES ${rows.map(() => '(?, ?)').join(', ')}
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    ...rows.flatMap(([key, value]) => [key, JSON.stringify(value)]),
  );
}

export const setSetting = (db: Db, key: string, value: unknown) => setSettings(db, { [key]: value });
