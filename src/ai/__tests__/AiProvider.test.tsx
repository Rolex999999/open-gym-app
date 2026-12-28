import { act, render, waitFor } from '@testing-library/react-native';

import { SQLiteProvider, testStorage } from '@/test-support/expoSqliteMock';
import { openNodeDb, type NodeDb } from '@/test-support/nodeDb';
import { testKeys } from '@/test-support/secureStoreMock';
import { startWith } from '@/test-support/startedDb';

import { AiProvider, useAi } from '../AiProvider';
import { PROVIDERS } from '../providers';

jest.mock('expo-sqlite', () => jest.requireActual('@/test-support/expoSqliteMock'));

const SECRET = 'sk-SECRET-123';
let db: NodeDb;
let ai: ReturnType<typeof useAi>;

function Read() {
  const value = useAi();
  // eslint-disable-next-line react-hooks/globals
  ai = value;
  return null;
}

const start = async () => {
  const view = await render(
    <SQLiteProvider>
      <AiProvider>
        <Read />
      </AiProvider>
    </SQLiteProvider>,
  );
  await waitFor(() => expect(ai.loading).toBe(false));
  return view;
};

beforeEach(async () => {
  db = await startWith({});
});
afterEach(() => {
  testStorage.open = openNodeDb;
});

test('nothing is chosen at first', async () => {
  await start();
  expect(ai).toMatchObject({ provider: null, hasKey: false, agreed: false, keyUnreadable: false });
});

test('each company keeps its own key, model and agreement, also after a restart', async () => {
  const view = await start();
  await act(() => ai.choose('claude'));
  expect(ai.model).toBe('claude-opus-5-6');
  await act(() => ai.setModel(' claude-haiku-5-5 '));
  await act(() => ai.saveKey(` ${SECRET}\n`));
  await act(() => ai.agree());
  await act(() => ai.choose('gemini'));
  expect(ai).toMatchObject({
    provider: 'gemini',
    model: PROVIDERS.gemini.models[0].id,
    hasKey: false,
    agreed: false,
  });
  await act(() => ai.choose('claude'));
  const expected = { provider: 'claude', model: 'claude-haiku-5-5', hasKey: true, agreed: true };
  expect(ai).toMatchObject(expected);
  await view.unmount();
  await start();
  expect(ai).toMatchObject(expected);

  await act(() => ai.removeKey());
  expect(ai.hasKey).toBe(false);
  expect(testKeys.saved.size).toBe(0);
});

test('the key is only in encrypted storage', async () => {
  await start();
  await act(() => ai.choose('openai'));
  await act(() => ai.saveKey(SECRET));
  expect([...testKeys.saved.values()]).toEqual([SECRET]);
  expect(JSON.stringify(ai)).not.toContain('SECRET');
  const rows = await db.getAllAsync('SELECT * FROM settings');
  expect(rows.length).toBeGreaterThan(0);
  expect(JSON.stringify(rows)).not.toContain('SECRET');
});

test('an unusable key is refused without repeating it', async () => {
  await start();
  await act(() => ai.choose('openai'));
  const error = await ai.saveKey('sk SECRET').catch((e: Error) => e);
  expect(String((error as Error).stack)).not.toContain('sk SECRET');
  expect(error).toBeInstanceOf(Error);
  expect(ai.hasKey).toBe(false);
});

test('a key Android cannot read does not stop the app, and can be replaced', async () => {
  await startWith({ aiProvider: 'claude' });
  testKeys.broken = true;
  await start();
  expect(ai).toMatchObject({ provider: 'claude', hasKey: false, keyUnreadable: true });
  testKeys.broken = false;
  await act(() => ai.saveKey(SECRET));
  expect(ai).toMatchObject({ hasKey: true, keyUnreadable: false });
});

test('a key that cannot be saved is not shown as saved', async () => {
  await start();
  await act(() => ai.choose('claude'));
  testKeys.full = true;
  await expect(ai.saveKey(SECRET)).rejects.toThrow();
  expect(ai.hasKey).toBe(false);
});

test('damaged settings count as not chosen', async () => {
  await startWith({ aiProvider: 'other', aiModels: { claude: 5 }, aiAgreed: 'yes' });
  await start();
  expect(ai).toMatchObject({ provider: null, agreed: false });
  await act(() => ai.choose('claude'));
  expect(ai.model).toBe('claude-opus-5-6');
});

test('agreeing to chat is separate, per company, and remembered', async () => {
  const view = await start();
  await act(() => ai.choose('claude'));
  await act(() => ai.agree());
  expect(ai).toMatchObject({ agreed: true, chatAgreed: false, sharesDetails: false });
  await act(() => ai.agreeToChat(true));
  await view.unmount();
  await start();
  expect(ai).toMatchObject({ chatAgreed: true, sharesDetails: true });
  await act(() => ai.setSharesDetails(false));
  expect(ai).toMatchObject({ chatAgreed: true, sharesDetails: false });
  await act(() => ai.choose('gemini'));
  expect(ai.chatAgreed).toBe(false);
});

test('sharing stays as it was when the phone cannot save', async () => {
  await startWith({ aiProvider: 'claude', aiChatAgreed: ['claude'], aiChatDetails: ['claude'] }).then(
    (full) => {
      full.runAsync = async () => {
        throw new Error('disk full');
      };
    },
  );
  await start();
  await expect(ai.setSharesDetails(false)).rejects.toThrow('disk full');
  expect(ai.sharesDetails).toBe(true);
});

test('sharing details is chosen for each company', async () => {
  await start();
  await act(() => ai.choose('gemini'));
  await act(() => ai.agreeToChat(false));
  await act(() => ai.choose('claude'));
  await act(() => ai.agreeToChat(true));
  expect(ai.sharesDetails).toBe(true);
  await act(() => ai.choose('gemini'));
  expect(ai).toMatchObject({ chatAgreed: true, sharesDetails: false });
  await act(() => ai.choose('claude'));
  expect(ai.sharesDetails).toBe(true);
});
