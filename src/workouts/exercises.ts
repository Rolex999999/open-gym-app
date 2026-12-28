export const MUSCLES = [
  'chest',
  'shoulders',
  'biceps',
  'triceps',
  'forearms',
  'abs',
  'obliques',
  'traps',
  'lats',
  'upperBack',
  'lowerBack',
  'glutes',
  'quads',
  'hamstrings',
  'calves',
  'adductors',
] as const;
export const EQUIPMENT = [
  'barbell',
  'dumbbell',
  'machine',
  'cable',
  'bodyweight',
  'kettlebell',
  'band',
  'other',
] as const;
/** Decides what is written down for each set. */
export const KINDS = ['weightReps', 'reps', 'time', 'distanceTime'] as const;

export type Muscle = (typeof MUSCLES)[number];
export type Equipment = (typeof EQUIPMENT)[number];
export type Kind = (typeof KINDS)[number];

export type Exercise = {
  /** Never changes, since saved workouts point to it. */
  id: string;
  /** English in every language, as in most gyms. */
  name: string;
  muscle: Muscle;
  /** Muscles that help. */
  also: readonly Muscle[];
  equipment: Equipment;
  kind: Kind;
};

/** Keys for `t`. */
export const MUSCLE_NAMES: Record<Muscle, string> = {
  chest: 'Chest',
  shoulders: 'Shoulders',
  biceps: 'Biceps',
  triceps: 'Triceps',
  forearms: 'Forearms',
  abs: 'Abs',
  obliques: 'Side abs',
  traps: 'Traps',
  lats: 'Lats',
  upperBack: 'Upper back',
  lowerBack: 'Lower back',
  glutes: 'Glutes',
  quads: 'Front thighs',
  hamstrings: 'Back thighs',
  calves: 'Calves',
  adductors: 'Inner thighs',
};
export const EQUIPMENT_NAMES: Record<Equipment, string> = {
  barbell: 'Barbell',
  dumbbell: 'Dumbbell',
  machine: 'Machine',
  cable: 'Cable',
  bodyweight: 'Body weight',
  kettlebell: 'Kettlebell',
  band: 'Band##exercise band',
  other: 'Other##equipment',
};

export const LONGEST_NAME = 60;

const isOneOf = (value: unknown, options: readonly string[]) =>
  typeof value === 'string' && options.includes(value);

export function isExercise(value: unknown): value is Exercise {
  if (typeof value !== 'object' || value === null) return false;
  const e = value as Record<keyof Exercise, unknown>;
  return (
    typeof e.id === 'string' &&
    e.id !== '' &&
    typeof e.name === 'string' &&
    e.name.trim() !== '' &&
    e.name.length <= LONGEST_NAME &&
    isOneOf(e.muscle, MUSCLES) &&
    Array.isArray(e.also) &&
    e.also.every((muscle) => isOneOf(muscle, MUSCLES)) &&
    isOneOf(e.equipment, EQUIPMENT) &&
    isOneOf(e.kind, KINDS)
  );
}

export type Filter = { query: string; muscle: Muscle | null; equipment: Equipment | null };

const wordsOf = (text: string) =>
  text.toLowerCase().split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean);

/** Every typed word must begin a word of the name, or be in it when written without spaces. */
export function searchExercises(
  list: readonly Exercise[],
  { query, muscle, equipment }: Filter,
): Exercise[] {
  const typed = wordsOf(query);
  return list.filter((exercise) => {
    if (muscle && exercise.muscle !== muscle) return false;
    if (equipment && exercise.equipment !== equipment) return false;
    const words = wordsOf(exercise.name);
    const joined = words.join('');
    return typed.every((part) => words.some((word) => word.startsWith(part)) || (part.length > 3 && joined.includes(part)));
  });
}
