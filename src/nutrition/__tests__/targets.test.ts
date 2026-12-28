import type { Profile } from '@/nutrition/profile';
import { getTargets, isTargetEdits, minimumCalories } from '@/nutrition/targets';
import { man } from '@/test-support/profiles';

const today = new Date(2026, 11, 26);

test.each([
  ['maintain', { calories: 2760, proteinG: 128, fatG: 92, carbsG: 355 }],
  ['lose', { calories: 2350, proteinG: 128, fatG: 78, carbsG: 284 }],
  ['gain', { calories: 3030, proteinG: 128, fatG: 101, carbsG: 402 }],
] as const)('%s', (goal, nutrition) => {
  expect(getTargets({ ...man, goal }, {}, today)).toEqual({ nutrition, steps: 8000, notes: [] });
});

test.each([
  ['low', 2140],
  ['light', 2450],
  ['high', 3070],
] as const)('%s activity', (activity, calories) => {
  expect(getTargets({ ...man, activity }, {}, today).nutrition?.calories).toBe(calories);
});

test('never suggests under the minimum', () => {
  const p: Profile = {
    ...man,
    sex: 'female',
    age: 60,
    weightKg: 50,
    heightCm: 150,
    activity: 'low',
    goal: 'lose',
  };
  expect(getTargets(p, {}, today)).toEqual({
    nutrition: { calories: 1200, proteinG: 80, fatG: 40, carbsG: 130 },
    steps: 6000,
    notes: ['minimumCalories'],
  });
});

test('caps protein at 35% of calories', () => {
  const p: Profile = {
    ...man,
    sex: 'female',
    age: 40,
    weightKg: 140,
    heightCm: 160,
    activity: 'low',
    goal: 'lose',
  };
  expect(getTargets(p, {}, today).nutrition).toEqual({
    calories: 2080,
    proteinG: 182,
    fatG: 69,
    carbsG: 183,
  });
});

test('underweight people never get a weight-loss target', () => {
  const p: Profile = { ...man, weightKg: 55, goal: 'lose' }; // BMI 17.0
  const maintain = getTargets({ ...p, goal: 'maintain' }, {}, today);
  expect(getTargets(p, {}, today)).toEqual({ ...maintain, notes: ['underweight'] });
});

test.each([
  [{ age: 17 }, ['under18']],
  [{ needsProfessionalAdvice: true }, ['professionalAdvice']],
  [{ age: 17, needsProfessionalAdvice: true }, ['under18', 'professionalAdvice']],
])('tracking only for %p, even with old edits', (change, notes) => {
  expect(getTargets({ ...man, ...change }, { calories: 1600, steps: 9000 }, today)).toEqual({
    nutrition: null,
    steps: 9000,
    notes,
  });
});

test('targets start on the 18th year', () => {
  const p = { ...man, age: 17 };
  expect(getTargets(p, {}, new Date(2027, 11, 25)).nutrition).toBeNull();
  expect(getTargets(p, {}, new Date(2027, 11, 26)).nutrition).not.toBeNull();
});

test('edited calories rebalance the rest and respect the minimum', () => {
  expect(getTargets(man, { calories: 2000 }, today).nutrition).toEqual({
    calories: 2000,
    proteinG: 128,
    fatG: 67,
    carbsG: 221,
  });
  expect(getTargets(man, { calories: 900 }, today).nutrition?.calories).toBe(1500);
});

test('edited protein changes carbs, not calories', () => {
  expect(getTargets(man, { proteinG: 160 }, today).nutrition).toEqual({
    calories: 2760,
    proteinG: 160,
    fatG: 92,
    carbsG: 323,
  });
});

test('edited carbs are kept, and carbs never go below zero', () => {
  expect(getTargets(man, { carbsG: 200 }, today).nutrition?.carbsG).toBe(200);
  expect(getTargets(man, { proteinG: 900 }, today).nutrition?.carbsG).toBe(0);
});

test('the lowest-calorie note goes away once the user sets a higher number', () => {
  const p: Profile = { ...man, sex: 'female', age: 60, weightKg: 50, heightCm: 150, activity: 'low', goal: 'lose' };
  expect(getTargets(p, { calories: 1600 }, today).notes).toEqual([]);
});

test.each([[{}], [{ calories: 2000 }], [{ proteinG: 0, steps: 1000 }]])('accepts edits %p', (v) =>
  expect(isTargetEdits(v)).toBe(true),
);

test.each([
  [null],
  [[]],
  [{ calories: '2000' }],
  [{ calories: NaN }],
  [{ calories: 7000 }],
  [{ proteinG: -1 }],
  [{ steps: 60000 }],
  [{ steps: 999 }],
])('refuses edits %p', (v) => expect(isTargetEdits(v)).toBe(false));

test('never says an edited target keeps an underweight person steady', () => {
  const p: Profile = { ...man, weightKg: 55, goal: 'lose' };
  expect(getTargets(p, { calories: 1500 }, today).notes).toEqual(['underweightEdited']);
});

test('"other" is in the middle of both formulas, with the higher minimum', () => {
  const today = new Date(2026, 11, 26);
  const calories = (profile: Profile) => getTargets(profile, {}, today).nutrition?.calories ?? 0;
  const [male, female, other] = (['male', 'female', 'other'] as const).map((sex) =>
    calories({ ...man, sex }),
  );
  expect(Math.abs(other - (male + female) / 2)).toBeLessThanOrEqual(10);
  const small = { ...man, sex: 'other', heightCm: 150, weightKg: 45, activity: 'low', goal: 'lose' } as const;
  expect(calories(small)).toBeGreaterThanOrEqual(1500);
  expect(minimumCalories('other')).toBe(1500);
});

describe('with a goal weight', () => {
  const plan = (change: Partial<Profile>, goalKg: number | null) =>
    getTargets({ ...man, ...change }, {}, today, goalKg);
  const calories = (change: Partial<Profile>, goalKg: number | null) =>
    plan(change, goalKg).nutrition?.calories;

  test('the further away, the more is changed, within limits', () => {
    // 2,760 keeps the weight steady.
    expect(calories({ goal: 'lose' }, 77)).toBe(2480);
    expect(calories({ goal: 'lose' }, 74)).toBe(2350);
    expect(calories({ goal: 'lose' }, 65)).toBe(2210);
    expect(calories({ goal: 'gain' }, 82)).toBe(2900);
    expect(calories({ goal: 'gain' }, 95)).toBe(3030);
  });

  test('steps follow how active someone is and how much they want to lose', () => {
    expect(plan({ activity: 'low' }, null).steps).toBe(6000);
    expect(plan({ activity: 'high' }, null).steps).toBe(10000);
    expect(plan({ goal: 'lose' }, 77).steps).toBe(8000);
    expect(plan({ goal: 'lose' }, 74).steps).toBe(9000);
    expect(plan({ goal: 'lose' }, 65).steps).toBe(10000);
    expect(plan({ goal: 'gain' }, 95).steps).toBe(8000);
    expect(getTargets({ ...man, goal: 'lose' }, { steps: 5000 }, today, 65).steps).toBe(5000);
  });

  test('a reached goal keeps the weight steady and says so', () => {
    for (const goal of ['lose', 'gain'] as const) {
      expect(plan({ goal }, 80)).toMatchObject({ nutrition: { calories: 2760 }, notes: ['goalReached'] });
    }
  });

  test('the safety rules stay', () => {
    const small = { sex: 'female', heightCm: 150, weightKg: 48, activity: 'low', goal: 'lose' } as const;
    expect(plan(small, 42)).toMatchObject({ nutrition: { calories: 1200 }, notes: ['minimumCalories'] });
    expect(plan({ needsProfessionalAdvice: true, goal: 'lose' }, 60)).toMatchObject({ nutrition: null, steps: 8000 });
    expect(plan({ weightKg: 55, goal: 'lose' }, 50).notes).toEqual(['underweight']);
  });
});
