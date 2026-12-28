import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  addEntries,
  changeEntry,
  getDay,
  getDays,
  listLoggedDates,
  mealFor,
  removeEntry,
} from '@/diary/diaryStore';
import { migrate } from '@/storage/migrations';
import { milk, rice } from '@/test-support/foods';
import { openNodeDb, type NodeDb } from '@/test-support/nodeDb';

const lunch = { date: '2026-12-26', meal: 'lunch', food: rice, amount: 150 } as const;

async function open(path?: string): Promise<NodeDb> {
  const db = openNodeDb(path);
  await migrate(db);
  return db;
}

test('entries survive a restart', async () => {
  const path = join(tmpdir(), `diary-${process.pid}-${Date.now()}.db`);
  const first = await open(path);
  await addEntries(first, [lunch]);
  first.close();
  const second = await open(path);
  expect(await getDay(second, lunch.date)).toEqual({
    entries: [{ ...lunch, id: 1 }],
    unreadable: 0,
  });
  second.close();
});

test('days are separate', async () => {
  const db = await open();
  await addEntries(db, [lunch, { ...lunch, date: '2026-12-25', food: milk }]);
  const day = await getDay(db, '2026-12-25');
  expect(day.entries.map((e) => e.food.name)).toEqual(['Milk']);
});

test('adding several entries is all or nothing', async () => {
  const db = await open();
  const broken = { ...lunch, meal: null as never };
  await expect(addEntries(db, [lunch, broken])).rejects.toThrow();
  expect((await getDay(db, lunch.date)).entries).toEqual([]);
});

test('adding nothing is fine', async () => {
  await expect(addEntries(await open(), [])).resolves.toBeUndefined();
});

test('change and remove touch only their entry', async () => {
  const db = await open();
  await addEntries(db, [lunch, lunch, lunch]);
  await changeEntry(db, 2, { amount: 80, meal: 'dinner' });
  await removeEntry(db, 3);
  expect((await getDay(db, lunch.date)).entries).toEqual([
    { ...lunch, id: 1 },
    { ...lunch, id: 2, amount: 80, meal: 'dinner' },
  ]);
});

test.each([
  ['broken text', '{broken', 'lunch', 100],
  ['a food that is not valid', '{"name":"x"}', 'lunch', 100],
  ['an unknown meal', JSON.stringify(rice), 'brunch', 100],
  ['an impossible amount', JSON.stringify(rice), 'lunch', -5],
])('a damaged entry is counted, not hidden: %s', async (_, food, meal, amount) => {
  const db = await open();
  await addEntries(db, [lunch]);
  await db.runAsync(
    'INSERT INTO diary_entries (date, meal, food, amount, created_at) VALUES (?, ?, ?, ?, ?)',
    lunch.date, meal, food, amount, '',
  );
  const day = await getDay(db, lunch.date);
  expect(day.entries).toHaveLength(1);
  expect(day.unreadable).toBe(1);
});

test.each([
  [7, 0, 'breakfast'],
  [10, 59, 'breakfast'],
  [11, 0, 'lunch'],
  [12, 30, 'lunch'],
  [17, 0, 'snacks'],
  [18, 0, 'dinner'],
  [20, 0, 'dinner'],
  [23, 30, 'snacks'],
])('the meal at %i:%i is %s', (hour, minute, meal) => {
  expect(mealFor(new Date(2026, 11, 26, hour, minute))).toBe(meal);
});

test('several days are read at once', async () => {
  const several = openNodeDb();
  await migrate(several);
  const eat = (date: string) =>
    addEntries(several, [{ date, meal: 'lunch', food: rice, amount: 100 }]);
  for (const date of ['2026-12-19', '2026-12-20', '2026-12-22', '2026-12-22', '2026-12-27']) await eat(date);
  await several.runAsync(
    "INSERT INTO diary_entries (date, meal, food, amount, created_at) VALUES ('2026-12-22', 'lunch', '{broken', 1, '')",
  );
  const days = await getDays(several, '2026-12-20', '2026-12-26');
  expect([...days.keys()]).toEqual(['2026-12-20', '2026-12-22']);
  expect(days.get('2026-12-22')).toMatchObject({ entries: [{}, {}], unreadable: 1 });
  expect(await listLoggedDates(several)).toEqual(
    new Set(['2026-12-19', '2026-12-20', '2026-12-22', '2026-12-27']),
  );
});
