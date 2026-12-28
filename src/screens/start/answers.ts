import {
  ACTIVITIES,
  ALLERGENS,
  DIETS,
  GOALS,
  isDateString,
  isWithin,
  LIMITS,
  SEXES,
  toDateString,
  yearsBetween,
  type Activity,
  type Diet,
  type Goal,
  type Profile,
  type Sex,
} from '@/nutrition/profile';
import { isUnits, oneDecimal, type Units } from '@/nutrition/units';
import { lowestGoal } from '@/weight/weight';

const ADULT = 18;
const STEP_KG = 0.5;

export const STEPS = [
  'language',
  'welcome',
  'sex',
  'activity',
  'height',
  'weight',
  'birth',
  'advice',
  'goal',
  'goalWeight',
  'diet',
  'allergies',
  'plan',
] as const;
export type Step = (typeof STEPS)[number];

/** Null means not answered yet. */
export type Answers = {
  step: Step;
  units: Units;
  sex: Sex | null;
  activity: Activity | null;
  heightCm: number | null;
  weightKg: number | null;
  birthDate: string | null;
  goal: Goal | null;
  /** Only for people who want to lose or gain weight. */
  goalKg: number | null;
  advice: boolean | null;
  diet: Diet | null;
  /** Null until "None" or an allergy is chosen. */
  allergies: string[] | null;
};

const NO_ANSWERS: Answers = {
  step: 'language',
  units: 'metric',
  sex: null,
  activity: null,
  // Something to start from, shown in large letters.
  heightCm: 170,
  weightKg: 70,
  birthDate: null,
  goal: null,
  goalKg: null,
  advice: null,
  diet: null,
  allergies: null,
};

/** `weightKg` is the newest weight in the log, if there is one. */
export const newAnswers = (units: Units, weightKg = NO_ANSWERS.weightKg): Answers => ({
  ...NO_ANSWERS,
  units,
  weightKg,
});

/** The saved answers of someone who wants to go through the questions again. */
export const answersFrom = (
  profile: Profile | null,
  units: Units,
  newestWeight?: number,
  goalKg: number | null = null,
): Answers =>
  profile
    ? {
        step: 'sex',
        units,
        sex: profile.sex,
        activity: profile.activity,
        heightCm: profile.heightCm,
        weightKg: profile.weightKg,
        birthDate: profile.birthDate ?? null,
        goal: profile.goal,
        goalKg,
        advice: profile.needsProfessionalAdvice,
        diet: profile.diet,
        allergies: profile.allergies,
      }
    : { ...newAnswers(units, newestWeight), step: 'sex' };

export const MOST_ALLERGY_TEXT = 200;
export const isAllergen = (name: string) => (ALLERGENS as readonly string[]).includes(name);

/** The allergies people write themselves, separated by commas. */
export const readAllergies = (text: string): string[] =>
  text
    .split(/[,،、，]/)
    .map((name) => name.trim().toLowerCase())
    .filter(Boolean);

export const isRightAge = (birthDate: string, today: string) =>
  birthDate <= today && isWithin(yearsBetween(birthDate, today), LIMITS.age);

type Range = { min: number; max: number };

/**
 * The goal weights that fit, in kg. Null when there is nothing to ask: for people who only track
 * their food, who want to stay the same, or who are already at the lowest healthy weight.
 */
export function goalRange(answers: Answers, today: string): Range | null {
  const { goal, weightKg, heightCm, birthDate, advice } = answers;
  if (weightKg === null || heightCm === null || !birthDate || advice !== false) return null;
  if (yearsBetween(birthDate, today) < ADULT || (goal !== 'lose' && goal !== 'gain')) return null;
  const lowest = lowestGoal(heightCm);
  const range =
    goal === 'lose'
      ? { min: lowest, max: weightKg - STEP_KG }
      : { min: Math.max(lowest, weightKg + STEP_KG), max: LIMITS.weightKg.max };
  return range.max - range.min >= STEP_KG ? range : null;
}

/** What was chosen before if it still fits, or a first idea: a tenth of the body weight. */
export function firstGoal({ goal, goalKg, weightKg }: Answers, { min, max }: Range): number {
  if (goalKg !== null && goalKg >= min && goalKg <= max) return goalKg;
  const idea = oneDecimal((weightKg ?? 0) * (goal === 'lose' ? 0.9 : 1.1));
  return Math.min(max, Math.max(min, idea));
}

const oneOf = (value: unknown, options: readonly unknown[]) =>
  value === null || options.includes(value);

/** Answers from before Android closed the app. */
export function isAnswers(value: unknown): value is Answers | null {
  if (value === null) return true;
  if (typeof value !== 'object') return false;
  const a = value as Record<keyof Answers, unknown>;
  return (
    (STEPS as readonly unknown[]).includes(a.step) &&
    isUnits(a.units) &&
    oneOf(a.sex, SEXES) &&
    oneOf(a.activity, ACTIVITIES) &&
    (a.heightCm === null || isWithin(a.heightCm, LIMITS.heightCm)) &&
    (a.weightKg === null || isWithin(a.weightKg, LIMITS.weightKg)) &&
    (a.birthDate === null || isDateString(a.birthDate)) &&
    oneOf(a.goal, GOALS) &&
    (a.goalKg === null || isWithin(a.goalKg, LIMITS.weightKg)) &&
    (a.advice === null || typeof a.advice === 'boolean') &&
    oneOf(a.diet, DIETS) &&
    (a.allergies === null ||
      (Array.isArray(a.allergies) && a.allergies.every((name) => typeof name === 'string')))
  );
}

/** Null while a question is still open. */
export function toProfile(answers: Answers, now: Date): Profile | null {
  const { sex, activity, heightCm, weightKg, birthDate, goal, advice, diet, allergies } = answers;
  const today = toDateString(now);
  if (
    !sex ||
    !activity ||
    heightCm === null ||
    weightKg === null ||
    birthDate === null ||
    !isRightAge(birthDate, today) ||
    !goal ||
    advice === null ||
    !diet ||
    !allergies
  ) {
    return null;
  }
  return {
    age: yearsBetween(birthDate, today),
    ageRecordedOn: today,
    birthDate,
    heightCm,
    weightKg,
    sex,
    activity,
    goal,
    needsProfessionalAdvice: advice,
    diet,
    allergies: [...new Set(allergies)],
  };
}
