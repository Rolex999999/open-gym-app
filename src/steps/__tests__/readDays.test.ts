import { migrate } from '@/storage/migrations';
import { testHealth } from '@/test-support/healthConnectMock';
import { openNodeDb, type NodeDb } from '@/test-support/nodeDb';

import { readDays } from '../readDays';
import { loadSteps, saveSteps } from '../stepStore';

const NOON = new Date(2026, 11, 26, 12);
const TODAY = '2026-12-26';
let db: NodeDb;
beforeEach(async () => {
  db = openNodeDb();
  await migrate(db);
  testHealth.granted = true;
});

test('a day saved in another time zone keeps its own hours', async () => {
  // Monday in India, read again from Berlin.
  const india = {
    from: new Date('2026-12-20T18:30:00Z'),
    to: new Date('2026-12-21T18:30:00Z'),
  };
  await saveSteps(db, [{ date: '2026-12-21', steps: 500, range: india }]);
  // Reads are named after their start here, so the late total sits under the 20th.
  testHealth.steps = { '2026-12-20': 9000 };
  await readDays(db, ['2026-12-21'], TODAY, NOON);
  expect(testHealth.reads).toEqual([
    { operator: 'between', startTime: india.from.toISOString(), endTime: india.to.toISOString() },
  ]);
  expect(await loadSteps(db, '2026-12-21', '2026-12-21')).toEqual(new Map([['2026-12-21', 9000]]));
  await readDays(db, ['2026-12-21'], TODAY, NOON);
  expect(testHealth.reads[1]).toEqual(testHealth.reads[0]);
});

test('today follows the time zone the phone is in now', async () => {
  const india = {
    from: new Date('2026-12-25T18:30:00Z'),
    to: new Date('2026-12-26T18:30:00Z'),
  };
  await saveSteps(db, [{ date: TODAY, steps: 500, range: india }]);
  await readDays(db, [TODAY], TODAY, NOON);
  expect(testHealth.reads[0].startTime).toBe(new Date(2026, 11, 26).toISOString());
});

test('one day that cannot be read does not hide or lose the others', async () => {
  testHealth.steps = { '2026-12-23': 300, '2026-12-25': 500 };
  testHealth.hold = (date) => {
    if (date === '2026-12-24') throw new Error('busy');
  };
  const { read, failed } = await readDays(
    db,
    ['2026-12-23', '2026-12-24', '2026-12-25'],
    TODAY,
    NOON,
  );
  const good = new Map([
    ['2026-12-23', 300],
    ['2026-12-25', 500],
  ]);
  expect(failed).toBe(true);
  expect(read).toEqual(good);
  expect(await loadSteps(db, '2026-12-20', TODAY)).toEqual(good);
});

test('a day without steps keeps its hours too, so travel cannot give it other steps', async () => {
  await readDays(db, ['2026-12-21'], TODAY, NOON);
  expect(await loadSteps(db, '2026-12-21', '2026-12-21')).toEqual(new Map());
  // As if that day had been read in India.
  const india = Date.parse('2026-12-20T18:30:00Z');
  await db.runAsync('UPDATE step_days SET starts_at = ?, ends_at = ?', india, india + 86_400_000);
  await readDays(db, ['2026-12-21'], TODAY, NOON);
  expect(testHealth.reads[1].startTime).toBe('2026-12-20T18:30:00.000Z');
});

test('a saved total stays when Health Connect no longer has the day', async () => {
  await saveSteps(db, [{ date: '2026-12-21', steps: 500 }]);
  const { read } = await readDays(db, ['2026-12-21'], TODAY, NOON);
  expect(read).toEqual(new Map());
  expect(await loadSteps(db, '2026-12-21', '2026-12-21')).toEqual(new Map([['2026-12-21', 500]]));
});
