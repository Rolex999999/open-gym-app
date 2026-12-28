import { act, fireEvent, userEvent } from '@testing-library/react-native';
import { renderRouter, screen } from 'expo-router/testing-library';
import * as SplashScreen from 'expo-splash-screen';
import { Keyboard, StyleSheet } from 'react-native';

import { testStorage } from '@/test-support/expoSqliteMock';
import { openNodeDb } from '@/test-support/nodeDb';
import { startWith } from '@/test-support/startedDb';

jest.mock('expo-sqlite', () => jest.requireActual('@/test-support/expoSqliteMock'));
jest.mock('expo-splash-screen', () => ({
  preventAutoHideAsync: jest.fn(async () => true),
  hideAsync: jest.fn(async () => {}),
}));

beforeEach(async () => {
  jest.mocked(SplashScreen.hideAsync).mockClear();
  await startWith({ setupSkipped: true });
});

afterEach(() => {
  testStorage.open = openNodeDb;
});

test('opens on Today', async () => {
  await renderRouter('src/app');
  expect(await screen.findByText('Set up your profile to get daily targets.')).toBeOnTheScreen();
});

test.each([
  ['Diary', 'Breakfast'],
  ['Add', 'Search foods'],
  ['Chat', 'Chat needs your own AI key. Tips on Today work without one.'],
  ['Progress', 'Log your weight to see how it changes.'],
])('%s tab opens its screen', async (tab, text) => {
  await renderRouter('src/app');
  await userEvent.press(await screen.findByRole('tab', { name: tab }));
  expect(await screen.findByText(text)).toBeOnTheScreen();
});

test('tab names are announced cleanly', async () => {
  await renderRouter('src/app');
  const tabs = await screen.findAllByRole('tab');
  expect(tabs.map((tab) => tab.props['aria-label'] ?? tab.props.accessibilityLabel)).toEqual([
    'Today',
    'Diary',
    'Workout',
    'Progress',
    'Chat',
    'Add',
  ]);
});

test('splash stays until storage is ready', async () => {
  const db = await startWith({ setupSkipped: true });
  let finishOpening = () => {};
  const opening = new Promise<void>((resolve) => (finishOpening = resolve));
  testStorage.open = () => ({
    ...db,
    getFirstAsync: async (sql, ...params) => {
      await opening;
      return db.getFirstAsync(sql, ...params);
    },
  });

  await renderRouter('src/app');
  expect(SplashScreen.preventAutoHideAsync).toHaveBeenCalled();
  expect(SplashScreen.hideAsync).not.toHaveBeenCalled();

  await act(async () => finishOpening());
  await screen.findByRole('tab', { name: 'Today' });
  expect(SplashScreen.hideAsync).toHaveBeenCalled();
});

test('splash hides when storage fails', async () => {
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  testStorage.open = () => {
    throw new Error('disk full');
  };
  await renderRouter('src/app');
  await screen.findByRole('button', { name: 'Try again' });
  expect(SplashScreen.hideAsync).toHaveBeenCalled();
  jest.mocked(console.warn).mockRestore();
});

test('More says so when storage stops working', async () => {
  const db = await startWith({ setupSkipped: true });
  let reads = 0;
  testStorage.open = () => ({
    ...db,
    getFirstAsync: async (sql, ...params) => {
      // The first version check is the upgrade at startup.
      if (sql.includes('user_version') && reads++ > 0) throw new Error('disk error');
      return db.getFirstAsync(sql, ...params);
    },
  });
  await renderRouter('src/app', { initialUrl: '/more' });
  expect(await screen.findByText('Storage: not working')).toBeOnTheScreen();
});

test('the tab bar shows which tab is open', async () => {
  await renderRouter('src/app');
  await userEvent.press(await screen.findByRole('tab', { name: 'Diary' }));
  expect(screen.getByRole('tab', { name: 'Diary' })).toBeSelected();
  expect(screen.getByRole('tab', { name: 'Today' })).not.toBeSelected();
});

test('the end of a page is not hidden behind the tab bar', async () => {
  await renderRouter('src/app');
  await screen.findByRole('tab', { name: 'Today' });
  await fireEvent(screen.getByTestId('tab-bar'), 'layout', {
    nativeEvent: { layout: { x: 0, y: 0, width: 400, height: 90 } },
  });
  const page = screen.getByTestId('page');
  const { paddingBottom } = StyleSheet.flatten(page.props.contentContainerStyle);
  expect(paddingBottom).toBeGreaterThanOrEqual(90);
});

test('the tab bar makes room for the keyboard', async () => {
  const listen = jest.spyOn(Keyboard, 'addListener');
  await renderRouter('src/app');
  await screen.findByRole('tab', { name: 'Today' });
  const call = (name: string) =>
    act(async () =>
      listen.mock.calls.filter(([n]) => n === name).forEach(([, f]) => f({} as never)),
    );
  await call('keyboardDidShow');
  expect(screen.queryByRole('tab', { name: 'Today' })).toBeNull();
  await call('keyboardDidHide');
  expect(screen.getByRole('tab', { name: 'Today' })).toBeOnTheScreen();
  listen.mockRestore();
});

test('the privacy page opens before setup is finished, and leads back to setup', async () => {
  await startWith({});
  await renderRouter('src/app', { initialUrl: '/credits' });
  expect(
    await screen.findByText(
      'Steps are read from Health Connect, and daily totals are saved on this phone. They are not sent anywhere, except as a total for today in chat if you share your details.',
    ),
  ).toBeOnTheScreen();
  await userEvent.press(screen.getByRole('button', { name: 'Back' }));
  expect(await screen.findByText('Choose your language')).toBeOnTheScreen();
});
