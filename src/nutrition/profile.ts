export const SEXES = ['male', 'female', 'other'] as const;
export const ACTIVITIES = ['low', 'light', 'moderate', 'high'] as const;
export const GOALS = ['lose', 'maintain', 'gain'] as const;
export const DIETS = [
  'none',
  'mediterranean',
  'flexitarian',
  'pescatarian',
  'vegetarian',
  'eggetarian',
  'vegan',
] as const;
export const ALLERGENS = [
  'milk',
  'eggs',
  'peanuts',
  'tree nuts',
  'fish',
  'shellfish',
  'wheat',
  'soy',
  'sesame',
] as const;

export type Sex = (typeof SEXES)[number];
export type Activity = (typeof ACTIVITIES)[number];
export type Goal = (typeof GOALS)[number];
export type Diet = (typeof DIETS)[number];

export type Profile = {
  age: number;
  /** Local date the age was entered, as YYYY-MM-DD, so it can move forward by itself. */
  ageRecordedOn: string;
  /** YYYY-MM-DD. Missing in profiles from before the app asked for it. Decides the age if known. */
  birthDate?: string;
  heightCm: number;
  weightKg: number;
  sex: Sex;
  activity: Activity;
  goal: Goal;
  /** Pregnant, breastfeeding or a history of an eating disorder. Which one is never saved. */
  needsProfessionalAdvice: boolean;
  diet: Diet;
  /** Names from ALLERGENS plus the user's own words. */
  allergies: string[];
};

export const LIMITS = {
  age: { min: 13, max: 100 },
  heightCm: { min: 100, max: 250 },
  weightKg: { min: 30, max: 300 },
} as const;

export const isWithin = (value: unknown, { min, max }: { min: number; max: number }): boolean =>
  typeof value === 'number' && value >= min && value <= max;

const isOneOf = (value: unknown, options: readonly string[]) =>
  typeof value === 'string' && options.includes(value);

const pad = (n: number) => String(n).padStart(2, '0');

export const toDateString = (date: Date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

export function isDateString(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  return toDateString(new Date(year, month - 1, day)) === value;
}

export function isProfile(value: unknown): value is Profile {
  if (typeof value !== 'object' || value === null) return false;
  const p = value as Record<keyof Profile, unknown>;
  return (
    isWithin(p.age, LIMITS.age) &&
    Number.isInteger(p.age) &&
    isDateString(p.ageRecordedOn) &&
    (p.birthDate === undefined || isDateString(p.birthDate)) &&
    isWithin(p.heightCm, LIMITS.heightCm) &&
    isWithin(p.weightKg, LIMITS.weightKg) &&
    isOneOf(p.sex, SEXES) &&
    isOneOf(p.activity, ACTIVITIES) &&
    isOneOf(p.goal, GOALS) &&
    typeof p.needsProfessionalAdvice === 'boolean' &&
    isOneOf(p.diet, DIETS) &&
    Array.isArray(p.allergies) &&
    p.allergies.every((a) => typeof a === 'string')
  );
}

/** Full years from one date to a later one. Never below 0, such as with a wrong clock. */
export function yearsBetween(from: string, to: string): number {
  const years = Number(to.slice(0, 4)) - Number(from.slice(0, 4));
  return Math.max(0, to.slice(5) >= from.slice(5) ? years : years - 1);
}

/** From the birth date, or the entered age plus the years since. Nobody has to update it. */
export function currentAge(profile: Profile, today: Date): number {
  const now = toDateString(today);
  return profile.birthDate
    ? yearsBetween(profile.birthDate, now)
    : profile.age + yearsBetween(profile.ageRecordedOn, now);
}
