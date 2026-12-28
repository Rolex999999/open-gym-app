import { clearChat, loadChat, saveExchange } from '@/chat/chatStore';
import { addEntries, getDay } from '@/diary/diaryStore';
import { getSchemaVersion, migrate, MIGRATIONS } from '@/storage/migrations';
import { getSetting, setSetting } from '@/storage/settings';
import { rice } from '@/test-support/foods';
import { isNumber } from '@/test-support/isNumber';
import { openNodeDb, type NodeDb } from '@/test-support/nodeDb';
import { listWeights, saveWeight } from '@/weight/weightStore';

let db: NodeDb;
beforeEach(async () => {
  db = openNodeDb();
  await migrate(db);
});
const texts = async () => (await loadChat(db)).map(({ from, text }) => `${from}: ${text}`);

test('a question and its answer are kept in order', async () => {
  await saveExchange(db, 'Hi', 'Hello', true);
  await saveExchange(db, 'More?', 'Yes', false);
  expect(await loadChat(db)).toMatchObject([
    { from: 'person', text: 'Hi', usedDetails: true },
    { from: 'ai', text: 'Hello', usedDetails: true },
    { from: 'person', text: 'More?', usedDetails: false },
    { from: 'ai', text: 'Yes', usedDetails: false },
  ]);
});

test('a failed save keeps neither', async () => {
  await db.execAsync(
    "CREATE TRIGGER full BEFORE INSERT ON chat_messages WHEN NEW.sender = 'ai' BEGIN SELECT RAISE(ABORT, 'full'); END",
  );
  await expect(saveExchange(db, 'Hi', 'Hello', true)).rejects.toThrow();
  expect(await loadChat(db)).toEqual([]);
});

test('only the newest 200 are loaded, and odd rows are skipped', async () => {
  for (let i = 0; i < 101; i++) await saveExchange(db, `q${i}`, `a${i}`, false);
  const all = await texts();
  expect(all).toHaveLength(200);
  expect(all[0]).toBe('person: q1');
  expect(all.at(-1)).toBe('ai: a100');
  await db.runAsync(
    "INSERT INTO chat_messages (sender, text, used_details, sent_at) VALUES ('robot', 'x', 0, '')",
  );
  expect((await texts()).at(-1)).toBe('ai: a100');
});

test('clearing leaves everything else alone', async () => {
  await saveWeight(db, '2026-12-26', 80);
  await saveExchange(db, 'Hi', 'Hello', true);
  await clearChat(db);
  expect(await loadChat(db)).toEqual([]);
  expect(await listWeights(db)).toHaveLength(1);
});

test('updating keeps what was there', async () => {
  const old = openNodeDb();
  await migrate(old, MIGRATIONS.slice(0, 4));
  await setSetting(old, 'number', 42);
  await saveWeight(old, '2026-12-26', 80);
  await addEntries(old, [{ date: '2026-12-26', meal: 'lunch', food: rice, amount: 100 }]);
  await migrate(old);
  expect(await getSchemaVersion(old)).toBe(MIGRATIONS.length);
  expect(await getSetting(old, 'number', isNumber, 0)).toBe(42);
  expect(await listWeights(old)).toHaveLength(1);
  expect((await getDay(old, '2026-12-26')).entries).toHaveLength(1);
});
