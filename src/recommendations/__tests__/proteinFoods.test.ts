import { addDays } from '@/diary/dates';
import { ALLERGENS, DIETS, type Diet } from '@/nutrition/profile';
import { proteinFoods } from '@/recommendations/proteinFoods';

const DATES = Array.from({ length: 14 }, (_, i) => addDays('2026-12-20', i));
/** Everything a person could see in two weeks. */
const all = (diet: Diet, allergies: string[] = []) => [
  ...new Set(DATES.flatMap((date) => proteinFoods(diet, allergies, date))),
];
const DAIRY = ['paneer', 'plain yogurt (curd)'];
const PLANTS = [
  'lentils (dal)',
  'chickpeas (chana)',
  'tofu',
  'kidney beans (rajma)',
  'soy chunks',
];

test.each([
  ['none', ['chicken', 'eggs', 'fish', ...DAIRY, ...PLANTS]],
  ['pescatarian', ['eggs', 'fish', ...DAIRY, ...PLANTS]],
  ['eggetarian', ['eggs', ...DAIRY, ...PLANTS]],
  ['vegetarian', [...DAIRY, ...PLANTS]],
  ['vegan', PLANTS],
] as const)('%s', (diet, foods) => {
  expect(all(diet).sort()).toEqual([...foods].sort());
});

test.each([
  [['milk'], DAIRY],
  [['Lactose intolerant'], DAIRY],
  [['no dairy products'], DAIRY],
  [['soy'], ['tofu', 'soy chunks']],
  [['soya beans'], PLANTS],
  [['eggs'], ['eggs']],
  [['egg'], ['eggs']],
  [['fish'], ['fish']],
  [['Seafood'], ['fish']],
  [['red meat'], []],
  [['chicken'], ['chicken']],
  [['no pulses'], PLANTS],
  [['chickpeas'], PLANTS],
] as const)('%j hides %j', (allergies, hidden) => {
  const seen = all('none', [...allergies]);
  hidden.forEach((food) => expect(seen).not.toContain(food));
});

test.each([['ragi'], ['kiwi and ragi'], ['पनीर'], ['???']])(
  'an unknown allergy (%s) names no foods',
  (allergy) => {
    expect(all('none', [allergy])).toEqual([]);
  },
);

test('known allergies without a food here change nothing', () => {
  expect(proteinFoods('none', ['kiwi', 'peanuts', 'tree nuts', 'sesame'], DATES[0])).toHaveLength(3);
});

test('every allergy the profile offers is understood', () => {
  ALLERGENS.forEach((name) => expect(all('none', [name])).not.toEqual([]));
});

test('nothing left gives an empty list, few left gives those', () => {
  expect(all('vegan', ['no pulses'])).toEqual([]);
  expect(all('vegetarian', ['no pulses']).sort()).toEqual([...DAIRY].sort());
});

test.each(DIETS)('%s names three different foods, and others the next day', (diet) => {
  const [first, second] = DATES.map((date) => proteinFoods(diet, [], date));
  expect(new Set(first).size).toBe(3);
  expect(second).not.toEqual(first);
});

test('a Mediterranean or flexitarian diet gets the foods that fit it best', () => {
  const week = Array.from({ length: 10 }, (_, day) => `2026-12-${10 + day}`);
  const seen = (diet: Diet, allergies: string[] = []) =>
    new Set(week.flatMap((date) => proteinFoods(diet, allergies, date)));
  expect(seen('mediterranean')).toContain('fish');
  expect(seen('mediterranean')).not.toContain('chicken');
  expect(seen('flexitarian')).not.toContain('chicken');
  expect(seen('flexitarian')).not.toContain('fish');
  expect(seen('flexitarian')).toContain('tofu');
  // Allergies always come first.
  expect(seen('mediterranean', ['fish'])).not.toContain('fish');
  // Nothing that fits best is left, so the rest of what they eat is offered.
  const few = seen('flexitarian', ['milk', 'soy', 'beans', 'eggs']);
  expect([...few].sort()).toEqual(['chicken', 'fish']);
});
