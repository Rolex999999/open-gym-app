import type { Exercise, Kind, Muscle } from './exercises';

export const SET_TYPES = ['normal', 'warmup', 'drop', 'failure'] as const;
export type SetType = (typeof SET_TYPES)[number];

/** Empty fields are null. The kind of exercise decides which ones are used. */
export type WorkoutSet = {
  type: SetType;
  kg: number | null;
  reps: number | null;
  seconds: number | null;
  meters: number | null;
  /** Ticked. Only these sets count. */
  done: boolean;
};

export type WorkoutExercise = {
  exerciseId: string;
  /** Null when the timer is off for this exercise. */
  restSeconds: number | null;
  note: string;
  sets: WorkoutSet[];
};

export type Workout = {
  /** Empty for a workout without a name. */
  title: string;
  /** Milliseconds, as from Date.now(). */
  startedAt: number;
  /** Null while it runs. */
  endedAt: number | null;
  exercises: WorkoutExercise[];
};
export type FinishedWorkout = Workout & { endedAt: number };

export const DEFAULT_REST = 90;
export const LIMITS = {
  kg: 1000,
  reps: 1000,
  seconds: 24 * 3600,
  meters: 1_000_000,
  rest: 3600,
  text: 500,
  exercises: 100,
  sets: 100,
} as const;

export const newSet = (): WorkoutSet => ({
  type: 'normal',
  kg: null,
  reps: null,
  seconds: null,
  meters: null,
  done: false,
});

const isAmount = (value: unknown, max: number): value is number =>
  typeof value === 'number' && value >= 0 && value <= max;
const isWhole = (value: unknown, max: number) => isAmount(value, max) && Number.isInteger(value);
const isShortText = (value: unknown) => typeof value === 'string' && value.length <= LIMITS.text;

function isSet(value: unknown): value is WorkoutSet {
  if (typeof value !== 'object' || value === null) return false;
  const s = value as Record<keyof WorkoutSet, unknown>;
  return (
    SET_TYPES.includes(s.type as SetType) &&
    (s.kg === null || isAmount(s.kg, LIMITS.kg)) &&
    (s.reps === null || isWhole(s.reps, LIMITS.reps)) &&
    (s.seconds === null || isWhole(s.seconds, LIMITS.seconds)) &&
    (s.meters === null || isAmount(s.meters, LIMITS.meters)) &&
    typeof s.done === 'boolean'
  );
}

export function isWorkoutExercises(value: unknown): value is WorkoutExercise[] {
  return (
    Array.isArray(value) &&
    value.length <= LIMITS.exercises &&
    value.every(
      (e) =>
        typeof e === 'object' &&
        e !== null &&
        typeof e.exerciseId === 'string' &&
        (e.restSeconds === null || isWhole(e.restSeconds, LIMITS.rest)) &&
        isShortText(e.note) &&
        Array.isArray(e.sets) &&
        e.sets.length <= LIMITS.sets &&
        e.sets.every(isSet),
    )
  );
}

export function isWorkout(value: unknown): value is Workout {
  if (typeof value !== 'object' || value === null) return false;
  const w = value as Record<keyof Workout, unknown>;
  return (
    isShortText(w.title) &&
    isAmount(w.startedAt, Number.MAX_SAFE_INTEGER) &&
    (w.endedAt === null ||
      (isAmount(w.endedAt, Number.MAX_SAFE_INTEGER) && w.endedAt >= w.startedAt)) &&
    isWorkoutExercises(w.exercises)
  );
}

/** Warm-ups prepare for the work, so they never count. */
export const counts = ({ done, type }: WorkoutSet) => done && type !== 'warmup';

const countedSets = ({ exercises }: Workout) => exercises.flatMap(({ sets }) => sets.filter(counts));

export const countSets = (workout: Workout): number => countedSets(workout).length;

/** In kg. */
export const volumeOf = (workout: Workout): number =>
  countedSets(workout).reduce((sum, { kg, reps }) => sum + (kg ?? 0) * (reps ?? 0), 0);

/** How much each muscle worked, from 0 to 1 for the one that worked most. */
export function muscleShares(
  workout: Workout,
  exercises: ReadonlyMap<string, Exercise>,
): Map<Muscle, number> {
  const points = new Map<Muscle, number>();
  const add = (muscle: Muscle, amount: number) =>
    points.set(muscle, (points.get(muscle) ?? 0) + amount);
  for (const { exerciseId, sets } of workout.exercises) {
    const exercise = exercises.get(exerciseId);
    const done = sets.filter(counts).length;
    if (!exercise || done === 0) continue;
    add(exercise.muscle, done);
    exercise.also.forEach((muscle) => add(muscle, done / 2));
  }
  const most = Math.max(...points.values());
  return new Map([...points].map(([muscle, amount]) => [muscle, amount / most]));
}

/** The ticked sets of the newest workout with this exercise. */
export function previousSets(exerciseId: string, earlier: readonly Workout[]): WorkoutSet[] {
  let newest = -Infinity;
  let found: WorkoutSet[] = [];
  for (const { startedAt, exercises } of earlier) {
    if (startedAt <= newest) continue;
    const sets = exercises
      .filter((e) => e.exerciseId === exerciseId)
      .flatMap((e) => e.sets.filter(({ done }) => done));
    if (sets.length > 0) {
      newest = startedAt;
      found = sets;
    }
  }
  return found;
}

/** Ticked, and its numbers were not emptied afterwards. */
export const isDone = (set: WorkoutSet, exercise: Exercise | undefined) =>
  set.done && (!exercise || hasNumbers(set, exercise.kind));

/** Leaves out sets that are not done. Null when nothing is left. */
export function finishWorkout(
  workout: Workout,
  now: number,
  byId: ReadonlyMap<string, Exercise>,
): FinishedWorkout | null {
  const exercises = workout.exercises
    .map((e) => ({ ...e, sets: e.sets.filter((set) => isDone(set, byId.get(e.exerciseId))) }))
    .filter(({ sets }) => sets.length > 0);
  if (exercises.length === 0) return null;
  // The phone's clock may have been set back.
  return { ...workout, exercises, endedAt: Math.max(now, workout.startedAt) };
}

/** The same exercises and sets again, without numbers or ticks. */
export const templateOf = (exercises: readonly WorkoutExercise[]): WorkoutExercise[] =>
  exercises.map((e) => ({ ...e, sets: e.sets.map(({ type }) => ({ ...newSet(), type })) }));

/** The matching set of last time. Warm-ups and other sets are counted apart. */
export function previousFor(
  sets: readonly WorkoutSet[],
  index: number,
  previous: readonly WorkoutSet[],
): WorkoutSet | null {
  const isWarmup = ({ type }: WorkoutSet) => type === 'warmup';
  const warmup = isWarmup(sets[index]);
  const place = sets.slice(0, index).filter((set) => isWarmup(set) === warmup).length;
  return previous.filter((set) => isWarmup(set) === warmup)[place] ?? null;
}

const FIELDS: Record<Kind, readonly ('kg' | 'reps' | 'seconds' | 'meters')[]> = {
  weightReps: ['kg', 'reps'],
  reps: ['reps'],
  time: ['seconds'],
  distanceTime: ['meters', 'seconds'],
};
export const fieldsOf = (kind: Kind) => FIELDS[kind];

/** The weight may be empty, but not the reps. */
const hasNumbers = (set: WorkoutSet, kind: Kind) =>
  Boolean(kind === 'weightReps' ? set.reps : FIELDS[kind].some((field) => set[field]));

/** Fills empty fields from last time and ticks the set. Null when there is nothing to count yet. */
export function tickSet(set: WorkoutSet, previous: WorkoutSet | null, kind: Kind): WorkoutSet | null {
  const filled = { ...set, done: true };
  for (const field of FIELDS[kind]) filled[field] ??= previous?.[field] ?? null;
  return hasNumbers(filled, kind) ? filled : null;
}
