import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { SQLiteProvider, testStorage } from '@/test-support/expoSqliteMock';
import { openNodeDb, type NodeDb } from '@/test-support/nodeDb';
import { testNotices } from '@/test-support/notificationsMock';
import { startWith } from '@/test-support/startedDb';

import { newSet } from '../workout';
import { useWorkouts, WorkoutProvider } from '../WorkoutProvider';
import { loadActive } from '../workoutStore';

jest.mock('expo-sqlite', () => jest.requireActual('@/test-support/expoSqliteMock'));

const wrapper = ({ children }: { children: ReactNode }) => (
  <SQLiteProvider>
    <WorkoutProvider>{children}</WorkoutProvider>
  </SQLiteProvider>
);
let db: NodeDb;
beforeEach(async () => {
  db = await startWith({});
});
afterEach(() => {
  testStorage.open = openNodeDb;
});

async function open() {
  const hook = await renderHook(useWorkouts, { wrapper });
  await waitFor(() => expect(hook.result.current?.ready).toBe(true));
  return hook.result;
}
type Opened = Awaited<ReturnType<typeof open>>;
const doSet = (it: Opened) =>
  act(() =>
    it.current.change((w) => ({
      ...w,
      exercises: w.exercises.map((e) => ({ ...e, sets: [{ ...newSet(), kg: 80, reps: 8, done: true }] })),
    })),
  );

test('a running workout and its rest are still there after the app was closed', async () => {
  const first = await open();
  await act(() => first.current.start());
  await act(() => first.current.addExercises(['squat', 'plank']));
  await act(() => first.current.startRest(90, 'squat'));
  await waitFor(async () => expect((await loadActive(db))?.rest).not.toBeNull());
  const again = await open();
  expect(again.current.running?.exercises.map(({ exerciseId }) => exerciseId)).toEqual(['squat', 'plank']);
  expect(again.current.rest).toEqual(first.current.rest);
});

test('finishing twice at once saves one workout', async () => {
  const it = await open();
  await act(() => it.current.start());
  await act(() => it.current.addExercises(['squat']));
  await doSet(it);
  await act(async () => {
    await Promise.all([it.current.finish(), it.current.finish()]);
  });
  expect(it.current.workouts).toHaveLength(1);
  expect(it.current.running).toBeNull();
  expect(await loadActive(db)).toBeNull();
});

test('finishing without a ticked set saves nothing and keeps the workout', async () => {
  const it = await open();
  await act(() => it.current.start());
  await act(() => it.current.addExercises(['squat']));
  await act(async () => expect(await it.current.finish()).toBeNull());
  expect(it.current.running).not.toBeNull();
  expect(it.current.workouts).toEqual([]);
});

test('starting does not replace a running workout', async () => {
  const it = await open();
  await act(() => it.current.start({ title: 'A', exercises: [] }));
  await act(() => it.current.start({ title: 'B', exercises: [] }));
  expect(it.current.running?.title).toBe('A');
});

test('plans one notice for the end of the rest, moves it, and removes it', async () => {
  const it = await open();
  await act(() => it.current.start());
  await act(() => it.current.startRest(90, 'squat-barbell'));
  await waitFor(() => expect(testNotices.planned.get('rest')?.at).toBe(it.current.rest?.endsAt));
  const before = it.current.rest!.endsAt;
  await act(() => it.current.moveRest(15));
  await waitFor(() => expect(testNotices.planned.get('rest')?.at).toBe(before + 15_000));
  await act(() => it.current.moveRest(-200));
  expect(it.current.rest).toBeNull();
  await waitFor(() => expect(testNotices.planned.size).toBe(0));
});

test('the timer works without permission for notices', async () => {
  testNotices.granted = false;
  const it = await open();
  await act(() => it.current.start());
  await act(() => it.current.startRest(90, 'squat-barbell'));
  await waitFor(() => expect(testNotices.asked).toBe(1));
  expect(it.current.rest).not.toBeNull();
  expect(testNotices.planned.size).toBe(0);
});

test('a change while the finished workout is being saved does not bring it back', async () => {
  const it = await open();
  await act(() => it.current.start());
  await act(() => it.current.addExercises(['squat-barbell']));
  await doSet(it);
  await act(async () => {
    const saving = it.current.finish();
    it.current.change((w) => ({ ...w, title: 'Late' }));
    it.current.startRest(90, 'squat-barbell');
    await saving;
  });
  await waitFor(async () => expect(await loadActive(db)).toBeNull());
  expect(it.current.running).toBeNull();
  expect(testNotices.planned.size).toBe(0);
});
