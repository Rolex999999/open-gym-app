import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { addEntries } from '@/diary/diaryStore';
import { migrate, getSchemaVersion, MIGRATIONS } from '@/storage/migrations';
import { getSetting, setSettings } from '@/storage/settings';
import { fillWithEverything } from '@/test-support/backupData';
import { rice } from '@/test-support/foods';
import { openNodeDb } from '@/test-support/nodeDb';

import { describeContents, makeBackup, readBackup, type Backup } from '../backup';
import { deleteAllRows, restoreBackup } from '../replaceData';

const NOW = new Date('2026-12-27T09:30:00Z');
const TABLES = ['settings', 'diary_entries', 'foods', 'step_days', 'weights', 'chat_messages', 'workouts', 'routines', 'own_exercises'];

async function emptyDb() {
  const db = openNodeDb();
  await migrate(db);
  return db;
}

async function fullDb() {
  const db = await emptyDb();
  await fillWithEverything(db);
  return db;
}

/** Through text, like a real file. */
function read(text: string): Backup {
  const result = readBackup(text);
  if (!result.ok) throw new Error(result.reason);
  expect(result.leftOut).toBe(0);
  return result.backup;
}

const count = async (db: Awaited<ReturnType<typeof emptyDb>>, table: string) =>
  (await db.getFirstAsync<{ n: number }>(`SELECT count(*) AS n FROM ${table}`))?.n;

test('a backup put into an empty database gives the same data', async () => {
  const { backup, leftOut } = await makeBackup(await fullDb(), NOW);
  expect(leftOut).toBe(0);
  const next = await emptyDb();
  await restoreBackup(next, read(JSON.stringify(backup)));
  expect((await makeBackup(next, NOW)).backup).toEqual(backup);
  expect(backup.diary.map(({ amount }) => amount)).toEqual([180, 250.5]);
  expect(backup.steps.map(({ steps }) => steps)).toEqual([null, 6400]);
  expect(backup.settings.targetEdits).toEqual({ calories: 2222 });
});

test('says what is in a backup', async () => {
  const { backup } = await makeBackup(await fullDb(), NOW);
  expect(describeContents(backup)).toEqual({
    madeAt: NOW.toISOString(),
    hasProfile: true,
    diaryDays: 2,
    ownFoods: 1,
    stepDays: 1,
    weights: 2,
    chatMessages: 2,
    workouts: 1,
  });
});

test('restoring replaces what was there, and twice doubles nothing', async () => {
  const { backup } = await makeBackup(await fullDb(), NOW);
  const other = await emptyDb();
  await addEntries(other, [{ date: '2025-01-01', meal: 'lunch', food: rice, amount: 1 }]);
  await setSettings(other, { goalWeight: { kg: 60, startKg: 61 }, setupSkipped: true });
  await restoreBackup(other, backup);
  await restoreBackup(other, backup);
  expect((await makeBackup(other, NOW)).backup).toEqual(backup);
});

test('leaves out keys, consent and temporary settings', async () => {
  const { backup } = await makeBackup(await fullDb(), NOW);
  const text = JSON.stringify(backup);
  for (const secret of ['aiKey', 'aiAgreed', 'aiChat', 'scanDraft', 'secret note', 'stepsBlocked', 'stepAccessSince']) {
    expect(text).not.toContain(secret);
  }
});

test('consent on this phone stays as it is, also when the file has some', async () => {
  const { backup } = await makeBackup(await fullDb(), NOW);
  const db = await emptyDb();
  await setSettings(db, { aiAgreed: ['openai'] });
  const edited = JSON.stringify({
    ...backup,
    settings: { ...backup.settings, aiAgreed: ['gemini'], aiChatDetails: ['gemini'] },
  });
  await restoreBackup(db, read(edited));
  const isAny = (value: unknown): value is unknown => true;
  expect(await getSetting(db, 'aiAgreed', isAny, null)).toEqual(['openai']);
  expect(await getSetting(db, 'aiChatDetails', isAny, null)).toBeNull();
});

test('refuses what is not a backup', async () => {
  const text = JSON.stringify((await makeBackup(await fullDb(), NOW)).backup);
  const wrong = [
    '',
    '{',
    '[]',
    'null',
    '5',
    '{"app":"other"}',
    '{"app":"gymapp","format":1}',
    '{"app":"gymapp","format":0}',
    text.slice(0, text.length / 2),
    '\uFFFD\uFFFD\u0000PNG',
  ];
  for (const one of wrong) expect(readBackup(one)).toEqual({ ok: false, reason: 'notABackup' });
});

test('reads a backup from before there were workouts', async () => {
  const { backup } = await makeBackup(await fullDb(), NOW);
  const { workouts, routines, ownExercises, ...old } = backup;
  expect([workouts, routines, ownExercises].map(({ length }) => length)).toEqual([1, 1, 1]);
  expect(read(JSON.stringify(old))).toEqual({ ...old, workouts: [], routines: [], ownExercises: [] });
});

test('leaves out damaged workouts', async () => {
  const { backup } = await makeBackup(await fullDb(), NOW);
  const [good] = backup.workouts;
  const result = readBackup(
    JSON.stringify({ ...backup, workouts: [good, { ...good, endedAt: null }, { ...good, exercises: 'x' }] }),
  );
  expect(result).toMatchObject({ ok: true, leftOut: 2, backup: { workouts: [good] } });
});

test('refuses a backup from a newer app', () => {
  expect(readBackup('{"app":"gymapp","format":2}')).toEqual({ ok: false, reason: 'newer' });
});

test('leaves out damaged rows and counts them', async () => {
  const { backup } = await makeBackup(await fullDb(), NOW);
  const good = backup.diary[0];
  const result = readBackup(
    JSON.stringify({
      ...backup,
      settings: { ...backup.settings, profile: { age: 'old' } },
      diary: [
        ...backup.diary,
        { ...good, food: { ...rice, name: undefined } },
        { ...good, amount: -1 },
        { ...good, date: '2026-13-40' },
        null,
      ],
      weights: [...backup.weights, { date: '2026-12-02', kg: 900 }],
      chat: [...backup.chat, { ...backup.chat[0], from: 'system' }],
    }),
  );
  if (!result.ok) throw new Error(result.reason);
  const { profile, ...settings } = backup.settings;
  expect(profile).toBeDefined();
  expect(result.leftOut).toBe(7);
  expect(result.backup).toEqual({ ...backup, settings });
});

test('damaged rows on this phone are counted too', async () => {
  const db = await fullDb();
  await db.runAsync("UPDATE diary_entries SET food = 'broken' WHERE id = 1");
  const { backup, leftOut } = await makeBackup(db, NOW);
  expect(leftOut).toBe(1);
  expect(backup.diary).toHaveLength(1);
});

test('a file with the same day twice keeps one', async () => {
  const { backup } = await makeBackup(await fullDb(), NOW);
  const db = await emptyDb();
  await restoreBackup(db, { ...backup, weights: [...backup.weights, { date: '2026-12-26', kg: 79 }] });
  expect(await count(db, 'weights')).toBe(2);
});

test('a restore that fails changes nothing', async () => {
  const { backup } = await makeBackup(await fullDb(), NOW);
  const db = await emptyDb();
  await addEntries(db, [{ date: '2025-01-01', meal: 'lunch', food: rice, amount: 1 }]);
  await setSettings(db, { units: 'metric' });
  const before = (await makeBackup(db, NOW)).backup;
  await db.execAsync(
    "CREATE TRIGGER full BEFORE INSERT ON weights BEGIN SELECT RAISE(ABORT, 'full'); END",
  );
  await expect(restoreBackup(db, backup)).rejects.toThrow('full');
  expect((await makeBackup(db, NOW)).backup).toEqual(before);
});

test('handles years of food', async () => {
  const { backup } = await makeBackup(await fullDb(), NOW);
  const diary = Array.from({ length: 12_000 }, (_, i) => ({ ...backup.diary[0], amount: (i % 9000) + 1 }));
  const db = await emptyDb();
  await restoreBackup(db, read(JSON.stringify({ ...backup, diary })));
  const again = await makeBackup(db, NOW);
  expect(again.backup.diary).toHaveLength(12_000);
  expect(again.backup.diary[11_999].amount).toBe(3000);
});

test('deleting leaves only what it was told to keep', async () => {
  const db = await fullDb();
  await deleteAllRows(db, { stepsOff: true });
  for (const table of TABLES) expect([table, await count(db, table)]).toEqual([table, table === 'settings' ? 1 : 0]);
  expect(await db.getFirstAsync('SELECT key, value FROM settings')).toEqual({
    key: 'stepsOff',
    value: 'true',
  });
  expect(await getSchemaVersion(db)).toBe(MIGRATIONS.length);
});

test('impossible numbers in an edited file are left out', async () => {
  const { backup } = await makeBackup(await fullDb(), NOW);
  const [entry] = backup.diary;
  const [own] = backup.foods;
  const result = readBackup(
    JSON.stringify({
      ...backup,
      diary: [
        ...backup.diary,
        { ...entry, amount: 1e308 },
        { ...entry, food: { ...rice, nutrients: { ...rice.nutrients, calories: 1e300 } } },
        { ...entry, food: { ...rice, per: 1e-300 } },
      ],
      foods: [...backup.foods, { ...own, food: { ...own.food, per: 1e300 } }],
      steps: [...backup.steps, { ...backup.steps[1], date: '2026-12-23', steps: 1e12 }],
    }),
  );
  expect(result).toEqual({ ok: true, backup, leftOut: 5 });
});

test('deleted text does not stay behind in the files', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'gymapp-'));
  const path = join(folder, 'test.db');
  const db = openNodeDb(path);
  await migrate(db);
  await addEntries(
    db,
    Array.from({ length: 500 }, () => ({
      date: '2026-12-25',
      meal: 'lunch' as const,
      food: { ...rice, name: 'Private food' },
      amount: 1,
    })),
  );
  await deleteAllRows(db, { stepsOff: true });
  for (const file of [path, `${path}-wal`]) {
    if (existsSync(file)) expect(readFileSync(file).includes('Private food')).toBe(false);
  }
  db.close();
  rmSync(folder, { recursive: true });
});

test('a backup without a language keeps the one just chosen, and the start answers go', async () => {
  const { backup } = await makeBackup(await fullDb(), NOW);
  const db = await emptyDb();
  await setSettings(db, { language: 'hi', startAnswers: { step: 'goal' } });
  await restoreBackup(db, backup);
  const isAny = (value: unknown): value is unknown => true;
  expect(await getSetting(db, 'language', isAny, null)).toBe('hi');
  expect(await getSetting(db, 'startAnswers', isAny, null)).toBeNull();
  await restoreBackup(db, { ...backup, settings: { ...backup.settings, language: 'ta' } });
  expect(await getSetting(db, 'language', isAny, null)).toBe('ta');
});
