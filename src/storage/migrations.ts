import type { Db } from './db';

/**
 * Database upgrades, in order. Index 0 takes an empty database to version 1.
 * Never edit or remove a released entry; add a new one at the end.
 */
export const MIGRATIONS: readonly string[] = [
  'CREATE TABLE settings (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);',
  `CREATE TABLE diary_entries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    date TEXT NOT NULL,
    meal TEXT NOT NULL,
    food TEXT NOT NULL,
    amount REAL NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE INDEX diary_entries_date ON diary_entries (date);
  CREATE TABLE foods (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    source TEXT NOT NULL,
    barcode TEXT,
    food TEXT NOT NULL,
    saved_at TEXT NOT NULL
  );
  CREATE UNIQUE INDEX foods_barcode ON foods (source, barcode) WHERE barcode IS NOT NULL;`,
  `CREATE TABLE step_days (
    date TEXT PRIMARY KEY NOT NULL,
    steps INTEGER,
    starts_at INTEGER NOT NULL,
    ends_at INTEGER NOT NULL
  );`,
  // Starts with the weight already in the profile. A damaged profile gives no weight.
  `CREATE TABLE weights (date TEXT PRIMARY KEY NOT NULL, kg REAL NOT NULL);
  INSERT INTO weights (date, kg)
  SELECT json_extract(profile, '$.ageRecordedOn'), json_extract(profile, '$.weightKg')
  FROM (
    SELECT CASE WHEN json_valid(value) THEN value ELSE '{}' END AS profile
    FROM settings WHERE key = 'profile'
  )
  WHERE json_extract(profile, '$.ageRecordedOn')
      GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'
    AND json_type(profile, '$.weightKg') IN ('integer', 'real');`,
  `CREATE TABLE chat_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sender TEXT NOT NULL,
    text TEXT NOT NULL,
    used_details INTEGER NOT NULL,
    sent_at TEXT NOT NULL
  );`,
  // Times are milliseconds. `date` is the day the workout began where the phone was.
  `CREATE TABLE workouts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    date TEXT NOT NULL,
    started_at INTEGER NOT NULL,
    ended_at INTEGER NOT NULL,
    title TEXT NOT NULL,
    exercises TEXT NOT NULL
  );
  CREATE INDEX workouts_date ON workouts (date);
  CREATE TABLE routines (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    exercises TEXT NOT NULL
  );
  CREATE TABLE own_exercises (id TEXT PRIMARY KEY NOT NULL, exercise TEXT NOT NULL);`,
];

export class NewerDatabaseError extends Error {
  constructor() {
    super('The database was made by a newer version of the app.');
    this.name = 'NewerDatabaseError';
  }
}

export async function getSchemaVersion(db: Db): Promise<number> {
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  return row?.user_version ?? 0;
}

export async function migrate(db: Db, migrations = MIGRATIONS): Promise<void> {
  const current = await getSchemaVersion(db);
  if (current > migrations.length) {
    throw new NewerDatabaseError();
  }

  await db.execAsync('PRAGMA journal_mode = WAL');

  for (let version = current; version < migrations.length; version++) {
    await db.execAsync('BEGIN IMMEDIATE');
    try {
      await db.execAsync(migrations[version]);
      await db.execAsync(`PRAGMA user_version = ${version + 1}`);
      await db.execAsync('COMMIT');
    } catch (error) {
      // SQLite may already have rolled back; the first error is the useful one.
      await db.execAsync('ROLLBACK').catch(() => {});
      throw error;
    }
  }
}
