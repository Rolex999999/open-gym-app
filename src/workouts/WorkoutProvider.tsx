import { useSQLiteContext } from 'expo-sqlite';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';

import { StorageError } from '@/storage/StorageError';

import { EXERCISES } from './exerciseList';
import type { Exercise } from './exercises';
import { cancelRestNotice, planRestNotice } from './restNotice';
import {
  DEFAULT_REST,
  finishWorkout,
  newSet,
  templateOf,
  type FinishedWorkout,
  type Workout,
  type WorkoutExercise,
} from './workout';
import {
  addWorkout,
  changeWorkout,
  loadActive,
  loadWorkouts,
  removeRoutine,
  removeWorkout,
  saveActive,
  saveOwnExercise,
  saveRoutine,
  type Active,
  type Rest,
  type Routine,
  type SavedWorkout,
} from './workoutStore';

type Saved = { workouts: SavedWorkout[]; routines: Routine[]; own: Exercise[] };

export type Draft = { id: number | null; name: string; exercises: WorkoutExercise[] };

type Workouts = Saved & {
  /** False until everything is read. */
  ready: boolean;
  /** Own exercises first. */
  exercises: readonly Exercise[];
  byId: ReadonlyMap<string, Exercise>;
  running: Workout | null;
  rest: Rest | null;
  /** The routine being made or changed. Kept here while its exercises are picked on another page. */
  draft: Draft | null;
  setDraft(draft: Draft | null): void;
  /** The running workout could not be written to the phone. */
  saveFailed: boolean;
  /** Does nothing while a workout runs. */
  start(from?: { title: string; exercises: readonly WorkoutExercise[] }): void;
  change(next: (old: Workout) => Workout): void;
  addExercises(ids: readonly string[]): void;
  startRest(seconds: number, exerciseId: string): void;
  /** Ends the rest when nothing is left of it. */
  moveRest(seconds: number): void;
  endRest(): void;
  discard(): void;
  /** Gives the id of the saved workout, or null without any ticked set. Rejects when it cannot be saved. */
  finish(): Promise<number | null>;
  changeSaved(id: number, to: Pick<FinishedWorkout, 'title' | 'endedAt'>): Promise<void>;
  removeSaved(id: number): Promise<void>;
  saveRoutine(id: number | null, routine: Omit<Routine, 'id'>): Promise<number>;
  removeRoutine(id: number): Promise<void>;
  saveOwnExercise(exercise: Exercise): Promise<void>;
};

const WorkoutContext = createContext<Workouts | null>(null);

export const newExercise = (exerciseId: string): WorkoutExercise => ({
  exerciseId,
  restSeconds: DEFAULT_REST,
  note: '',
  sets: [newSet()],
});

export function WorkoutProvider({ children }: { children: ReactNode }) {
  const db = useSQLiteContext();
  const [saved, setSaved] = useState<Saved | null>(null);
  const [active, setActive] = useState<Active | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  /** The newest state, also between two taps in one frame. */
  const latest = useRef<Active | null>(null);
  /** Writes happen one after another, so an older one can never win. */
  const writing = useRef<Promise<unknown>>(Promise.resolve());

  /** The second half of a double tap gets the same answer. */
  const finishing = useRef<Promise<number | null> | null>(null);

  useEffect(() => {
    if (saved || error) return;
    Promise.all([loadWorkouts(db), loadActive(db)]).then(([all, found]) => {
      latest.current = found;
      setActive(found);
      setSaved(all);
    }, setError);
  }, [db, saved, error]);

  if (error) return <StorageError error={error} onRetry={() => setError(null)} />;

  const write = <T,>(work: () => Promise<T>): Promise<T> => {
    const next = writing.current.then(work);
    writing.current = next.catch(() => {});
    return next;
  };

  const show = (next: Active | null) => {
    latest.current = next;
    setActive(next);
  };

  const update = (next: Active | null) => {
    show(next);
    write(() => saveActive(db, next)).then(
      () => setSaveFailed(false),
      () => setSaveFailed(true),
    );
  };

  const reload = async () => setSaved(await loadWorkouts(db));
  const byId = new Map([...EXERCISES, ...(saved?.own ?? [])].map((e) => [e.id, e]));

  /** Null as well while a finished workout is being saved: a late change would bring it back. */
  const changeable = () => (finishing.current ? null : latest.current);

  const setRest = (rest: Rest | null) => {
    const now = changeable();
    if (!now) return;
    update({ ...now, rest });
    void (rest
      ? planRestNotice(rest.endsAt, byId.get(rest.exerciseId)?.name ?? '')
      : cancelRestNotice());
  };

  const change: Workouts['change'] = (next) => {
    const now = changeable();
    if (now) update({ ...now, workout: next(now.workout) });
  };

  const finish = async (): Promise<number | null> => {
    const now = latest.current;
    const workout = now && finishWorkout(now.workout, Date.now(), byId);
    if (!workout) return null;
    const id = await write(() => addWorkout(db, workout));
    show(null);
    void cancelRestNotice();
    // It is saved. If only reading fails, everything is read again, with its own error page.
    await reload().catch(() => setSaved(null));
    return id;
  };

  const state: Workouts = {
    ...(saved ?? { workouts: [], routines: [], own: [] }),
    ready: saved !== null,
    exercises: [...(saved?.own ?? []), ...EXERCISES],
    byId,
    running: active?.workout ?? null,
    rest: active?.rest ?? null,
    draft,
    setDraft,
    saveFailed,
    start: (from) => {
      if (!saved || latest.current) return;
      update({
        workout: {
          title: from?.title ?? '',
          startedAt: Date.now(),
          endedAt: null,
          exercises: templateOf(from?.exercises ?? []),
        },
        rest: null,
      });
    },
    change,
    addExercises: (ids) =>
      change((old) => ({ ...old, exercises: [...old.exercises, ...ids.map(newExercise)] })),
    startRest: (seconds, exerciseId) =>
      setRest({ endsAt: Date.now() + seconds * 1000, seconds, exerciseId }),
    moveRest: (seconds) => {
      const rest = latest.current?.rest;
      if (!rest) return;
      const endsAt = rest.endsAt + seconds * 1000;
      const left = Math.ceil((endsAt - Date.now()) / 1000);
      setRest(left <= 0 ? null : { ...rest, endsAt, seconds: Math.max(rest.seconds, left) });
    },
    endRest: () => setRest(null),
    discard: () => {
      if (finishing.current) return;
      if (latest.current) update(null);
      void cancelRestNotice();
    },
    finish: () => {
      finishing.current ??= finish().finally(() => {
        finishing.current = null;
      });
      return finishing.current;
    },
    changeSaved: async (id, to) => {
      await changeWorkout(db, id, to);
      await reload();
    },
    removeSaved: async (id) => {
      await removeWorkout(db, id);
      await reload();
    },
    saveRoutine: async (id, routine) => {
      const kept = await saveRoutine(db, id, { ...routine, exercises: templateOf(routine.exercises) });
      await reload();
      return kept;
    },
    removeRoutine: async (id) => {
      await removeRoutine(db, id);
      await reload();
    },
    saveOwnExercise: async (exercise) => {
      await saveOwnExercise(db, exercise);
      await reload();
    },
  };

  return <WorkoutContext.Provider value={state}>{children}</WorkoutContext.Provider>;
}

export function useWorkouts(): Workouts {
  const state = useContext(WorkoutContext);
  if (!state) throw new Error('useWorkouts must be used within a <WorkoutProvider>');
  return state;
}
