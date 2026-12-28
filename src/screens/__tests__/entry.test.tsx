import { renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { addEntries, getDay } from '@/diary/diaryStore';
import { testStorage } from '@/test-support/expoSqliteMock';
import { rice } from '@/test-support/foods';
import { openNodeDb } from '@/test-support/nodeDb';
import { startWith } from '@/test-support/startedDb';
import { press } from '@/test-support/ui';

jest.mock('expo-sqlite', () => jest.requireActual('@/test-support/expoSqliteMock'));

// The page stays, as it does for a moment while it slides away.
const mockGoBack = jest.fn();
jest.mock('@/hooks/useGoBack', () => ({ useGoBack: () => mockGoBack }));

afterEach(() => {
  testStorage.open = openNodeDb;
});

test('deleting never shows the missing food message', async () => {
  const db = await startWith({ setupSkipped: true });
  await addEntries(db, [{ date: '2026-12-26', meal: 'lunch', food: rice, amount: 100 }]);
  await renderRouter('src/app', { initialUrl: '/entry?id=1&date=2026-12-26' });
  await press('Delete');
  await press('Delete food');
  await waitFor(() => expect(mockGoBack).toHaveBeenCalled());
  expect((await getDay(db, '2026-12-26')).entries).toEqual([]);
  expect(screen.getByRole('header', { name: rice.name })).toBeOnTheScreen();
  expect(screen.queryByText('This food is no longer in your diary.')).toBeNull();
});
