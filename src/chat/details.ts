import type { Nutrient, Total } from '@/foods/food';
import type { Diet, Goal, Profile } from '@/nutrition/profile';
import type { Targets } from '@/nutrition/targets';

export type DetailsInput = {
  profile: Profile | null;
  targets: Targets | null;
  totals: Record<Nutrient, Total>;
  /** How many foods are logged today. */
  entries: number;
  steps: number | null;
  time: Date;
};

const GOALS: Record<Goal, string> = {
  lose: 'lose weight',
  maintain: 'keep weight steady',
  gain: 'gain weight',
};
const DIETS: Record<Diet, string> = {
  none: 'no specific diet',
  mediterranean: 'Mediterranean',
  flexitarian: 'flexitarian, mostly plants',
  vegetarian: 'vegetarian',
  eggetarian: 'vegetarian with eggs',
  vegan: 'vegan',
  pescatarian: 'pescatarian',
};

const count = (n: number) => Math.round(n).toLocaleString('en');
const pad = (n: number) => String(n).padStart(2, '0');
/** Own words must stay on their line and cannot end the block they are sent in. */
const oneLine = (text: string) => text.replace(/[<>]/g, '').replace(/\s+/g, ' ').trim();

function aboutPerson(profile: Profile, { nutrition, steps, notes }: Targets): string[] {
  const underweight = notes.includes('underweight') || notes.includes('underweightEdited');
  const lines = ['About the person:'];
  if (nutrition) lines.push(`- Goal: ${GOALS[underweight ? 'maintain' : profile.goal]}`);
  if (underweight) lines.push('- Do not suggest losing weight.');
  lines.push(`- Diet: ${DIETS[profile.diet]}`);
  if (profile.allergies.length > 0) {
    lines.push(`- Allergies: ${profile.allergies.map(oneLine).join(', ')}`);
  }
  const targets = nutrition
    ? [
        `${count(nutrition.calories)} kcal`,
        `${count(nutrition.proteinG)} g protein`,
        `${count(nutrition.carbsG)} g carbs`,
        `${count(nutrition.fatG)} g fat`,
      ]
    : [];
  lines.push(`- Daily targets: ${[...targets, `${count(steps)} steps`].join(', ')}`);
  if (!nutrition) {
    lines.push(
      '- Photo Gym sets no calorie target for this person. Do not suggest calorie amounts, eating less or losing weight. Suggest a doctor or dietitian for food goals.',
    );
  }
  return lines;
}

function aboutToday({ totals, entries, steps, time }: DetailsInput): string[] {
  const amount = (key: Nutrient, unit: string) =>
    `${totals[key].atLeast ? 'at least ' : ''}${count(totals[key].value)} ${unit}`;
  const food =
    entries === 0
      ? 'nothing logged yet'
      : [
          amount('calories', 'kcal'),
          amount('proteinG', 'g protein'),
          amount('carbsG', 'g carbs'),
          amount('fatG', 'g fat'),
          amount('sugarsG', 'g sugars'),
        ].join(', ');
  const lines = [
    `Today so far (${pad(time.getHours())}:${pad(time.getMinutes())}):`,
    `- Food: ${food}`,
  ];
  if (steps !== null) lines.push(`- Steps: ${count(steps)}`);
  return lines;
}

/**
 * Everything chat tells the AI about the person, word for word as the page shows it. Never the
 * age, body, sex, food names, past days, or why someone has no calorie target.
 */
export function describeDetails(input: DetailsInput): string {
  const { profile, targets, entries, steps } = input;
  if (profile && targets) {
    return [...aboutPerson(profile, targets), ...aboutToday(input)].join('\n');
  }
  return entries > 0 || steps !== null ? aboutToday(input).join('\n') : '';
}
