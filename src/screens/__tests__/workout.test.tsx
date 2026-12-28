import { act, fireEvent, waitFor } from '@testing-library/react-native';
import { renderRouter, screen } from 'expo-router/testing-library';

import { testStorage } from '@/test-support/expoSqliteMock';
import { openNodeDb, type NodeDb } from '@/test-support/nodeDb';
import { man } from '@/test-support/profiles';
import { startWith } from '@/test-support/startedDb';
import { press, type } from '@/test-support/ui';
import { newSet } from '@/workouts/workout';
import { addWorkout, loadWorkouts } from '@/workouts/workoutStore';

jest.mock('expo-sqlite', () => jest.requireActual('@/test-support/expoSqliteMock'));

const BENCH = 'bench-press-barbell';
let db: NodeDb;
const open = (initialUrl: string) => renderRouter('src/app', { initialUrl });
const shows = async (text: string | RegExp) => expect((await screen.findAllByText(text)).length).toBeGreaterThan(0);
const tick = async (name: string) => fireEvent.press(await screen.findByRole('checkbox', { name }));
const lastTime = (kg: number, reps: number) =>
  addWorkout(db, {
    title: 'Push day',
    startedAt: new Date(2026, 11, 20, 10).getTime(),
    endedAt: new Date(2026, 11, 20, 11).getTime(),
    exercises: [{ exerciseId: BENCH, restSeconds: 90, note: '', sets: [{ ...newSet(), kg, reps, done: true }] }],
  });

beforeEach(async () => {
  db = await startWith({ profile: man });
});
afterEach(() => {
  testStorage.open = openNodeDb;
});

async function startWithBench() {
  await open('/workout');
  await press('Start empty workout');
  await press('Add exercise');
  await type('Search exercises', 'bench barbell');
  await tick('Bench Press (Barbell), Chest');
  await press('Add 1 exercise');
}

test('a whole workout: pick, type, tick, rest, finish', async () => {
  await startWithBench();
  await type('kg, set 1', '80');
  await type('Reps, set 1', '8');
  await tick('Set 1 done');
  await shows('640 kg');
  expect(await screen.findByLabelText(/^Rest 1:/)).toBeOnTheScreen();
  await press('Skip');
  await waitFor(() => expect(screen.queryByLabelText(/^Rest 1:/)).toBeNull());
  await press('Finish');
  await shows('Workout done');
  const { workouts } = await loadWorkouts(db);
  expect(workouts).toHaveLength(1);
  expect(workouts[0].exercises[0].sets).toMatchObject([{ kg: 80, reps: 8, done: true }]);
});

test('an empty set takes the numbers of last time, and a heavier one is a record', async () => {
  await lastTime(80, 8);
  await startWithBench();
  await shows('80 kg × 8');
  await tick('Set 1 done');
  await shows('640 kg');
  expect(screen.queryByText(/Heaviest weight/)).toBeNull();
  await type('kg, set 1', '82.5');
  await shows('Heaviest weight: 82.5 kg');
});

test('a set without numbers is not ticked, and finishing asks for one', async () => {
  await startWithBench();
  await tick('Set 1 done');
  expect(await screen.findByRole('checkbox', { name: 'Set 1 done' })).not.toBeChecked();
  await press('Finish');
  await shows('Tick at least one set before you finish.');
  expect((await loadWorkouts(db)).workouts).toEqual([]);
});

test('open sets are left out only after asking', async () => {
  await lastTime(80, 8);
  await startWithBench();
  await tick('Set 1 done');
  await press('Add set');
  await press('Finish');
  await shows('1 set is not ticked and will be left out.');
  await press('Finish workout');
  await shows('Workout done');
  expect((await loadWorkouts(db)).workouts[0].exercises[0].sets).toHaveLength(1);
});

test('discarding asks first and saves nothing', async () => {
  await startWithBench();
  await press('Discard workout');
  await shows('Throw away this workout? This cannot be undone.');
  await press('Keep going');
  await shows('Bench Press (Barbell)');
  await press('Discard workout');
  await act(async () => fireEvent.press(screen.getAllByRole('button', { name: 'Discard workout' })[0]));
  await screen.findByRole('button', { name: 'Start empty workout' });
  expect((await loadWorkouts(db)).workouts).toEqual([]);
});

test('make a routine and start it', async () => {
  await open('/workout');
  await press('New routine');
  await type('Name', 'Legs');
  await press('Add exercise');
  await type('Search exercises', 'squat barbell');
  await tick('Squat (Barbell), Front thighs');
  await press('Add 1 exercise');
  await press('One set more');
  await shows('2 sets');
  await press('Save');
  await press('Start Legs');
  expect(await screen.findByRole('checkbox', { name: 'Set 2 done' })).toBeOnTheScreen();
});

test('correct the duration of a forgotten workout', async () => {
  const id = await lastTime(80, 8);
  await open(`/workout/saved?id=${id}`);
  await press('Change name or duration');
  await type('Duration in minutes', '45');
  await press('Save');
  await shows('45 min');
  await shows('150 kcal');
});

test('people without calorie targets see no calories', async () => {
  db = await startWith({ profile: { ...man, needsProfessionalAdvice: true } });
  const id = await lastTime(80, 8);
  await open(`/workout/saved?id=${id}`);
  await shows('Duration');
  expect(screen.queryByText(/kcal/)).toBeNull();
});

test('create an own exercise and find it', async () => {
  await open('/workout/pick?to=look');
  await press('Create your own exercise');
  await press('Save');
  await shows('Choose a muscle.');
  await type('Name', 'Rope Climb');
  await press('Lats', 'radio');
  await press('Save');
  await type('Search exercises', 'rope climb');
  await press('Rope Climb, Lats');
  await shows('Your records show here after your first workout with this exercise.');
});

test('a time is typed digit by digit, also with more than 59 seconds on the way', async () => {
  await open('/workout');
  await press('Start empty workout');
  await press('Add exercise');
  await type('Search exercises', 'plank');
  await tick('Plank, Abs');
  await press('Add 1 exercise');
  const field = await screen.findByLabelText('Time, set 1');
  // Every digit is added to what the field shows, as on a phone.
  for (const [digit, shown] of [['7', '0:07'], ['3', '0:73'], ['0', '7:30']]) {
    await act(async () => fireEvent.changeText(field, `${field.props.value}${digit}`));
    expect(field.props.value).toBe(shown);
  }
  await act(async () => fireEvent.changeText(field, '7:3'));
  expect(field.props.value).toBe('0:73');
  await act(async () => fireEvent(field, 'blur'));
  expect(field.props.value).toBe('1:13');
});

async function startWithTwo() {
  await startWithBench();
  await press('Add exercise');
  await type('Search exercises', 'squat barbell');
  await tick('Squat (Barbell), Front thighs');
  await press('Add 1 exercise');
}
const order = () =>
  screen.getAllByRole('button', { name: /^About / }).map((b) => b.props.accessibilityLabel);

test('the menu stays with its exercise when it moves', async () => {
  await startWithTwo();
  await press('Change Bench Press (Barbell)');
  await press('Move down');
  expect(order()).toEqual(['About Squat (Barbell)', 'About Bench Press (Barbell)']);
  await press('Move down');
  expect(order()).toEqual(['About Squat (Barbell)', 'About Bench Press (Barbell)']);
});

test('removing an exercise with ticked sets asks first, and closes its menu', async () => {
  await startWithTwo();
  await type('Reps, set 1', '8').catch(() => {});
  await act(async () => fireEvent.changeText(screen.getAllByLabelText('Reps, set 1')[0], '8'));
  await act(async () => fireEvent.press(screen.getAllByRole('checkbox', { name: 'Set 1 done' })[0]));
  await press('Change Bench Press (Barbell)');
  await press('Remove exercise');
  await shows('Remove this exercise and its ticked sets?');
  await press('Keep it');
  expect(order()).toHaveLength(2);
  await press('Remove exercise');
  await press('Remove exercise');
  expect(order()).toEqual(['About Squat (Barbell)']);
  expect(screen.queryByRole('button', { name: 'Move up' })).toBeNull();
});
