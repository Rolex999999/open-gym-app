import { describeDetails, type DetailsInput } from '@/chat/details';
import { addUpDay } from '@/diary/week';
import type { Profile } from '@/nutrition/profile';
import { getTargets } from '@/nutrition/targets';
import { rice } from '@/test-support/foods';
import { man } from '@/test-support/profiles';

const time = new Date(2026, 11, 26, 16, 5);
const food = { ...rice, name: 'Secret stew', nutrients: { calories: 1240, proteinG: 62, carbsG: 140, sugarsG: 28, fatG: 41 } };
const totals = addUpDay({ entries: [{ id: 1, date: '2026-12-26', meal: 'lunch', food, amount: 100 }] });
const nothing = addUpDay({ entries: [] });
const input = (profile: Profile | null, change: Partial<DetailsInput> = {}): DetailsInput => ({
  profile,
  targets: profile && getTargets(profile, {}, time),
  totals,
  entries: 1,
  steps: 5200,
  time,
  ...change,
});
const picky: Profile = {
  ...man,
  goal: 'lose',
  diet: 'vegetarian',
  allergies: ['peanuts', 'kiwi <b>\nfruit'],
};

test('says exactly this', () => {
  expect(describeDetails(input(picky))).toBe(`About the person:
- Goal: lose weight
- Diet: vegetarian
- Allergies: peanuts, kiwi b fruit
- Daily targets: 2,350 kcal, 128 g protein, 284 g carbs, 78 g fat, 8,000 steps
Today so far (16:05):
- Food: 1,240 kcal, 62 g protein, 140 g carbs, 41 g fat, 28 g sugars
- Steps: 5,200`);
});

test('never has the body, the sex, the age or a food name', () => {
  const text = describeDetails(input({ ...picky, age: 47, heightCm: 183, weightKg: 91 }));
  expect(text).not.toMatch(/\b(47|183|91)\b|male|Secret|stew/i);
});

const NO_TARGET =
  '- Photo Gym sets no calorie target for this person. Do not suggest calorie amounts, eating less or losing weight. Suggest a doctor or dietitian for food goals.';

test.each([
  ['the health question', { ...picky, needsProfessionalAdvice: true }],
  ['an age under 18', { ...picky, age: 16 }],
])('with %s it carries the safety line, no goal and no reason', (_, profile) => {
  const text = describeDetails(input(profile));
  expect(text).toContain(NO_TARGET);
  expect(text).toContain('- Daily targets: 8,000 steps\n');
  expect(text).not.toMatch(/Goal|pregnan|eating disorder|\b16\b years|under 18/);
});

test('someone underweight is not helped to lose more', () => {
  const text = describeDetails(input({ ...picky, weightKg: 55 }));
  expect(text).toContain('- Goal: keep weight steady\n- Do not suggest losing weight.');
  expect(text).not.toContain('lose weight\n');
});

test('missing values and an empty day', () => {
  const mystery = { ...food, nutrients: { ...food.nutrients, proteinG: null } };
  const partly = addUpDay({
    entries: [{ id: 1, date: '2026-12-26', meal: 'lunch', food: mystery, amount: 100 }],
  });
  expect(describeDetails(input(man, { totals: partly }))).toContain(
    '- Food: 1,240 kcal, at least 0 g protein, 140 g carbs',
  );
  const empty = describeDetails(input(man, { totals: nothing, entries: 0, steps: null }));
  expect(empty).toContain('- Food: nothing logged yet');
  expect(empty).not.toContain('Steps:');
  expect(empty).toContain('- Diet: no specific diet');
  expect(empty).not.toContain('Allergies');
});

test('without a profile only today is described', () => {
  expect(describeDetails(input(null))).toMatch(/^Today so far/);
  expect(describeDetails(input(null, { totals: nothing, entries: 0, steps: null }))).toBe('');
});

test('a birth date is never in the details', () => {
  const profile = { ...man, birthDate: '1996-04-17' };
  const text = describeDetails({
    profile,
    targets: getTargets(profile, {}, new Date(2026, 11, 26)),
    totals: nothing,
    entries: 0,
    steps: null,
    time: new Date(2026, 11, 26, 9, 5),
  });
  expect(text).not.toMatch(/1996|04-17|30/);
});
