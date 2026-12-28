import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { migrate } from '@/storage/migrations';
import { getSetting, setSetting } from '@/storage/settings';
import { isNumber } from '@/test-support/isNumber';
import { openNodeDb } from '@/test-support/nodeDb';

let db: ReturnType<typeof openNodeDb>;

beforeEach(async () => {
  db = openNodeDb();
  await migrate(db);
});

afterEach(() => db.close());

test('returns the fallback when nothing is saved', async () => {
  expect(await getSetting(db, 'goal', isNumber, 8000)).toBe(8000);
});

test('saving twice keeps the latest value', async () => {
  await setSetting(db, 'goal', 5000);
  await setSetting(db, 'goal', 9000);
  expect(await getSetting(db, 'goal', isNumber, 8000)).toBe(9000);
});

test.each(['{broken', '"text"'])('uses the fallback for damaged value %s', async (raw) => {
  await db.runAsync('INSERT INTO settings (key, value) VALUES (?, ?)', 'goal', raw);
  expect(await getSetting(db, 'goal', isNumber, 8000)).toBe(8000);
});

test('values survive closing and reopening the file', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'gymapp-'));
  const file = join(folder, 'test.db');
  try {
    const first = openNodeDb(file);
    await migrate(first);
    await setSetting(first, 'goal', 7000);
    first.close();
    const second = openNodeDb(file);
    await migrate(second);
    expect(await getSetting(second, 'goal', isNumber, 8000)).toBe(7000);
    second.close();
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});
