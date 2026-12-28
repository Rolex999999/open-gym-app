import { renderRouter, screen } from 'expo-router/testing-library';
import { Linking } from 'react-native';

import { man } from '@/test-support/profiles';
import { startWith } from '@/test-support/startedDb';
import { press } from '@/test-support/ui';

jest.mock('expo-sqlite', () => jest.requireActual('@/test-support/expoSqliteMock'));

test('shows the version and opens the page with new versions, only when asked', async () => {
  const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  await startWith({ profile: man });
  await renderRouter('src/app', { initialUrl: '/more' });
  expect(await screen.findByText(/^Version \d+\.\d+\.\d+$/)).toBeOnTheScreen();
  expect(openURL).not.toHaveBeenCalled();
  await press('Check for updates');
  expect(openURL.mock.calls).toEqual([
    ['https://github.com/JaideepKalekudithi/open-gym-app/releases/latest'],
  ]);
  openURL.mockRestore();
});
