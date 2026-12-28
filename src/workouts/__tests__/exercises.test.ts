import { EXERCISES } from '../exerciseList';
import { EQUIPMENT, isExercise, MUSCLES, searchExercises } from '../exercises';

const names = (query: string, more = {}) =>
  searchExercises(EXERCISES, { query, muscle: null, equipment: null, ...more }).map(({ name }) => name);

test('has at least 150 valid exercises, each only once', () => {
  expect(EXERCISES.length).toBeGreaterThanOrEqual(150);
  expect(EXERCISES.filter((exercise) => !isExercise(exercise))).toEqual([]);
  expect(new Set(EXERCISES.map(({ id }) => id)).size).toBe(EXERCISES.length);
  expect(new Set(EXERCISES.map(({ name }) => name)).size).toBe(EXERCISES.length);
});

test('uses every muscle and all equipment, and never helps with its main muscle', () => {
  expect(MUSCLES.filter((muscle) => !EXERCISES.some((e) => e.muscle === muscle))).toEqual([]);
  expect(EQUIPMENT.filter((item) => !EXERCISES.some((e) => e.equipment === item))).toEqual([]);
  expect(EXERCISES.filter(({ muscle, also }) => also.includes(muscle))).toEqual([]);
});

test('finds words in any order, and nothing for unknown words', () => {
  expect(names('dumbbell bench')[0]).toBe('Bench Press (Dumbbell)');
  expect(names('BENCH dumb')[0]).toBe('Bench Press (Dumbbell)');
  expect(names('pull-up')).toContain('Pull Up');
  expect(names('pullup')).toContain('Pull Up');
  expect(names('zzz')).toEqual([]);
  expect(names('')).toHaveLength(EXERCISES.length);
});

test('filters by main muscle and equipment', () => {
  const found = searchExercises(EXERCISES, { query: '', muscle: 'chest', equipment: 'cable' });
  expect(found.length).toBeGreaterThan(0);
  expect(found.every((e) => e.muscle === 'chest' && e.equipment === 'cable')).toBe(true);
});

test('refuses damaged exercises', () => {
  const [good] = EXERCISES;
  expect(isExercise({ ...good, muscle: 'tail' })).toBe(false);
  expect(isExercise({ ...good, name: ' ' })).toBe(false);
  expect(isExercise({ ...good, also: 'chest' })).toBe(false);
  expect(isExercise(null)).toBe(false);
});
