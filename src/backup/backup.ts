import { isModels, isProviderOrNull } from '@/ai/providers';
import { isMeal, type Meal } from '@/diary/diaryStore';
import { isFood, MAX_AMOUNT, NUTRIENTS, type Food } from '@/foods/food';
import { isLanguage } from '@/i18n/languages';
import { isDateString, isProfile, isWithin, LIMITS } from '@/nutrition/profile';
import { isTargetEdits } from '@/nutrition/targets';
import { isUnits } from '@/nutrition/units';
import type { Db } from '@/storage/db';
import { isGoal, type Weight } from '@/weight/weight';
import { isExercise, type Exercise } from '@/workouts/exercises';
import { isWorkout, isWorkoutExercises, LIMITS as WORKOUT_LIMITS, type FinishedWorkout, type WorkoutExercise } from '@/workouts/workout';

/** Goes up when an older app could no longer read the file. */
const FORMAT = 1;

type DiaryRow = { date: string; meal: Meal; food: Food; amount: number; createdAt: string };
type FoodRow = {
  source: 'own' | 'packaged';
  barcode: string | null;
  food: Food;
  savedAt: string;
};
type StepRow = { date: string; steps: number | null; startsAt: number; endsAt: number };
type WorkoutRow = FinishedWorkout & { date: string };
type RoutineRow = { name: string; exercises: WorkoutExercise[] };
type ChatRow = { from: 'person' | 'ai'; text: string; usedDetails: boolean; sentAt: string };

/** Everything the person entered or collected. Never an AI key. */
export type Backup = {
  app: 'gymapp';
  format: typeof FORMAT;
  /** ISO time. */
  madeAt: string;
  settings: Record<string, unknown>;
  diary: DiaryRow[];
  foods: FoodRow[];
  steps: StepRow[];
  weights: Weight[];
  chat: ChatRow[];
  workouts: WorkoutRow[];
  routines: RoutineRow[];
  ownExercises: Exercise[];
};

/**
 * The only settings in a backup, with their checks. Agreements to send data to a company are left
 * out on purpose: they belong to the phone where they were given.
 */
const SETTINGS: Record<string, (value: unknown) => boolean> = {
  profile: isProfile,
  units: isUnits,
  targetEdits: isTargetEdits,
  goalWeight: isGoal,
  setupSkipped: (value) => typeof value === 'boolean',
  aiProvider: isProviderOrNull,
  aiModels: isModels,
  language: isLanguage,
};
export const SAVED_SETTINGS = Object.keys(SETTINGS);

type Unknown<T> = Record<keyof T, unknown>;
const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isTime = (value: unknown): value is string =>
  typeof value === 'string' && !Number.isNaN(Date.parse(value));
const isCount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0;

/** Far above anything real. Larger numbers only come from an edited file and break the charts. */
const MOST_STEPS = 1_000_000;
const MOST_NUTRIENTS = 1_000_000;

const isRealFood = (value: unknown): value is Food =>
  isFood(value) &&
  isWithin(value.per, { min: 0.001, max: MOST_NUTRIENTS }) &&
  NUTRIENTS.every((key) => (value.nutrients[key] ?? 0) <= MOST_NUTRIENTS);

const isDiaryRow = (row: Unknown<DiaryRow>) =>
  isDateString(row.date) &&
  typeof row.meal === 'string' &&
  isMeal(row.meal) &&
  isRealFood(row.food) &&
  isCount(row.amount) &&
  row.amount > 0 &&
  row.amount <= MAX_AMOUNT &&
  isTime(row.createdAt);

const isFoodRow = (row: Unknown<FoodRow>) =>
  (row.source === 'own' || row.source === 'packaged') &&
  (row.barcode === null || typeof row.barcode === 'string') &&
  isRealFood(row.food) &&
  isTime(row.savedAt);

const isStepRow = (row: Unknown<StepRow>) =>
  isDateString(row.date) &&
  (row.steps === null || isWithin(row.steps, { min: 0, max: MOST_STEPS })) &&
  isCount(row.startsAt) &&
  isCount(row.endsAt) &&
  row.startsAt < row.endsAt;

const isWeightRow = (row: Unknown<Weight>) =>
  isDateString(row.date) && isWithin(row.kg, LIMITS.weightKg);

const isChatRow = (row: Unknown<ChatRow>) =>
  (row.from === 'person' || row.from === 'ai') &&
  typeof row.text === 'string' &&
  typeof row.usedDetails === 'boolean' &&
  isTime(row.sentAt);

const isWorkoutRow = (row: Unknown<WorkoutRow>) =>
  isDateString(row.date) && row.endedAt !== null && isWorkout(row);

const isRoutineRow = (row: Unknown<RoutineRow>) =>
  typeof row.name === 'string' &&
  row.name.length <= WORKOUT_LIMITS.text &&
  isWorkoutExercises(row.exercises);

type Parts = Omit<Backup, 'app' | 'format' | 'madeAt'>;
type UncheckedParts = { settings: Record<string, unknown> } & Record<
  Exclude<keyof Parts, 'settings'>,
  unknown[]
>;

/** Keeps what is right and counts the rest. */
function check(parts: UncheckedParts): { parts: Parts; leftOut: number } {
  let leftOut = 0;
  const keep = <T>(rows: unknown[], isRow: (row: Unknown<T>) => boolean): T[] => {
    const good = rows.filter((row) => isObject(row) && isRow(row as Unknown<T>)) as T[];
    leftOut += rows.length - good.length;
    return good;
  };
  const settings: Parts['settings'] = {};
  for (const [key, isValid] of Object.entries(SETTINGS)) {
    const value = parts.settings[key];
    if (value === undefined) continue;
    if (isValid(value)) settings[key] = value;
    else leftOut++;
  }
  return {
    parts: {
      settings,
      diary: keep<DiaryRow>(parts.diary, isDiaryRow),
      foods: keep<FoodRow>(parts.foods, isFoodRow),
      steps: keep<StepRow>(parts.steps, isStepRow),
      weights: keep<Weight>(parts.weights, isWeightRow),
      chat: keep<ChatRow>(parts.chat, isChatRow),
      workouts: keep<WorkoutRow>(parts.workouts, isWorkoutRow),
      routines: keep<RoutineRow>(parts.routines, isRoutineRow),
      ownExercises: keep<Exercise>(parts.ownExercises, isExercise),
    },
    leftOut,
  };
}

/** Damaged text becomes a word that no check accepts. */
function parse(json: string): unknown {
  try {
    return JSON.parse(json);
  } catch {
    return 'damaged';
  }
}

export async function makeBackup(
  db: Db,
  now: Date,
): Promise<{ backup: Backup; leftOut: number }> {
  let found: UncheckedParts | null = null;
  // One transaction, so that all parts are from the same moment.
  await db.withExclusiveTransactionAsync(async (txn) => {
    const settings = await txn.getAllAsync<{ key: string; value: string }>(
      'SELECT key, value FROM settings',
    );
    const diary = await txn.getAllAsync<{ food: string }>(
      'SELECT date, meal, food, amount, created_at AS createdAt FROM diary_entries ORDER BY id',
    );
    const foods = await txn.getAllAsync<{ food: string }>(
      'SELECT source, barcode, food, saved_at AS savedAt FROM foods ORDER BY id',
    );
    const steps = await txn.getAllAsync<object>(
      'SELECT date, steps, starts_at AS startsAt, ends_at AS endsAt FROM step_days ORDER BY date',
    );
    const weights = await txn.getAllAsync<object>('SELECT date, kg FROM weights ORDER BY date');
    const chat = await txn.getAllAsync<{ usedDetails: number }>(
      `SELECT sender AS "from", text, used_details AS usedDetails, sent_at AS sentAt
       FROM chat_messages ORDER BY id`,
    );
    const workouts = await txn.getAllAsync<{ exercises: string }>(
      `SELECT date, started_at AS startedAt, ended_at AS endedAt, title, exercises
       FROM workouts ORDER BY id`,
    );
    const routines = await txn.getAllAsync<{ exercises: string }>(
      'SELECT name, exercises FROM routines ORDER BY id',
    );
    const ownExercises = await txn.getAllAsync<{ exercise: string }>(
      'SELECT exercise FROM own_exercises ORDER BY rowid',
    );
    const withExercises = (row: { exercises: string }) => ({
      ...row,
      exercises: parse(row.exercises),
    });
    found = {
      settings: Object.fromEntries(settings.map(({ key, value }) => [key, parse(value)])),
      diary: diary.map((row) => ({ ...row, food: parse(row.food) })),
      foods: foods.map((row) => ({ ...row, food: parse(row.food) })),
      steps,
      weights,
      chat: chat.map((row) => ({ ...row, usedDetails: row.usedDetails === 1 })),
      workouts: workouts.map(withExercises),
      routines: routines.map(withExercises),
      ownExercises: ownExercises.map(({ exercise }) => parse(exercise)),
    };
  });
  if (!found) throw new Error('Nothing was read');
  const { parts, leftOut } = check(found);
  return {
    backup: { app: 'gymapp', format: FORMAT, madeAt: now.toISOString(), ...parts },
    leftOut,
  };
}

export type ReadResult =
  | { ok: true; backup: Backup; leftOut: number }
  | { ok: false; reason: 'notABackup' | 'newer' };

/** Never trusts the file: it may be cut off, edited, or something else entirely. */
export function readBackup(text: string): ReadResult {
  const no = { ok: false, reason: 'notABackup' } as const;
  const file = parse(text);
  if (!isObject(file) || file.app !== 'gymapp') return no;
  if (isCount(file.format) && file.format > FORMAT) return { ok: false, reason: 'newer' };
  const { settings, diary, foods, steps, weights, chat, madeAt } = file;
  // Backups from before workouts do not have these.
  const { workouts = [], routines = [], ownExercises = [] } = file;
  if (
    file.format !== FORMAT ||
    !isTime(madeAt) ||
    !isObject(settings) ||
    !Array.isArray(diary) ||
    !Array.isArray(foods) ||
    !Array.isArray(steps) ||
    !Array.isArray(weights) ||
    !Array.isArray(chat) ||
    !Array.isArray(workouts) ||
    !Array.isArray(routines) ||
    !Array.isArray(ownExercises)
  ) {
    return no;
  }
  const { parts, leftOut } = check({
    settings, diary, foods, steps, weights, chat, workouts, routines, ownExercises,
  });
  return { ok: true, backup: { app: 'gymapp', format: FORMAT, madeAt, ...parts }, leftOut };
}

export type Contents = {
  madeAt: string;
  hasProfile: boolean;
  diaryDays: number;
  ownFoods: number;
  stepDays: number;
  weights: number;
  chatMessages: number;
  workouts: number;
};

export const describeContents = (backup: Backup): Contents => ({
  madeAt: backup.madeAt,
  hasProfile: backup.settings.profile !== undefined,
  diaryDays: new Set(backup.diary.map(({ date }) => date)).size,
  ownFoods: backup.foods.filter(({ source }) => source === 'own').length,
  stepDays: backup.steps.filter(({ steps }) => steps !== null).length,
  weights: backup.weights.length,
  chatMessages: backup.chat.length,
  workouts: backup.workouts.length,
});
