import { getSchemaVersion, migrate, MIGRATIONS, NewerDatabaseError } from '@/storage/migrations';
import { getSetting, setSetting } from '@/storage/settings';
import { isNumber } from '@/test-support/isNumber';
import { openNodeDb } from '@/test-support/nodeDb';

test('creates the settings table on first start', async () => {
  const db = openNodeDb();
  await migrate(db);
  expect(await getSchemaVersion(db)).toBe(MIGRATIONS.length);
  await db.runAsync('INSERT INTO settings (key, value) VALUES (?, ?)', 'a', '1');
});

test('running twice keeps existing data', async () => {
  const db = openNodeDb();
  await migrate(db);
  await setSetting(db, 'a', 1);
  await migrate(db);
  expect(await getSetting(db, 'a', isNumber, 0)).toBe(1);
});

test('a failed upgrade leaves nothing behind and can be retried', async () => {
  const db = openNodeDb();
  const good = 'CREATE TABLE one (id INTEGER);';
  await expect(migrate(db, [good, 'CREATE TABLE two (id INTEGER); BROKEN;'])).rejects.toThrow();
  expect(await getSchemaVersion(db)).toBe(1);
  await migrate(db, [good, 'CREATE TABLE two (id INTEGER);']);
  expect(await getSchemaVersion(db)).toBe(2);
});

test('refuses a database made by a newer app and leaves it alone', async () => {
  const db = openNodeDb();
  await db.execAsync('PRAGMA user_version = 99');
  await expect(migrate(db)).rejects.toBeInstanceOf(NewerDatabaseError);
  expect(await getSchemaVersion(db)).toBe(99);
});

test('updating from stage 2 keeps the profile', async () => {
  const db = openNodeDb();
  await migrate(db, MIGRATIONS.slice(0, 1));
  await setSetting(db, 'profile', 42);
  await migrate(db);
  expect(await getSchemaVersion(db)).toBe(MIGRATIONS.length);
  expect(await getSetting(db, 'profile', isNumber, 0)).toBe(42);
});
