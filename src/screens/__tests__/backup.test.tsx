import { act } from '@testing-library/react-native';
import { renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { makeBackup } from '@/backup/backup';
import { loadChat } from '@/chat/chatStore';
import claudeReply from '@/test-support/aiReplies/claude.json';
import { fillWithEverything } from '@/test-support/backupData';
import { setSettings } from '@/storage/settings';
import { testStorage } from '@/test-support/expoSqliteMock';
import { testHealth } from '@/test-support/healthConnectMock';
import { openNodeDb, type NodeDb } from '@/test-support/nodeDb';
import { CHOSEN_FOLDER, testPhotos } from '@/test-support/photoMocks';
import { man } from '@/test-support/profiles';
import { testKeys } from '@/test-support/secureStoreMock';
import { startWith } from '@/test-support/startedDb';
import { press, type } from '@/test-support/ui';
import { loadActive, saveActive } from '@/workouts/workoutStore';

jest.mock('expo-sqlite', () => jest.requireActual('@/test-support/expoSqliteMock'));

const FILE = 'content://drive/backup';
const SECRET = 'sk-SECRET';
const realFetch = global.fetch;
let db: NodeDb;

const open = (initialUrl = '/backup') => renderRouter('src/app', { initialUrl });
const shows = async (text: string | RegExp) =>
  expect(await screen.findByText(text)).toBeOnTheScreen();
/** The router test tools stop the clock. */
const settle = () => act(async () => void (await jest.advanceTimersByTimeAsync(200)));
const rows = async (table: string) =>
  (await db.getFirstAsync<{ n: number }>(`SELECT count(*) AS n FROM ${table}`))?.n;

/** A made-up backup, waiting to be picked. */
async function fileToPick(change: (text: string) => string = (text) => text) {
  const other = await startWith({});
  await fillWithEverything(other);
  const { backup } = await makeBackup(other, new Date(2026, 11, 20, 12));
  testPhotos.picks = FILE;
  testPhotos.texts.set(FILE, change(JSON.stringify(backup)));
}

beforeEach(async () => {
  jest.useFakeTimers({
    now: new Date(2026, 11, 26, 12),
    doNotFake: ['queueMicrotask', 'nextTick', 'setImmediate', 'setTimeout', 'setInterval'],
  });
  testKeys.saved.set('aiKey.claude', SECRET);
  testKeys.saved.set('aiKey.openai', SECRET);
  db = await startWith({});
  await fillWithEverything(db);
});
afterEach(() => {
  global.fetch = realFetch;
  testStorage.open = openNodeDb;
  jest.useRealTimers();
});

test('More leads to it', async () => {
  await open('/more');
  await press('Backup and data');
  await shows(/The file is not locked/);
});

test('sends a backup without the AI key', async () => {
  await open();
  await press('Send backup');
  await waitFor(() => expect(testPhotos.shared).toHaveLength(1));
  const text = testPhotos.shared[0].text ?? '';
  expect(JSON.parse(text).diary).toHaveLength(2);
  expect(text).not.toContain(SECRET);
  expect(screen.queryByText('Backup saved.')).toBeNull();
});

test('saves a backup on the phone', async () => {
  await open();
  await press('Save on this phone');
  await shows('Backup saved.');
  const text = testPhotos.texts.get(`${CHOSEN_FOLDER}photo-gym-backup-2026-12-26.json`) ?? '';
  expect(JSON.parse(text).weights).toHaveLength(2);
  expect(text).not.toContain(SECRET);
});

test('says when damaged items are missing from a backup', async () => {
  await db.runAsync("UPDATE diary_entries SET food = 'x' WHERE id = 1");
  await open();
  await press('Save on this phone');
  await shows('Backup saved. 1 damaged item could not be included.');
});

test('closing the folder question says nothing', async () => {
  testPhotos.folder = 'closed';
  await open();
  await press('Save on this phone');
  await settle();
  expect(screen.queryByText(/saved\.|could not/)).toBeNull();
  testPhotos.folder = 'chosen';
  await press('Save on this phone');
  await shows('Backup saved.');
});

test('a backup that fails says so', async () => {
  testPhotos.folder = 'broken';
  await open();
  await press('Save on this phone');
  await shows('The backup could not be made. Try again.');
});

test('restoring shows what is in the file first, then replaces everything', async () => {
  await fileToPick((text) => text.replace('"calories":2222', '"calories":3333'));
  db = await startWith({ profile: man, targetEdits: { calories: 1999 } });
  await open();
  await press('Choose a backup file');
  await shows(/^Backup from Sunday, (December 20|20 December)$/);
  expect(screen.getByLabelText('Days with food 2')).toBeOnTheScreen();
  await shows('This replaces everything in Photo Gym on this phone.');
  expect(await rows('diary_entries')).toBe(0);
  await press('Replace my data');
  // Today, without restarting the app.
  expect(await screen.findByRole('tab', { name: 'Today' })).toBeSelected();
  await waitFor(() => expect(screen.getAllByText(/3,?333/).length).toBeGreaterThan(0));
  expect(await rows('diary_entries')).toBe(2);
});

test('restoring also replaces a running workout', async () => {
  await fileToPick();
  db = await startWith({ profile: man });
  await saveActive(db, { workout: { title: 'Old', startedAt: 1, endedAt: null, exercises: [] }, rest: null });
  await open();
  await press('Choose a backup file');
  await press('Replace my data');
  expect(await screen.findByRole('tab', { name: 'Today' })).toBeSelected();
  expect(screen.queryByRole('button', { name: 'Open your workout' })).toBeNull();
  expect(await loadActive(db)).toBeNull();
});

test('a double tap restores once, and cancel changes nothing', async () => {
  await fileToPick();
  db = await startWith({ profile: man });
  const work = jest.spyOn(db, 'withExclusiveTransactionAsync');
  await open();
  await press('Choose a backup file');
  await press('Cancel');
  expect(screen.queryByText('Replace my data')).toBeNull();
  expect(await rows('diary_entries')).toBe(0);
  await press('Choose a backup file');
  const button = await screen.findByRole('button', { name: 'Replace my data' });
  // Both taps come before the page can show the button as off.
  const { onClick } = button.props;
  await act(async () => {
    onClick();
    onClick();
  });
  await screen.findByRole('tab', { name: 'Today' });
  expect(work).toHaveBeenCalledTimes(1);
});

test('a new phone can restore before setup', async () => {
  await fileToPick();
  db = await startWith({});
  await open('/');
  await press('Continue');
  await press('Restore a backup');
  await press('Choose a backup file');
  await press('Replace my data');
  expect(await screen.findByRole('tab', { name: 'Today' })).toBeSelected();
});

test('a backup without a profile leads to setup', async () => {
  await fileToPick((text) => JSON.stringify({ ...JSON.parse(text), settings: {} }));
  db = await startWith({ profile: man });
  await open();
  await press('Choose a backup file');
  await press('Replace my data');
  await shows('Choose your language');
});

test.each([
  ['something else', 'PNG', 'This is not a Photo Gym backup, or it is damaged. Nothing was changed.'],
  ['a newer backup', '{"app":"gymapp","format":9}', 'This backup was made by a newer Photo Gym. Update the app first.'],
])('refuses %s', async (_, text, message) => {
  await fileToPick(() => text);
  testStorage.open = () => db;
  await open();
  await press('Choose a backup file');
  await shows(message);
  expect(screen.queryByText('Replace my data')).toBeNull();
});

test('refuses a file that is too large, or cannot be opened', async () => {
  testPhotos.picks = 'content://gone';
  await open();
  await press('Choose a backup file');
  await shows('This file could not be opened. Try again.');
  testPhotos.size = 1e9;
  await press('Choose a backup file');
  await shows('This file is too large to be a Photo Gym backup.');
});

test('a restore that fails keeps the old data and can be tried again', async () => {
  await fileToPick();
  db = await startWith({ profile: man });
  await db.execAsync(
    "CREATE TRIGGER full BEFORE INSERT ON weights BEGIN SELECT RAISE(ABORT, 'full'); END",
  );
  await open();
  await press('Choose a backup file');
  await press('Replace my data');
  await shows('Nothing was changed. Try again.');
  await db.execAsync('DROP TRIGGER full');
  await press('Replace my data');
  await screen.findByRole('tab', { name: 'Today' });
});

describe('deleting', () => {
  const TABLES = ['diary_entries', 'foods', 'step_days', 'weights', 'chat_messages'];
  const deleteAll = async () => {
    await press('Delete all my data');
    await press('Yes, delete everything');
  };

  test('asks first, and keeps everything on no', async () => {
    await open();
    await press('Delete all my data');
    await shows(/It cannot be undone\./);
    await press('Keep my data');
    expect(await rows('diary_entries')).toBe(2);
    expect(testKeys.saved.size).toBe(2);
  });

  test('removes all rows, keys and files, and starts again with setup', async () => {
    testPhotos.add();
    await open();
    await press('Send backup');
    await deleteAll();
    await shows('Choose your language');
    await settle();
    for (const table of TABLES) expect([table, await rows(table)]).toEqual([table, 0]);
    expect(testKeys.saved.size).toBe(0);
    expect(testPhotos.files.size).toBe(0);
    const left = await db.getAllAsync<{ key: string }>('SELECT key FROM settings');
    expect(left.map(({ key }) => key)).toEqual(['stepsOff']);
  });

  test('without the keys gone, nothing else is deleted', async () => {
    testKeys.full = true;
    await open();
    await deleteAll();
    await shows('Your data could not be deleted. Try again.');
    expect(await rows('diary_entries')).toBe(2);
  });

  test('steps do not come back by themselves', async () => {
    testHealth.granted = true;
    testHealth.steps = { '2026-12-26': 5200, '2026-12-25': 9000 };
    await open();
    await deleteAll();
    await shows('Choose your language');
    // As if the questions were answered.
    await setSettings(db, { setupSkipped: true });
    await screen.unmount();
    testHealth.reads = [];
    await open('/steps');
    await settle();
    expect(testHealth.reads).toEqual([]);
    await press('Count my steps');
    await waitFor(async () => expect(await rows('step_days')).toBeGreaterThan(0));
  });

  test('an answer that comes later is not saved', async () => {
    let answer = (_: unknown) => {};
    global.fetch = jest.fn(() => new Promise((resolve) => (answer = resolve))) as never;
    await open('/chat');
    await type('Your question', 'What is dal?');
    await press('Send');
    await waitFor(() => expect(global.fetch).toHaveBeenCalled());
    await press('Today', 'tab');
    await press('More');
    await press('Backup and data');
    await deleteAll();
    await shows('Choose your language');
    await act(async () =>
      answer({ status: 200, text: async () => JSON.stringify(claudeReply) }),
    );
    await settle();
    expect(await loadChat(db)).toEqual([]);
  });
});
