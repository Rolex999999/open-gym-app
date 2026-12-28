import { act, fireEvent } from '@testing-library/react-native';
import { renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { stopAiRequests } from '@/ai/useAiRequest';
import { loadChat, saveExchange } from '@/chat/chatStore';
import { addEntries } from '@/diary/diaryStore';
import claudeReply from '@/test-support/aiReplies/claude.json';
import { testStorage } from '@/test-support/expoSqliteMock';
import { rice } from '@/test-support/foods';
import { openNodeDb, type NodeDb } from '@/test-support/nodeDb';
import { man } from '@/test-support/profiles';
import { testKeys } from '@/test-support/secureStoreMock';
import { startWith } from '@/test-support/startedDb';
import { press, type } from '@/test-support/ui';

jest.mock('expo-sqlite', () => jest.requireActual('@/test-support/expoSqliteMock'));

const TODAY = '2026-12-26';
const BOX = 'Your question';
const READY = {
  profile: man,
  aiProvider: 'claude',
  aiChatAgreed: ['claude'],
  aiChatDetails: ['claude'],
};
const realFetch = global.fetch;
const fetchMock = jest.fn();
let db: NodeDb;

const reply = (text: string, status = 200) => ({
  status,
  text: async () => JSON.stringify({ ...claudeReply, content: [{ type: 'text', text }] }),
});
const open = (initialUrl = '/chat') => renderRouter('src/app', { initialUrl });
const shows = async (text: string | RegExp) =>
  expect(await screen.findByText(text)).toBeOnTheScreen();
const sent = (call = 0): string =>
  JSON.parse(fetchMock.mock.calls[call][1].body).messages[0].content[0].text;
const ask = async (question: string) => {
  await type(BOX, question);
  await press('Send');
};
/** An answer that comes when the test says so. */
const later = () => {
  let answer = (_: unknown) => {};
  fetchMock.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
  return (text = 'Late answer') => act(async () => answer(reply(text)));
};
const chat = async () => (await loadChat(db)).map(({ text }) => text);

beforeEach(async () => {
  jest.useFakeTimers({
    now: new Date(2026, 11, 26, 12),
    doNotFake: ['queueMicrotask', 'nextTick', 'setImmediate', 'setTimeout', 'setInterval'],
  });
  fetchMock.mockReset().mockResolvedValue(reply('Try **dal**.'));
  global.fetch = fetchMock;
  testKeys.saved.set('aiKey.claude', 'sk-SECRET');
  db = await startWith(READY);
});
afterEach(() => {
  global.fetch = realFetch;
  testStorage.open = openNodeDb;
  jest.useRealTimers();
});

test('without a key it says what is needed', async () => {
  testKeys.saved.clear();
  await open();
  await shows('Chat needs your own AI key. Tips on Today work without one.');
  await press('Set up AI');
  await waitFor(() => expect(screen).toHavePathname('/ai-settings'));
});

test('agreeing to photos is not agreeing to chat', async () => {
  db = await startWith({ profile: man, aiProvider: 'claude', aiAgreed: ['claude'] });
  await open();
  await shows(/^Your questions and the recent chat go to Claude \(Anthropic\)\./);
  expect(screen.queryByLabelText(BOX)).toBeNull();
  await press('See my details');
  await shows(/- Diet: no specific diet/);
  expect(fetchMock).not.toHaveBeenCalled();
});

test('agreeing without details sends none', async () => {
  db = await startWith({ profile: man, aiProvider: 'claude' });
  await open();
  await press('Agree without my details');
  await ask('Dinner?');
  await shows('Try dal.');
  expect(sent()).toContain('<question>\nDinner?\n</question>');
  expect(sent()).not.toMatch(/\n<details>|2,760/);
});

test('with details, what is sent is what the page shows', async () => {
  await addEntries(db, [{ date: TODAY, meal: 'lunch', food: rice, amount: 100 }]);
  await open();
  await press('See what is shared');
  const shown = (await screen.findByTestId('details')).props.children as string;
  expect(shown).toContain('- Food: 130 kcal');
  await ask('Dinner?');
  await shows('Try dal.');
  expect(sent()).toContain(`<details>\n${shown}\n</details>`);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(await chat()).toEqual(['Dinner?', 'Try dal.']);
});

test('turning sharing off also holds back older answers with details', async () => {
  await saveExchange(db, 'How much left?', 'You have 68 g left', true);
  await saveExchange(db, 'Hi', 'Hello', false);
  await open();
  await shows('You have 68 g left');
  await press('Off', 'radio');
  await ask('Dinner?');
  await shows('Try dal.');
  expect(sent()).not.toMatch(/68 g|\n<details>/);
  expect(sent()).toContain('You: Hello');
});

test('food added on another tab is in the next question', async () => {
  await open();
  await screen.findByLabelText(BOX);
  await press('Add', 'tab');
  await type('Search foods', 'dal');
  await press(/^Dal,/);
  await press('Add to diary');
  await press('Chat', 'tab');
  await ask('Dinner?');
  await shows('Try dal.');
  expect(sent()).toContain('- Food: 348 kcal');
});

test('two quick taps send once', async () => {
  const answer = later();
  await open();
  await type(BOX, 'Dinner?');
  const button = await screen.findByRole('button', { name: 'Send' });
  await act(async () => {
    button.props.onClick?.();
    button.props.onClick?.();
  });
  await fireEvent.press(button);
  await answer();
  await shows('Late answer');
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(await chat()).toHaveLength(2);
});

test('an empty question cannot be sent', async () => {
  await open();
  await type(BOX, '   ');
  expect(await screen.findByRole('button', { name: 'Send' })).toBeDisabled();
});

test('a failed question stays in the box and is not saved', async () => {
  fetchMock.mockResolvedValue(reply('', 401));
  await open();
  await ask('Dinner?');
  await shows('This key does not work. Check that you copied all of it, or make a new one.');
  expect(screen.getByLabelText(BOX)).toHaveDisplayValue('Dinner?');
  expect(await chat()).toEqual([]);
});

test('an empty answer is an error', async () => {
  fetchMock.mockResolvedValue(reply(' ** ** '));
  await open();
  await ask('Dinner?');
  await shows('The AI’s answer could not be used. Try again.');
});

test('looking at another tab does not stop the answer', async () => {
  const answer = later();
  await open();
  await ask('Dinner?');
  await shows('Thinking…');
  await press('Diary', 'tab');
  await answer();
  expect(fetchMock.mock.calls[0][1].signal.aborted).toBe(false);
  await press('Chat', 'tab');
  await shows('Late answer');
});

test('cancel keeps the question and saves nothing', async () => {
  const answer = later();
  await open();
  await ask('Dinner?');
  await press('Cancel');
  await answer();
  expect(screen.queryByText('Late answer')).toBeNull();
  expect(screen.getByLabelText(BOX)).toHaveDisplayValue('Dinner?');
  expect(await chat()).toEqual([]);
});

test('clearing while waiting leaves an empty chat', async () => {
  await saveExchange(db, 'Hi', 'Hello', false);
  const answer = later();
  await open();
  await ask('Dinner?');
  await press('Clear chat');
  await shows(
    'Delete this chat from the phone? The AI company may still have its own copy.',
  );
  await press('Delete chat');
  await answer();
  await waitFor(() => expect(screen.queryByText('Hello')).toBeNull());
  expect(screen.queryByText('Late answer')).toBeNull();
  expect(await chat()).toEqual([]);
});

test('the chat is there after a restart', async () => {
  const view = await open();
  await ask('Dinner?');
  await shows('Try dal.');
  await view.unmount();
  await open();
  await shows('Try dal.');
  expect(screen.getByLabelText(BOX)).toHaveDisplayValue('');
});

test('a paid answer is shown even when it cannot be saved', async () => {
  await open();
  await screen.findByLabelText(BOX);
  db.runAsync = async () => {
    throw new Error('disk full');
  };
  await ask('Dinner?');
  await shows('Try dal.');
  await shows('This answer could not be saved. It goes away when you close the app.');
});

test('another company needs its own agreement', async () => {
  db = await startWith({ ...READY, aiProvider: 'gemini' });
  testKeys.saved.set('aiKey.gemini', 'SECRET');
  await open();
  await shows(/^Your questions and the recent chat go to Gemini \(Google\)\./);
  await shows('On Gemini’s free tier, Google may use what you send to improve its products.');
});

test('a starter fills the box without sending', async () => {
  await open();
  await press('What could I eat for dinner?');
  expect(screen.getByLabelText(BOX)).toHaveDisplayValue('What could I eat for dinner?');
  expect(fetchMock).not.toHaveBeenCalled();
});

test('allergies always get a label reminder', async () => {
  db = await startWith({ ...READY, profile: { ...man, allergies: ['milk'] } });
  await open();
  await ask('Dinner?');
  await shows('Always check the label for allergens.');
});

test('the key is never in what is stored', async () => {
  await open();
  await ask('Dinner?');
  await shows('Try dal.');
  expect(JSON.stringify(await db.getAllAsync('SELECT * FROM chat_messages'))).not.toContain('SECRET');
  expect(sent()).not.toContain('SECRET');
});

test('an answer given while sharing was on stays behind, even with nothing new to share', async () => {
  const { profile, ...withoutProfile } = READY;
  expect(profile).toBeTruthy();
  db = await startWith({ ...withoutProfile, setupSkipped: true });
  await saveExchange(db, 'How was my day?', 'You ate 1,240 kcal', true);
  fetchMock.mockResolvedValueOnce(reply('I said you ate 1,240 kcal'));
  await open();
  await ask('What did you say?');
  await shows('I said you ate 1,240 kcal');
  await press('Off', 'radio');
  await ask('Dinner?');
  await shows('Try dal.');
  expect(sent(1)).not.toContain('1,240');
});

test('an answer that could not be saved stays when the next one can be', async () => {
  const run = db.runAsync;
  await open();
  await screen.findByLabelText(BOX);
  db.runAsync = async () => {
    throw new Error('disk full');
  };
  await ask('First?');
  await shows('Try dal.');
  db.runAsync = run;
  fetchMock.mockResolvedValue(reply('Second answer'));
  await ask('Second?');
  await shows('Second answer');
  expect(screen.getByText('Try dal.')).toBeOnTheScreen();
  expect(await chat()).toEqual(['Second?', 'Second answer']);
});

test('food that cannot be read is not called nothing', async () => {
  await db.runAsync(
    "INSERT INTO diary_entries (date, meal, food, amount, created_at) VALUES (?, 'lunch', '{broken', 1, '')",
    TODAY,
  );
  await open();
  await ask('Dinner?');
  await shows('Try dal.');
  expect(sent()).toContain('- Food: at least 0 kcal');
  expect(sent()).not.toContain('nothing logged yet');
});

test('while the details are open, exactly that text is sent, also a while later', async () => {
  await open();
  await press('See what is shared');
  await type(BOX, 'What can I eat?');
  const shown = screen.getByTestId('details').props.children as string;
  jest.setSystemTime(new Date(2026, 11, 26, 12, 7));
  await press('Send');
  await shows(/dal/);
  expect(sent()).toContain(shown);
  // Closed again, the next question gets the time it is by then.
  await press('Hide what is shared');
  await ask('And later?');
  await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
  expect(sent(1)).not.toContain(shown);
});

test('a question stopped from outside no longer looks busy, and stays in the box', async () => {
  later();
  await open();
  await ask('What is dal?');
  await shows('Thinking…');
  await act(async () => stopAiRequests());
  expect(screen.queryByText('Thinking…')).toBeNull();
  expect(screen.getByLabelText(BOX)).toHaveDisplayValue('What is dal?');
  await press('Send');
  await shows('Try dal.');
});
