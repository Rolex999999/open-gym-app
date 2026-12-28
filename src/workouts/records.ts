import type { Exercise, Kind } from './exercises';
import { counts, type Workout, type WorkoutSet } from './workout';

export type RecordKind = 'weight' | 'oneRepMax' | 'setVolume' | 'reps' | 'time' | 'distance';
/** In kg, reps, seconds or meters. */
export type NewRecord = { exerciseId: string; kind: RecordKind; value: number };

/** Guesses from longer sets are too far off. */
const MOST_REPS = 12;

/** Epley's estimate of the most weight for one rep. */
export function oneRepMax({ kg, reps }: WorkoutSet): number | null {
  if (!kg || !reps || reps > MOST_REPS) return null;
  return reps === 1 ? kg : kg * (1 + reps / 30);
}

const MEASURES: Record<Kind, [RecordKind, (set: WorkoutSet) => number | null][]> = {
  weightReps: [
    ['weight', ({ kg, reps }) => (reps ? kg : null)],
    ['oneRepMax', oneRepMax],
    ['setVolume', ({ kg, reps }) => (kg ?? 0) * (reps ?? 0)],
  ],
  reps: [['reps', ({ reps }) => reps]],
  time: [['time', ({ seconds }) => seconds]],
  distanceTime: [['distance', ({ meters }) => meters]],
};

/** The best of all ticked sets of one exercise. Kinds without a value are left out. */
export function bestOf(exercise: Exercise, workouts: readonly Workout[]): Map<RecordKind, number> {
  const best = new Map<RecordKind, number>();
  for (const { exercises } of workouts) {
    for (const { exerciseId, sets } of exercises) {
      if (exerciseId !== exercise.id) continue;
      for (const set of sets.filter(counts)) {
        for (const [kind, measure] of MEASURES[exercise.kind]) {
          const value = measure(set);
          if (value && value > (best.get(kind) ?? 0)) best.set(kind, value);
        }
      }
    }
  }
  return best;
}

/** What is better than ever before. The first time an exercise is done sets no record. */
export function findRecords(
  workout: Workout,
  earlier: readonly Workout[],
  exercises: ReadonlyMap<string, Exercise>,
): NewRecord[] {
  return [...new Set(workout.exercises.map(({ exerciseId }) => exerciseId))].flatMap((id) => {
    const exercise = exercises.get(id);
    if (!exercise) return [];
    const before = bestOf(exercise, earlier);
    return [...bestOf(exercise, [workout])].flatMap(([kind, value]) => {
      const old = before.get(kind);
      return old !== undefined && value > old ? [{ exerciseId: id, kind, value }] : [];
    });
  });
}
