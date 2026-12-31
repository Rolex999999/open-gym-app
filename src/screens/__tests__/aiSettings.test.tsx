import { act } from '@testing-library/react-native';
import { renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { Linking } from 'react-native';

import claudeReply from '@/test-support/aiReplies/claude.json';
import { testStorage } from '@/test-support/expoSqliteMock';
import { openNodeDb } from '@/test-support/nodeDb';
import { testKeys } from '@/test-support/secureStoreMock';
import { startWith } from '@/test-support/startedDb';
import { press, type } from '@/test-support/ui';

jest.mock('expo-sqlite', () => jest.requireActual('@/test-support/expoSqliteMock'));

const SECRET = 'sk-SECRET-123';
const realFetch = global.fetch;
const fetchMock = jest.fn();
const shows = async (text: string | RegExp) =>
  expect(await screen.findByText(text)).toBeOnTheScreen();
const open = async () => {
  await renderRouter('src/app', { initialUrl: '/more' });
  await press('AI settings');
  await shows(/^Photo scanning and chat use your own API key\./);
};
const withKey = async (settings: object = {}) => {
  testKeys.saved.set('aiKey.claude', SECRET);
  await startWith({ setupSkipped: true, aiProvider: 'claude', ...settings });
  await open();
};

beforeEach(async () => {
  fetchMock.mockReset().mockResolvedValue({
    status: 200,
    text: async () => JSON.stringify(claudeReply),
  });
  global.fetch = fetchMock;
  await startWith({ setupSkipped: true });
});
afterEach(() => {
  global.fetch = realFetch;
  testStorage.open = openNodeDb;
  jest.restoreAllMocks();
});

test('explains what a key is, and shows nothing more until a company is chosen', async () => {
  await open();
  await shows(
    'Photo scanning and chat use your own API key. ChatGPT Plus, Claude Pro and similar subscriptions do not include one.',
  );
  await shows(
    'Make a separate key for Photo Gym with a spending limit, if the company offers one. Each scan and each question can cost a little.',
  );
  expect(screen.queryByLabelText('API key')).toBeNull();
});

test('a company opens its own pages for keys and prices', async () => {
  const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue();
  await open();
  await press('Claude', 'radio');
  await press('Get a key');
  await press('See prices');
  expect(openURL.mock.calls.flat()).toEqual([
    'https://platform.claude.com/keys/api-keys',
    'https://platform.claude.com/docs/en/about-claude/pricing',
  ]);
});

test('a key is hidden while typing, saved, and never shown again', async () => {
  await open();
  await press('Claude', 'radio');
  const field = await screen.findByLabelText('API key');
  expect(field.props).toMatchObject({
    secureTextEntry: true,
    autoComplete: 'off',
    autoCorrect: false,
    autoCapitalize: 'none',
    importantForAutofill: 'no',
  });
  await type('API key', ` ${SECRET} `);
  await press('Save key');
  await shows('A key is saved on this phone.');
  expect(testKeys.saved.get('aiKey.claude')).toBe(SECRET);
  expect(screen.getByLabelText('New API key').props.value).toBe('');
  expect(JSON.stringify(screen.toJSON())).not.toContain('SECRET');
});

test('an unusable key is explained and not saved', async () => {
  await open();
  await press('Claude', 'radio');
  await type('API key', 'sk abc');
  await press('Save key');
  await shows('Check the key. It should have no spaces, line breaks or special quotes.');
  expect(testKeys.saved.size).toBe(0);
});

test('changing company forgets what was typed', async () => {
  await open();
  await press('Claude', 'radio');
  await type('API key', 'half');
  await press('OpenAI', 'radio');
  await waitFor(() => expect(screen.getByLabelText('API key').props.value).toBe(''));
});

test('nothing is sent before agreeing, and then the key can be tested', async () => {
  await withKey();
  await shows(
    'Your photo and note go to Claude (Anthropic). Your profile, diary and steps are not sent. The company may keep them for a while under its own rules.',
  );
  expect(screen.queryByRole('button', { name: 'Test key' })).toBeNull();
  await press('I agree');
  await press('Test key');
  await shows('It works.');
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(fetchMock.mock.calls[0][1].headers['x-api-key']).toBe(SECRET);
});

test('Gemini also says what its free tier means', async () => {
  testKeys.saved.set('aiKey.gemini', SECRET);
  await withKey({ aiAgreed: ['claude'] });
  expect(screen.queryByText(/free tier/)).toBeNull();
  await press('Gemini', 'radio');
  await shows(/^On Gemini’s free tier, Google may use what you send to improve its products\.$/);
  await shows(/go to Gemini \(Google\)/);
  await press('Claude', 'radio');
  expect(await screen.findByRole('button', { name: 'Test key' })).toBeOnTheScreen();
});

test('a key that does not work says so', async () => {
  fetchMock.mockResolvedValue({ status: 401, text: async () => '{}' });
  await withKey({ aiAgreed: ['claude'] });
  await press('Test key');
  await shows('This key does not work. Check that you copied all of it, or make a new one.');
});

test('a test for one company never shows under another', async () => {
  let answer = (_: unknown) => {};
  fetchMock.mockReturnValue(new Promise((resolve) => (answer = resolve)));
  testKeys.saved.set('aiKey.openai', SECRET);
  await withKey({ aiAgreed: ['claude', 'openai'] });
  await press('Test key');
  await shows('Testing…');
  await press('OpenAI', 'radio');
  await waitFor(() => expect(fetchMock.mock.calls[0][1].signal.aborted).toBe(true));
  await act(async () => answer({ status: 200, text: async () => JSON.stringify(claudeReply) }));
  expect(screen.queryByText('It works.')).toBeNull();
  expect(await screen.findByRole('button', { name: 'Test key' })).toBeEnabled();
});

test('a model can be picked or typed', async () => {
  await withKey({ aiAgreed: ['claude'] });
  await press('Haiku 5.5, costs least', 'radio');
  await press('Test key');
  await shows('It works.');
  expect(JSON.parse(fetchMock.mock.calls[0][1].body).model).toBe('claude-haiku-5-5');

  await press('Another model', 'radio');
  await type('Model name', 'my model');
  await press('Use this model');
  await shows('Check the name. It should have no spaces.');
  await type('Model name', ' claude-next ');
  await press('Use this model');
  await shows('Using claude-next.');
  await press('Test key');
  await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
  expect(JSON.parse(fetchMock.mock.calls[1][1].body).model).toBe('claude-next');
});

test('removing a key asks first', async () => {
  await withKey();
  await press('Remove key');
  await shows('Remove this key from the phone? It keeps working until you delete it on the company’s website.');
  expect(testKeys.saved.size).toBe(1);
  await press('Remove it');
  await waitFor(() => expect(testKeys.saved.size).toBe(0));
  expect(await screen.findByLabelText('API key')).toBeOnTheScreen();
});

test('a failed save says so and can be tried again', async () => {
  await open();
  await press('Claude', 'radio');
  await type('API key', SECRET);
  testKeys.full = true;
  await press('Save key');
  await shows(/^This could not be saved\./);
  testKeys.full = false;
  await press('Save key');
  await shows('A key is saved on this phone.');
});

test('a key Android cannot read must be entered again', async () => {
  testKeys.broken = true;
  await withKey();
  await shows('Your saved key can no longer be read. Enter it again.');
});

test('Credits and privacy says where photos and keys go', async () => {
  await renderRouter('src/app', { initialUrl: '/credits' });
  await shows(/^Food photos and your notes about them go only to the AI company you choose/);
  await shows(/^Your AI key is kept in Android’s encrypted storage/);
});

test('an old test result disappears when a new key is saved', async () => {
  await withKey({ aiAgreed: ['claude'] });
  fetchMock.mockResolvedValue({ status: 401, text: async () => '{}' });
  await press('Test key');
  await shows(/^This key does not work/);
  await type('New API key', 'sk-BETTER');
  await press('Save key');
  await waitFor(() => expect(testKeys.saved.get('aiKey.claude')).toBe('sk-BETTER'));
  await waitFor(() => expect(screen.queryByText(/^This key does not work/)).toBeNull());
});
