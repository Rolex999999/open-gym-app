import { testKeys } from '@/test-support/secureStoreMock';

import { cleanKey, deleteKey, readKey, saveKey } from '../keyStore';

test.each([
  [' sk-abc123\n', 'sk-abc123'],
  ['sk-abc_1.2/3+4=', 'sk-abc_1.2/3+4='],
  ['', null],
  ['   ', null],
  ['sk abc', null],
  ['sk-“abc”', null],
  ['sk-a\nbc', null],
  ['sk-a\u200bbc', null],
  ['x'.repeat(500), 'x'.repeat(500)],
  ['x'.repeat(501), null],
])('%j is cleaned to %j', (typed, expected) => {
  expect(cleanKey(typed)).toBe(expected);
});

test('each company has its own key', async () => {
  await saveKey('claude', 'key-c');
  await saveKey('gemini', 'key-g');
  expect(await readKey('claude')).toBe('key-c');
  expect(await readKey('openai')).toBeNull();
  await deleteKey('claude');
  expect(await readKey('claude')).toBeNull();
  expect(await readKey('gemini')).toBe('key-g');
  expect([...testKeys.saved.keys()]).toEqual(['aiKey.gemini']);
});
