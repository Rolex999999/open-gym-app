import { currentAge, isProfile, toDateString } from '@/nutrition/profile';
import { man } from '@/test-support/profiles';

test('accepts a complete profile', () => {
  expect(isProfile({ ...man, allergies: ['milk', 'kiwi'] })).toBe(true);
});

test.each([
  ['nothing', null],
  ['missing field', { ...man, goal: undefined }],
  ['age too low', { ...man, age: 12 }],
  ['age too high', { ...man, age: 101 }],
  ['part of a year', { ...man, age: 30.5 }],
  ['height too low', { ...man, heightCm: 99 }],
  ['weight too high', { ...man, weightKg: 301 }],
  ['weight not a number', { ...man, weightKg: NaN }],
  ['unknown sex', { ...man, sex: 'x' }],
  ['built-in object name as activity', { ...man, activity: 'toString' }],
  ['bad date', { ...man, ageRecordedOn: 'yesterday' }],
  ['impossible date', { ...man, ageRecordedOn: '2026-13-45' }],
  ['bad allergies', { ...man, allergies: [1] }],
])('refuses %s', (_, value) => expect(isProfile(value)).toBe(false));

test('age moves forward a year at a time', () => {
  const p = { ...man, age: 17 };
  expect(currentAge(p, new Date(2027, 11, 25))).toBe(17);
  expect(currentAge(p, new Date(2027, 11, 26))).toBe(18);
  expect(currentAge(p, new Date(2029, 0, 1))).toBe(19);
});

test('a clock set back never lowers the age', () => {
  expect(currentAge(man, new Date(2020, 0, 1))).toBe(30);
});

test('dates use the local calendar day', () => {
  expect(toDateString(new Date(2026, 0, 5, 0, 30))).toBe('2026-01-05');
  expect(toDateString(new Date(2026, 0, 5, 23, 30))).toBe('2026-01-05');
});

describe('with a birth date', () => {
  const born = (birthDate: string) => ({ ...man, birthDate });
  test.each([
    ['2009-12-27', new Date(2027, 11, 26), 17],
    ['2009-12-27', new Date(2027, 11, 27), 18],
    ['2009-12-27', new Date(2028, 0, 1), 18],
    // Born on a leap day: a year older on March 1 in other years.
    ['2008-02-29', new Date(2026, 1, 28), 17],
    ['2008-02-29', new Date(2026, 2, 1), 18],
    ['2008-02-29', new Date(2028, 1, 29), 20],
  ])('born %s is on %s %s years old', (birthDate, day, age) => {
    expect(currentAge(born(birthDate), day)).toBe(age);
  });

  test('is checked, and may be missing', () => {
    expect(isProfile(born('2000-01-31'))).toBe(true);
    expect(isProfile(born('2001-02-29'))).toBe(false);
    expect(isProfile({ ...man, birthDate: 5 })).toBe(false);
    expect(isProfile(man)).toBe(true);
  });
});
