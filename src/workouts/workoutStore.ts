import { toDateString } from '@/nutrition/profile';
import type { Db } from '@/storage/db';
import { getSetting, setSetting } from '@/storage/settings';

import { isExercise, type Exercise } from './exercises';
import {
  isWorkout,
  isWorkoutExercises,
  type FinishedWorkout,
  type Workout,
  type WorkoutExercise,
} from './workout';

export type SavedWorkout = FinishedWorkout & {
  id: number;
  /** The day it began. */
  date: string;
};
export type Routine = { id: number; name: string; exercises: WorkoutExercise[] };
export type Rest = {
  /** Milliseconds. An end time stays right while the app is closed. */
  endsAt: number;
  /** How long it was at the start, for the bar. */
  seconds: number;
  exerciseId: string;
};
export type Active = { workout: Workout; rest: Rest | null };

export const ACTIVE_WORKOUT = 'activeWorkout';

const isRest = (value: unknown): value is Rest => {
  if (typeof value !== 'object' || value === null) return false;
  const r = value as Record<keyof Rest, unknown>;
  return typeof r.endsAt === 'number' && typeof r.seconds === 'number' && typeof r.exerciseId === 'string';
};
const isActive = (value: unknown): value is Active => {
  if (typeof value !== 'object' || value === null) return false;
  const a = value as Record<keyof Active, unknown>;
  return isWorkout(a.workout) && (a.rest === null || isRest(a.rest));
};

function parse(json: string): unknown {
  try {
    return JSON.parse(json);
  } catch {
    return null;
  }
}

export const loadActive = (db: Db): Promise<Active | null> =>
  getSetting<Active | null>(db, ACTIVE_WORKOUT, isActive, null);

export const saveActive = (db: Db, active: Active | null) => setSetting(db, ACTIVE_WORKOUT, active);

/** Newest workouts first, routines and own exercises in the order they were made. */
export async function loadWorkouts(
  db: Db,
): Promise<{ workouts: SavedWorkout[]; routines: Routine[]; own: Exercise[] }> {
  const workouts = await db.getAllAsync<Omit<SavedWorkout, 'exercises'> & { exercises: string }>(
    `SELECT id, date, title, started_at AS startedAt, ended_at AS endedAt, exercises
     FROM workouts ORDER BY started_at DESC, id DESC`,
  );
  const routines = await db.getAllAsync<{ id: number; name: string; exercises: string }>(
    'SELECT id, name, exercises FROM routines ORDER BY id',
  );
  const own = await db.getAllAsync<{ exercise: string }>(
    'SELECT exercise FROM own_exercises ORDER BY rowid',
  );
  return {
    workouts: workouts
      .map((row) => ({ ...row, exercises: parse(row.exercises) }))
      .filter((row): row is SavedWorkout => isWorkout(row)),
    routines: routines
      .map((row) => ({ ...row, exercises: parse(row.exercises) }))
      .filter((row): row is Routine => isWorkoutExercises(row.exercises)),
    own: own.map(({ exercise }) => parse(exercise)).filter(isExercise),
  };
}

async function newId(db: Db, table: 'workouts' | 'routines'): Promise<number> {
  const row = await db.getFirstAsync<{ id: number }>(`SELECT max(id) AS id FROM ${table}`);
  return row?.id ?? 0;
}

export async function addWorkout(db: Db, w: FinishedWorkout): Promise<number> {
  let id = 0;
  // Together with ending the running one, so a workout can never be saved twice.
  await db.withExclusiveTransactionAsync(async (txn) => {
    await txn.runAsync(
      'INSERT INTO workouts (date, started_at, ended_at, title, exercises) VALUES (?, ?, ?, ?, ?)',
      toDateString(new Date(w.startedAt)),
      w.startedAt,
      w.endedAt,
      w.title,
      JSON.stringify(w.exercises),
    );
    await saveActive(txn, null);
    id = await newId(txn, 'workouts');
  });
  return id;
}

export async function changeWorkout(
  db: Db,
  id: number,
  { title, endedAt }: Pick<FinishedWorkout, 'title' | 'endedAt'>,
): Promise<void> {
  await db.runAsync('UPDATE workouts SET title = ?, ended_at = ? WHERE id = ?', title, endedAt, id);
}

export async function removeWorkout(db: Db, id: number): Promise<void> {
  await db.runAsync('DELETE FROM workouts WHERE id = ?', id);
}

/** Without an id, a new one. */
export async function saveRoutine(
  db: Db,
  id: number | null,
  { name, exercises }: Omit<Routine, 'id'>,
): Promise<number> {
  const json = JSON.stringify(exercises);
  if (id !== null) {
    await db.runAsync('UPDATE routines SET name = ?, exercises = ? WHERE id = ?', name, json, id);
    return id;
  }
  await db.runAsync('INSERT INTO routines (name, exercises) VALUES (?, ?)', name, json);
  return newId(db, 'routines');
}

export async function removeRoutine(db: Db, id: number): Promise<void> {
  await db.runAsync('DELETE FROM routines WHERE id = ?', id);
}

export async function saveOwnExercise(db: Db, exercise: Exercise): Promise<void> {
  await db.runAsync(
    `INSERT INTO own_exercises (id, exercise) VALUES (?, ?)
     ON CONFLICT(id) DO UPDATE SET exercise = excluded.exercise`,
    exercise.id,
    JSON.stringify(exercise),
  );
}
