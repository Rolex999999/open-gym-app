import { burnedOn, msBetween, stepCalories, workoutCalories } from '../calories';
import { EXERCISES } from '../exerciseList';
import type { Exercise } from '../exercises';
import { findRecords } from '../records';
import {
  countSets,
  finishWorkout,
  isWorkout,
  muscleShares,
  newSet,
  previousFor,
  previousSets,
  templateOf,
  tickSet,
  volumeOf,
  type Workout,
  type WorkoutSet,
} from '../workout';

const HOUR = 3_600_000;
const START = Date.UTC(2026, 11, 28, 10);
const byId = new Map<string, Exercise>(EXERCISES.map((e) => [e.id, e]));
const BENCH = 'bench-press-barbell';
const set = (kg: number | null, reps: number | null, more: Partial<WorkoutSet> = {}): WorkoutSet => ({
  ...newSet(),
  kg,
  reps,
  done: true,
  ...more,
});
const workout = (sets: WorkoutSet[], exerciseId = BENCH, startedAt = START): Workout => ({
  title: '',
  startedAt,
  endedAt: startedAt + HOUR,
  exercises: [{ exerciseId, restSeconds: 90, note: '', sets }],
});

test('volume and sets count ticked sets without warm-ups', () => {
  const w = workout([set(40, 10, { type: 'warmup' }), set(80, 8), set(80, 5, { done: false }), set(60, 10, { type: 'drop' })]);
  expect(volumeOf(w)).toBe(80 * 8 + 60 * 10);
  expect(countSets(w)).toBe(2);
});

test('body-weight sets count, but add no volume', () => {
  const w = workout([set(null, 12)], 'pull-up');
  expect(volumeOf(w)).toBe(0);
  expect(countSets(w)).toBe(1);
});

test('helping muscles count half', () => {
  const shares = muscleShares(workout([set(80, 8), set(80, 8)]), byId);
  expect(shares.get('chest')).toBe(1);
  expect(shares.get('triceps')).toBe(0.5);
  expect(shares.has('quads')).toBe(false);
  expect(muscleShares(workout([set(80, 8, { done: false })]), byId).size).toBe(0);
});

test('previous sets come from the newest workout with ticked sets of that exercise', () => {
  const older = workout([set(70, 8)], BENCH, START - 3 * HOUR);
  const newer = workout([set(75, 8), set(75, 6, { done: false })], BENCH, START);
  expect(previousSets(BENCH, [older, newer]).map(({ kg }) => kg)).toEqual([75]);
  expect(previousSets('squat', [older, newer])).toEqual([]);
});

describe('finishing', () => {
  test('keeps only ticked sets and exercises that still have some', () => {
    const w = { ...workout([set(80, 8), set(null, null, { done: false })]), endedAt: null };
    w.exercises.push({ exerciseId: 'squat', restSeconds: null, note: '', sets: [newSet()] });
    const done = finishWorkout(w, START + HOUR, byId);
    expect(done?.exercises).toHaveLength(1);
    expect(done?.exercises[0].sets).toHaveLength(1);
    expect(done?.endedAt).toBe(START + HOUR);
  });
  test('gives nothing without ticked sets, and never ends before it began', () => {
    expect(finishWorkout(workout([newSet()]), START + HOUR, byId)).toBeNull();
    expect(finishWorkout(workout([set(80, 8)]), START - HOUR, byId)?.endedAt).toBe(START);
  });
});

test('refuses damaged workouts', () => {
  const good = workout([set(80, 8)]);
  expect(isWorkout(JSON.parse(JSON.stringify(good)))).toBe(true);
  expect(isWorkout({ ...good, startedAt: 'now' })).toBe(false);
  expect(isWorkout({ ...good, endedAt: START - 1 })).toBe(false);
  expect(isWorkout(workout([set(-5, 8)]))).toBe(false);
  expect(isWorkout(workout([set(80, 8.5)]))).toBe(false);
  expect(isWorkout(workout([set(80, 8, { type: 'x' as 'drop' })]))).toBe(false);
  expect(isWorkout({ ...good, exercises: [null] })).toBe(false);
});

describe('records', () => {
  const earlier = [workout([set(80, 8)], BENCH, START - 24 * HOUR)];
  const kinds = (sets: WorkoutSet[], before = earlier, id = BENCH) =>
    findRecords(workout(sets, id), before, byId).map(({ kind, value }) => [kind, value]);

  test('the first time sets no record', () => {
    expect(kinds([set(100, 5)], [])).toEqual([]);
  });
  test('heaviest weight, best one-rep max and best set', () => {
    expect(kinds([set(85, 8)])).toEqual([
      ['weight', 85],
      ['oneRepMax', 85 * (1 + 8 / 30)],
      ['setVolume', 680],
    ]);
    expect(kinds([set(82.5, 3)])).toEqual([['weight', 82.5]]);
  });
  test('the same again, warm-ups and sets without a tick are no records', () => {
    expect(kinds([set(80, 8)])).toEqual([]);
    expect(kinds([set(120, 5, { type: 'warmup' }), set(120, 5, { done: false })])).toEqual([]);
  });
  test('one rep is the one-rep max itself, and long sets do not guess one', () => {
    expect(kinds([set(102, 1)])).toContainEqual(['oneRepMax', 102]);
    expect(kinds([set(75, 20)]).map(([kind]) => kind)).toEqual(['setVolume']);
  });
  test('most reps, longest time and farthest distance', () => {
    expect(kinds([set(null, 12)], [workout([set(null, 10)], 'pull-up', 0)], 'pull-up')).toEqual([['reps', 12]]);
    const plank = (seconds: number, at: number) => workout([set(null, null, { seconds })], 'plank', at);
    expect(findRecords(plank(90, START), [plank(60, 0)], byId)).toMatchObject([{ kind: 'time', value: 90 }]);
    const run = (meters: number, at: number) => workout([set(null, null, { meters, seconds: 600 })], 'running', at);
    expect(findRecords(run(2000, START), [run(1500, 0)], byId)).toMatchObject([{ kind: 'distance', value: 2000 }]);
  });
});

describe('calories burned', () => {
  test('a workout, above rest', () => {
    expect(workoutCalories(80, HOUR)).toBe(200);
    expect(workoutCalories(80, 9 * HOUR)).toBe(800);
    expect(workoutCalories(80, -5)).toBe(0);
  });
  test('steps, above rest', () => {
    expect(Math.round(stepCalories(10_000, 80, 175))).toBe(291);
  });
  test('the day so far, and a whole earlier day', () => {
    const input = { restingPerDay: 1800, kg: 80, heightCm: 175, steps: 10_000, workoutMs: [HOUR] };
    expect(burnedOn({ ...input, shareOfDay: 0.5 })).toEqual({ rest: 900, steps: 291, workouts: 200, total: 1391 });
    expect(burnedOn({ ...input, shareOfDay: 1, steps: null, workoutMs: [] })).toEqual({
      rest: 1800, steps: null, workouts: 0, total: 1800,
    });
  });
});

describe('ticking a set', () => {
  const last = set(80, 8);
  test('takes last time for empty fields, and keeps typed ones', () => {
    expect(tickSet(newSet(), last, 'weightReps')).toMatchObject({ kg: 80, reps: 8, done: true });
    expect(tickSet({ ...newSet(), kg: 85 }, last, 'weightReps')).toMatchObject({ kg: 85, reps: 8 });
  });
  test('needs something to count', () => {
    expect(tickSet(newSet(), null, 'weightReps')).toBeNull();
    expect(tickSet({ ...newSet(), kg: 85 }, null, 'weightReps')).toBeNull();
    expect(tickSet({ ...newSet(), reps: 0 }, null, 'reps')).toBeNull();
    expect(tickSet({ ...newSet(), seconds: 600 }, null, 'distanceTime')).toMatchObject({ done: true, meters: null });
  });
  test('never mixes warm-ups with other sets', () => {
    const before = [set(40, 10, { type: 'warmup' }), set(80, 8), set(82.5, 6)];
    const now = [newSet(), newSet(), newSet()];
    expect(now.map((_, i) => previousFor(now, i, before)?.kg)).toEqual([80, 82.5, undefined]);
    expect(previousFor([{ ...newSet(), type: 'warmup' }], 0, before)?.kg).toBe(40);
  });
  test('a template has the same sets without numbers', () => {
    const [e] = templateOf(workout([set(40, 10, { type: 'warmup' })]).exercises);
    expect(e.sets).toEqual([{ ...newSet(), type: 'warmup' }]);
  });
});

test('a ticked set that was emptied afterwards does not count when finishing', () => {
  const w: Workout = {
    title: '',
    startedAt: START,
    endedAt: null,
    exercises: [{ exerciseId: BENCH, restSeconds: 90, note: '', sets: [set(80, null), set(80, 8), set(null, 5)] }],
  };
  expect(finishWorkout(w, START + HOUR, byId)?.exercises[0].sets).toEqual([set(80, 8), set(null, 5)]);
});

test('a workout across midnight counts from midnight, and never more than 4 hours', () => {
  const midnight = START;
  expect(msBetween(midnight, midnight + 24 * HOUR, START - HOUR / 2, START + HOUR / 2)).toBe(HOUR / 2);
  // The day before gets the rest.
  expect(msBetween(midnight - 24 * HOUR, midnight, START - HOUR / 2, START + HOUR / 2)).toBe(HOUR / 2);
  expect(msBetween(midnight, midnight + 24 * HOUR, START + HOUR, START + 2 * HOUR)).toBe(HOUR);
  expect(msBetween(midnight, midnight + 24 * HOUR, START - 2 * HOUR, START - HOUR)).toBe(0);
  // Forgotten: it began 3 hours before midnight, so only 1 hour of the 4 is today.
  expect(msBetween(midnight, midnight + 24 * HOUR, START - 3 * HOUR, START + 9 * HOUR)).toBe(HOUR);
});
