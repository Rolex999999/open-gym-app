import { currentAge, isWithin, type Activity, type Goal, type Profile, type Sex } from './profile';

export type Nutrition = { calories: number; proteinG: number; carbsG: number; fatG: number };
/** Only the numbers the user changed. Everything else follows the profile. */
export type TargetEdits = Partial<Nutrition & { steps: number }>;
export type Note =
  | 'minimumCalories'
  | 'goalReached'
  | 'underweight'
  | 'underweightEdited'
  | 'under18'
  | 'professionalAdvice';
/** `nutrition` is null when Photo Gym only tracks food and must not suggest amounts. */
export type Targets = { nutrition: Nutrition | null; steps: number; notes: Note[] };

/** For people who only track. */
export const DEFAULT_STEPS = 8000;
const STEPS: Record<Activity, number> = { low: 6000, light: 7000, moderate: 8000, high: 10000 };

export const EDIT_LIMITS = {
  calories: { min: 1200, max: 6000 },
  proteinG: { min: 0, max: 1000 },
  carbsG: { min: 0, max: 1000 },
  fatG: { min: 0, max: 1000 },
  steps: { min: 1000, max: 50000 },
} as const;

// Common rules of thumb. They are estimates, and the screens say so.
const ACTIVITY_FACTOR: Record<Activity, number> = {
  low: 1.2,
  light: 1.375,
  moderate: 1.55,
  high: 1.725,
};
/** Without a goal weight. */
const GOAL_FACTOR: Record<Goal, number> = { lose: 0.85, maintain: 1, gain: 1.1 };
/** Shares of the body weight that are still to go. */
const NEAR = 0.05;
const FAR = 0.1;
const PROTEIN_G_PER_KG = 1.6;
const MAX_PROTEIN_SHARE = 0.35;
const FAT_SHARE = 0.3;
const UNDERWEIGHT_BMI = 18.5;

/** "Other" gets the higher minimum, which is safe for everyone. */
export const minimumCalories = (sex: Sex) => (sex === 'female' ? 1200 : 1500);

/** What the formula adds for each sex. "Other" is in the middle of the two. */
const SEX_CALORIES: Record<Sex, number> = { male: 5, female: -161, other: -78 };

export function isTargetEdits(value: unknown): value is TargetEdits {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const edits = value as Record<string, unknown>;
  return (Object.keys(EDIT_LIMITS) as (keyof typeof EDIT_LIMITS)[]).every(
    (key) => edits[key] === undefined || isWithin(edits[key], EDIT_LIMITS[key]),
  );
}

/** Mifflin-St Jeor estimate of the calories used at rest. */
export const restingCalories = ({ weightKg, heightCm, sex }: Profile, age: number) =>
  10 * weightKg + 6.25 * heightCm - 5 * age + SEX_CALORIES[sex];

/** A goal weight that is near needs less change than one that is far away. */
function planFor(goal: Goal, weightKg: number, goalKg: number | null) {
  if (goal === 'maintain' || goalKg === null) return { factor: GOAL_FACTOR[goal], moreSteps: 0 };
  const toGo = (goal === 'lose' ? weightKg - goalKg : goalKg - weightKg) / weightKg;
  if (toGo <= 0) return { factor: 1, moreSteps: 0, reached: true };
  if (goal === 'gain') return { factor: toGo <= NEAR ? 1.05 : 1.1, moreSteps: 0 };
  if (toGo <= NEAR) return { factor: 0.9, moreSteps: 0 };
  return toGo <= FAR ? { factor: 0.85, moreSteps: 1000 } : { factor: 0.8, moreSteps: 2000 };
}

export function getTargets(
  profile: Profile,
  edits: TargetEdits,
  today: Date,
  goalKg: number | null = null,
): Targets {
  const age = currentAge(profile, today);

  const reasons: Note[] = [];
  if (age < 18) reasons.push('under18');
  if (profile.needsProfessionalAdvice) reasons.push('professionalAdvice');
  if (reasons.length > 0) {
    return { nutrition: null, steps: edits.steps ?? DEFAULT_STEPS, notes: reasons };
  }

  const notes: Note[] = [];
  const bmi = profile.weightKg / (profile.heightCm / 100) ** 2;
  let goal = profile.goal;
  if (goal === 'lose' && bmi < UNDERWEIGHT_BMI) {
    goal = 'maintain';
    // An edited number may not keep the weight steady, so it must not say that it does.
    notes.push(edits.calories === undefined ? 'underweight' : 'underweightEdited');
  }

  const { factor, moreSteps, reached } = planFor(goal, profile.weightKg, goalKg);
  // An edited number may not keep the weight steady.
  if (reached && edits.calories === undefined) notes.push('goalReached');
  const steps = edits.steps ?? STEPS[profile.activity] + moreSteps;

  const minimum = minimumCalories(profile.sex);
  const estimate =
    restingCalories(profile, age) * ACTIVITY_FACTOR[profile.activity] * factor;
  const wanted = edits.calories ?? Math.round(estimate / 10) * 10;
  const calories = Math.max(wanted, minimum);
  if (wanted < minimum) notes.push('minimumCalories');

  const proteinG =
    edits.proteinG ??
    Math.round(Math.min(PROTEIN_G_PER_KG * profile.weightKg, (calories * MAX_PROTEIN_SHARE) / 4));
  const fatG = edits.fatG ?? Math.round((calories * FAT_SHARE) / 9);
  const carbsG =
    edits.carbsG ?? Math.max(0, Math.round((calories - proteinG * 4 - fatG * 9) / 4));

  return { nutrition: { calories, proteinG, carbsG, fatG }, steps, notes };
}
