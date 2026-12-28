import { act, render, screen, userEvent, waitFor } from '@testing-library/react-native';
import { useEffect } from 'react';
import { Text } from 'react-native';

import { DiaryProvider, useDay, useDiary } from '@/diary/DiaryProvider';
import { StorageProvider } from '@/storage/StorageProvider';
import { testStorage } from '@/test-support/expoSqliteMock';
import { rice } from '@/test-support/foods';
import { openNodeDb } from '@/test-support/nodeDb';
import { startWith } from '@/test-support/startedDb';

jest.mock('expo-sqlite', () => jest.requireActual('@/test-support/expoSqliteMock'));

const lunch = { date: '2026-12-26', meal: 'lunch', food: rice, amount: 150 } as const;

let day: ReturnType<typeof useDay>;
let diary: ReturnType<typeof useDiary>;

function Probe({ date }: { date: string }) {
  const currentDay = useDay(date);
  const currentDiary = useDiary();
  useEffect(() => {
    day = currentDay;
    diary = currentDiary;
  });
  return <Text>App content</Text>;
}

const app = (date: string = lunch.date) => (
  <StorageProvider>
    <DiaryProvider>
      <Probe date={date} />
    </DiaryProvider>
  </StorageProvider>
);

afterEach(() => {
  testStorage.open = openNodeDb;
});

test('add, change and remove update the open day', async () => {
  await startWith({});
  await render(app());
  await waitFor(() => expect(day).toEqual({ entries: [], unreadable: 0 }));
  await act(() => diary.add([lunch]));
  await waitFor(() => expect(day?.entries).toEqual([{ ...lunch, id: 1 }]));
  await act(() => diary.change(1, { amount: 80, meal: 'dinner' }));
  await waitFor(() => expect(day?.entries[0]).toMatchObject({ amount: 80, meal: 'dinner' }));
  await act(() => diary.remove(1));
  await waitFor(() => expect(day?.entries).toEqual([]));
});

test('another date never shows the old day', async () => {
  await startWith({});
  const view = await render(app());
  await waitFor(() => expect(day).not.toBeNull());
  await act(() => diary.add([lunch]));
  await waitFor(() => expect(day?.entries).toHaveLength(1));
  await view.rerender(app('2026-12-25'));
  await waitFor(() => expect(day?.entries).toEqual([]));
});

test('a day that cannot be read shows an error with a retry', async () => {
  const db = await startWith({});
  const read = db.getAllAsync;
  db.getAllAsync = async () => {
    throw new Error('disk');
  };
  await render(app());
  const retry = await screen.findByRole('button', { name: 'Try again' });
  db.getAllAsync = read;
  await userEvent.press(retry);
  expect(await screen.findByText('App content')).toBeOnTheScreen();
  await waitFor(() => expect(day).toEqual({ entries: [], unreadable: 0 }));
});
