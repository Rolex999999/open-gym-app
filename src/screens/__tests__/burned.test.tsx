import { renderRouter, screen } from 'expo-router/testing-library';

import { testStorage } from '@/test-support/expoSqliteMock';
import { testHealth } from '@/test-support/healthConnectMock';
import { openNodeDb } from '@/test-support/nodeDb';
import { man } from '@/test-support/profiles';
import { startWith } from '@/test-support/startedDb';
import { newSet } from '@/workouts/workout';
import { addWorkout } from '@/workouts/workoutStore';

jest.mock('expo-sqlite', () => jest.requireActual('@/test-support/expoSqliteMock'));

const NOON = new Date(2026, 11, 26, 12);
const HOUR = 3_600_000;
const open = (initialUrl: string) => renderRouter('src/app', { initialUrl });

async function fill(profile = man) {
  const db = await startWith({ profile });
  const exercises = [{ exerciseId: 'squat-barbell', restSeconds: 90, note: '', sets: [{ ...newSet(), kg: 100, reps: 5, done: true }] }];
  const at = NOON.getTime() - 2 * HOUR;
  await addWorkout(db, { title: '', startedAt: at, endedAt: at + HOUR, exercises });
  await addWorkout(db, { title: '', startedAt: at - 24 * HOUR, endedAt: at - 23 * HOUR, exercises });
}

beforeEach(() => {
  jest.useFakeTimers({
    now: NOON,
    doNotFake: ['queueMicrotask', 'nextTick', 'setImmediate', 'setTimeout', 'setInterval'],
  });
  testHealth.granted = true;
  testHealth.steps = { '2026-12-26': 10_000 };
});
afterEach(() => {
  testStorage.open = openNodeDb;
  jest.useRealTimers();
});

test('Today adds up rest, steps and only today’s workouts', async () => {
  await fill();
  await open('/');
  // 1,780 at rest a day, half of it until noon. 180 cm and 80 kg.
  expect(await screen.findByLabelText('At rest 890 kcal')).toBeOnTheScreen();
  expect(await screen.findByLabelText('Steps 299 kcal')).toBeOnTheScreen();
  expect(await screen.findByLabelText('Workouts 200 kcal')).toBeOnTheScreen();
  expect(await screen.findByText('1,389 kcal')).toBeOnTheScreen();
});

test('people without calorie targets do not see it', async () => {
  await fill({ ...man, needsProfessionalAdvice: true });
  await open('/');
  expect(await screen.findByText('Logged today')).toBeOnTheScreen();
  expect(screen.queryByText('Calories burned')).toBeNull();
});

test('Progress shows the last seven days of workouts', async () => {
  await fill();
  await open('/progress');
  expect(await screen.findByLabelText('Workouts 2')).toBeOnTheScreen();
  expect(await screen.findByLabelText('Volume 1,000 kg')).toBeOnTheScreen();
});
