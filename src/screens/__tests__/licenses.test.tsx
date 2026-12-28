import { renderRouter, screen } from 'expo-router/testing-library';

import licenses from '@/licenses/licenses.json';
import { man } from '@/test-support/profiles';
import { startWith } from '@/test-support/startedDb';
import { press } from '@/test-support/ui';

import packageJson from '../../../package.json';

jest.mock('expo-sqlite', () => jest.requireActual('@/test-support/expoSqliteMock'));

const texts: Record<string, string> = licenses.texts;

/** For the computer that builds the app, or replaced by React Native itself on Android. */
const NOT_IN_THE_APP = ['react-dom', 'react-native-web', 'expo-build-properties'];

test('every library the app uses is listed', () => {
  const names = licenses.parts.map(({ name }) => name);
  const wanted = Object.keys(packageJson.dependencies).filter((x) => !NOT_IN_THE_APP.includes(x));
  expect(wanted.filter((name) => !names.includes(name))).toEqual([]);
});

test('every part has a real license text, and the fonts have their own', () => {
  for (const { name, version, license, text } of licenses.parts) {
    expect([name, version, license, texts[text]].every(Boolean)).toBe(true);
    expect(texts[text].length).toBeGreaterThan(40);
  }
  const fonts = licenses.parts.filter(({ name }) => name.startsWith('@expo-google-fonts/'));
  expect(fonts).toHaveLength(3);
  for (const { text } of fonts) expect(texts[text]).toContain('SIL OPEN FONT LICENSE');
});

test('a license can be read from Credits and privacy', async () => {
  await startWith({ profile: man });
  await renderRouter('src/app', { initialUrl: '/credits' });
  await press('Licenses');
  await press(/fraunces/);
  expect(await screen.findByText(/SIL OPEN FONT LICENSE/)).toBeOnTheScreen();
});
