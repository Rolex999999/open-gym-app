import { render, screen, userEvent } from '@testing-library/react-native';
import { DefaultTheme, ThemeProvider } from 'expo-router';
import { Text } from 'react-native';

import { StorageProvider } from '@/storage/StorageProvider';
import { testStorage } from '@/test-support/expoSqliteMock';
import { openNodeDb } from '@/test-support/nodeDb';

jest.mock('expo-sqlite', () => jest.requireActual('@/test-support/expoSqliteMock'));

const renderApp = () =>
  render(
    <ThemeProvider value={DefaultTheme}>
      <StorageProvider>
        <Text>App content</Text>
      </StorageProvider>
    </ThemeProvider>,
  );

let consoleError: jest.SpyInstance;
let consoleWarn: jest.SpyInstance;

beforeEach(() => {
  consoleError = jest.spyOn(console, 'error');
  consoleWarn = jest.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  testStorage.open = openNodeDb;
  expect(consoleError).not.toHaveBeenCalled();
  consoleError.mockRestore();
  consoleWarn.mockRestore();
});

test('newer database shows the update message', async () => {
  const db = openNodeDb();
  await db.execAsync('PRAGMA user_version = 99');
  testStorage.open = () => db;

  await renderApp();

  expect(
    await screen.findByText(
      'This data was made by a newer version of Photo Gym. Please update the app. Your data has not been changed.',
    ),
  ).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  expect(screen.queryByText('App content')).toBeNull();
});

test('failed open can be retried', async () => {
  testStorage.open = () => {
    testStorage.open = openNodeDb;
    throw new Error('disk full');
  };

  await renderApp();

  expect(
    await screen.findByText(
      'Photo Gym could not open its storage. Check that your phone has free space, then try again.',
    ),
  ).toBeOnTheScreen();
  expect(consoleWarn).toHaveBeenCalledWith('Storage error:', 'disk full');

  await userEvent.press(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByText('App content')).toBeOnTheScreen();
});

test('retry gets a fresh connection after a failed upgrade', async () => {
  // Android hands back the same connection until it is closed.
  const stuck = openNodeDb();
  await stuck.execAsync('BEGIN');
  let connection = {
    ...stuck,
    closeAsync: async () => {
      stuck.close();
      connection = openNodeDb();
    },
  };
  testStorage.open = () => connection;

  await renderApp();
  await userEvent.press(await screen.findByRole('button', { name: 'Try again' }));
  expect(await screen.findByText('App content')).toBeOnTheScreen();
});
