import type { Total } from '@/foods/food';
import { getTargets } from '@/nutrition/targets';
import { getTips, type PastDay, type TipInput } from '@/recommendations/tips';
import { man } from '@/test-support/profiles';

const exactly = (value: number): Total => ({ value, atLeast: false });
const targetsOf = (profile = man) => getTargets(profile, {}, new Date(2026, 11, 26));
/** 2,760 kcal and 128 g of protein are the targets. */
const usual: TipInput = {
  date: '2026-12-26',
  hour: 12,
  profile: man,
  targets: targetsOf(),
  entries: 2,
  calories: exactly(1500),
  proteinG: exactly(60),
  steps: null,
  week: [],
};
const tips = (change: Partial<TipInput> = {}) => getTips({ ...usual, ...change }).map((t) => t.text);
const ids = (change: Partial<TipInput> = {}) => getTips({ ...usual, ...change }).map((t) => t.id);
const past = (day: number, protein: number, change: Partial<PastDay> = {}): PastDay => ({
  date: `2026-12-${day}`,
  calories: exactly(2500),
  proteinG: exactly(protein),
  unreadable: 0,
  ...change,
});
const advised = { ...man, needsProfessionalAdvice: true };
const teen = { ...man, age: 16 };

test('nothing logged yet', () => {
  expect(tips({ entries: 0, calories: exactly(0), proteinG: exactly(0) })).toEqual([
    'Add what you eat to get food tips.',
  ]);
});

test('little logged by the afternoon is not judged', () => {
  const little = { calories: exactly(600), proteinG: exactly(10) };
  expect(tips({ ...little, hour: 15 })).toEqual([
    'Little food is logged today, so tips would be guesses.',
  ]);
  expect(ids({ ...little, hour: 14 })).toEqual(['protein']);
});

test('protein left names foods', () => {
  expect(tips()).toEqual([
    expect.stringMatching(/^You have 68 g of protein left today\. \S.*, .+ or .+ would help\.$/),
  ]);
  expect(tips({ proteinG: { value: 60, atLeast: true } })[0]).toMatch(
    /^You have up to 68 g of protein left today\./,
  );
});

test('with an unknown allergy no food is named', () => {
  expect(tips({ profile: { ...man, allergies: ['ragi'] } })).toEqual([
    'You have 68 g of protein left today.',
  ]);
});

test('an allergy adds the label reminder', () => {
  expect(tips({ profile: { ...man, allergies: ['kiwi'] } })[0]).toMatch(
    /would help\. Check labels for allergens\.$/,
  );
});

test('one food left reads well', () => {
  const profile = { ...man, diet: 'vegetarian' as const, allergies: ['no pulses'] };
  expect(tips({ profile })[0]).toMatch(/today\. (Paneer or plain|Plain yogurt \(curd\) or paneer)/);
});

test('small rests of protein or calories give no protein tip', () => {
  expect(ids({ proteinG: exactly(114) })).toEqual([]);
  expect(ids({ proteinG: exactly(113) })).toEqual(['protein']);
  expect(ids({ calories: exactly(2611) })).toEqual([]);
  expect(ids({ calories: exactly(2610) })).toEqual(['protein']);
});

test('going over is calm, and only when clearly over', () => {
  expect(tips({ calories: exactly(3080) })).toEqual([
    'You are 320 kcal over today. One day makes little difference.',
  ]);
  expect(ids({ calories: exactly(3036) })).toEqual([]);
});

test('steps left', () => {
  const steps = (count: number, change: Partial<TipInput> = {}) =>
    tips({ proteinG: exactly(128), steps: count, ...change });
  expect(steps(5200)).toEqual(['2,800 steps left, about a 28-minute walk.']);
  expect(steps(500)).toEqual(['7,500 steps left. A few short walks count too.']);
  expect(steps(7501)).toEqual([]);
  expect(steps(5200, { hour: 21 })).toEqual([]);
  expect(steps(8000)).toEqual(['You reached your step target today.']);
  expect(steps(9000, { hour: 22 })).toEqual(['You reached your step target today.']);
});

test('people without calorie targets get no food tips', () => {
  const change = { steps: 5200, entries: 0, week: [20, 21, 22, 23].map((d) => past(d, 1)) };
  expect(ids({ ...change, profile: teen, targets: targetsOf(teen) })).toEqual(['stepsLeft']);
  expect(ids({ ...change, profile: advised, targets: targetsOf(advised) })).toEqual([]);
  expect(
    ids({ ...change, steps: 9000, profile: advised, targets: targetsOf(advised) }),
  ).toEqual(['stepsReached']);
});

test('without a profile there are no tips', () => {
  expect(tips({ profile: null, targets: null, steps: 9000 })).toEqual([]);
});

test('a week under the protein target', () => {
  const quiet = { proteinG: exactly(128) };
  const low = [19, 20, 21, 22, 23].map((day) => past(day, 90));
  expect(tips({ ...quiet, week: [...low, past(24, 130), past(25, 130)] })).toEqual([
    'You were under your protein target on 5 of the last 7 days.',
  ]);
  expect(tips({ ...quiet, week: low })).toEqual([
    'You were under your protein target on 5 of 5 days with enough food logged.',
  ]);
  // Close to the target is good enough.
  expect(ids({ ...quiet, week: [19, 20, 21, 22, 23].map((d) => past(d, 116)) })).toEqual([]);
  expect(ids({ ...quiet, week: low.slice(0, 3) })).toEqual([]);
});

test('days that are not complete do not count in the week', () => {
  const quiet = { proteinG: exactly(128) };
  const three = [19, 20, 21].map((day) => past(day, 90));
  expect(ids({ ...quiet, week: [...three, past(22, 90, { calories: exactly(1300) })] })).toEqual([]);
  expect(ids({ ...quiet, week: [...three, past(22, 90, { unreadable: 1 })] })).toEqual([]);
  expect(
    ids({ ...quiet, week: [...three, past(22, 90, { proteinG: { value: 90, atLeast: true } })] }),
  ).toEqual([]);
});

test('never more than three, and never broken text', () => {
  const week = [19, 20, 21, 22, 23].map((day) => past(day, 90));
  const all = tips({ steps: 5200, week });
  expect(all).toHaveLength(3);
  all.forEach((text) => expect(text).not.toMatch(/NaN|undefined|null/));
});
