import { migrate, MIGRATIONS } from '@/storage/migrations';
import { setSetting } from '@/storage/settings';
import { openNodeDb } from '@/test-support/nodeDb';
import { man } from '@/test-support/profiles';
import { listWeights, removeWeight, saveWeight } from '@/weight/weightStore';

test('one weight a day, oldest first', async () => {
  const db = openNodeDb();
  await migrate(db);
  await saveWeight(db, '2026-12-26', 80);
  await saveWeight(db, '2026-12-20', 81);
  await saveWeight(db, '2026-12-26', 79.5);
  expect(await listWeights(db)).toEqual([
    { date: '2026-12-20', kg: 81 },
    { date: '2026-12-26', kg: 79.5 },
  ]);
  await removeWeight(db, '2026-12-20');
  expect(await listWeights(db)).toEqual([{ date: '2026-12-26', kg: 79.5 }]);
});

test('updating from stage 5 starts the log with the weight in the profile', async () => {
  const db = openNodeDb();
  await migrate(db, MIGRATIONS.slice(0, 3));
  await setSetting(db, 'profile', man);
  await migrate(db);
  expect(await listWeights(db)).toEqual([{ date: '2026-12-26', kg: 80 }]);
});

test.each(['{broken', '42', 'null', '{"weightKg":"x","ageRecordedOn":"2026-12-26"}', '{"weightKg":80,"ageRecordedOn":"2026-1-5"}'])(
  'updating works with a damaged profile: %s',
  async (value) => {
    const db = openNodeDb();
    await migrate(db, MIGRATIONS.slice(0, 3));
    await db.runAsync('INSERT INTO settings (key, value) VALUES (?, ?)', 'profile', value);
    await migrate(db);
    expect(await listWeights(db)).toEqual([]);
  },
);
