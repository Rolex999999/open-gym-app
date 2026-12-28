import { migrate } from '@/storage/migrations';
import { openNodeDb } from '@/test-support/nodeDb';

import { newSet } from '../workout';
import {
  addWorkout, changeWorkout, loadActive, loadWorkouts, removeRoutine, removeWorkout, saveActive, saveOwnExercise, saveRoutine,
} from '../workoutStore';

const exercises = [{ exerciseId: 'squat', restSeconds: 90, note: '', sets: [{ ...newSet(), reps: 5, done: true }] }];
const AT = new Date(2026, 11, 28, 23, 30).getTime();
const open = async () => {
  const db = openNodeDb();
  await migrate(db);
  return db;
};

test('keeps workouts on the day they began, newest first', async () => {
  const db = await open();
  const id = await addWorkout(db, { title: 'Legs', startedAt: AT, endedAt: AT + 3_600_000, exercises });
  await addWorkout(db, { title: '', startedAt: AT - 86_400_000, endedAt: AT - 86_000_000, exercises });
  const { workouts } = await loadWorkouts(db);
  expect(workouts.map(({ date }) => date)).toEqual(['2026-12-28', '2026-12-27']);
  expect(workouts[0]).toEqual({ id, date: '2026-12-28', title: 'Legs', startedAt: AT, endedAt: AT + 3_600_000, exercises });
  await changeWorkout(db, id, { title: 'Leg day', endedAt: AT + 60_000 });
  expect((await loadWorkouts(db)).workouts[0]).toMatchObject({ title: 'Leg day', endedAt: AT + 60_000 });
  await removeWorkout(db, id);
  expect((await loadWorkouts(db)).workouts).toHaveLength(1);
});

test('leaves out damaged rows', async () => {
  const db = await open();
  await addWorkout(db, { title: '', startedAt: 1, endedAt: 2, exercises });
  await db.runAsync("UPDATE workouts SET exercises = 'broken'");
  await db.runAsync("INSERT INTO own_exercises (id, exercise) VALUES ('x', '{}')");
  await db.runAsync("INSERT INTO routines (name, exercises) VALUES ('x', '5')");
  expect(await loadWorkouts(db)).toEqual({ workouts: [], routines: [], own: [] });
});

test('saves, changes and removes routines and own exercises', async () => {
  const db = await open();
  const id = await saveRoutine(db, null, { name: 'A', exercises });
  await saveRoutine(db, id, { name: 'B', exercises: [] });
  expect((await loadWorkouts(db)).routines).toEqual([{ id, name: 'B', exercises: [] }]);
  await removeRoutine(db, id);
  const own = { id: 'own-1', name: 'X', muscle: 'abs', also: [], equipment: 'other', kind: 'reps' } as const;
  await saveOwnExercise(db, own);
  await saveOwnExercise(db, { ...own, name: 'Y' });
  expect(await loadWorkouts(db)).toEqual({ workouts: [], routines: [], own: [{ ...own, name: 'Y' }] });
});

test('keeps the running workout and its rest until it is cleared', async () => {
  const db = await open();
  expect(await loadActive(db)).toBeNull();
  const active = {
    workout: { title: '', startedAt: AT, endedAt: null, exercises },
    rest: { endsAt: AT + 90_000, seconds: 90, exerciseId: 'squat' },
  };
  await saveActive(db, active);
  expect(await loadActive(db)).toEqual(active);
  await saveActive(db, null);
  expect(await loadActive(db)).toBeNull();
});
