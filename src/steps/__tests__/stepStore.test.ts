import { openNodeDb } from '@/test-support/nodeDb';
import { getSchemaVersion, migrate, MIGRATIONS } from '@/storage/migrations';
import { getSetting, setSettings } from '@/storage/settings';

import { loadSteps, saveSteps } from '../stepStore';

const isString = (value: unknown): value is string => typeof value === 'string';

test('updating storage keeps the profile and diary', async () => {
  const db = openNodeDb();
  await migrate(db, MIGRATIONS.slice(0, 2));
  await setSettings(db, { units: 'metric' });
  await db.runAsync(
    "INSERT INTO diary_entries (date, meal, food, amount, created_at) VALUES ('2026-12-26', 'lunch', '{}', 1, '')",
  );
  await migrate(db);
  expect(await getSchemaVersion(db)).toBe(MIGRATIONS.length);
  expect(await getSetting(db, 'units', isString, '')).toBe('metric');
  expect(await db.getAllAsync('SELECT * FROM diary_entries')).toHaveLength(1);
});

test('the newest total of a day is kept, and only the asked days come back', async () => {
  const db = openNodeDb();
  await migrate(db);
  await saveSteps(db, []);
  await saveSteps(db, [
    { date: '2026-12-23', steps: 1 },
    { date: '2026-12-24', steps: 100 },
    { date: '2026-12-25', steps: 0 },
  ]);
  await saveSteps(db, [{ date: '2026-12-24', steps: 250 }]);
  expect(await loadSteps(db, '2026-12-24', '2026-12-26')).toEqual(
    new Map([
      ['2026-12-24', 250],
      ['2026-12-25', 0],
    ]),
  );
});

test('damaged rows are ignored', async () => {
  const db = openNodeDb();
  await migrate(db);
  await db.runAsync("INSERT INTO step_days VALUES ('2026-12-24', 'many', 0, 1), ('2026-12-25', -5, 0, 1)");
  expect(await loadSteps(db, '2026-12-20', '2026-12-26')).toEqual(new Map());
});
