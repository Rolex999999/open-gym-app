import { readDate } from '@/diary/dates';
import type { Diet } from '@/nutrition/profile';

type Kind = 'meat' | 'fish' | 'egg' | 'dairy' | 'plant';
type Group = Kind | 'soy' | 'chicken';

/** `groups` holds the kind, plus what else an allergy can rule it out by. */
const FOODS: readonly { name: string; groups: readonly Group[] }[] = [
  { name: 'chicken', groups: ['meat', 'chicken'] },
  { name: 'eggs', groups: ['egg'] },
  { name: 'lentils (dal)', groups: ['plant'] },
  { name: 'fish', groups: ['fish'] },
  { name: 'paneer', groups: ['dairy'] },
  { name: 'chickpeas (chana)', groups: ['plant'] },
  { name: 'tofu', groups: ['plant', 'soy'] },
  { name: 'plain yogurt (curd)', groups: ['dairy'] },
  { name: 'kidney beans (rajma)', groups: ['plant'] },
  { name: 'soy chunks', groups: ['plant', 'soy'] },
];

const NOT_EATEN: Record<Diet, readonly Group[]> = {
  none: [],
  mediterranean: [],
  flexitarian: [],
  pescatarian: ['meat'],
  eggetarian: ['meat', 'fish'],
  vegetarian: ['meat', 'fish', 'egg'],
  vegan: ['meat', 'fish', 'egg', 'dairy'],
};

/** Foods a diet has less of. Offered only when nothing else is left. */
const LESS_OF: Partial<Record<Diet, readonly Group[]>> = {
  mediterranean: ['meat'],
  flexitarian: ['meat', 'fish'],
};

/** What each word in an allergy rules out. An empty list means none of the foods above. */
const WORDS = new Map<string, readonly Group[]>(
  (
    [
      ['milk lactose dairy casein whey cheese paneer curd yogurt yoghurt', ['dairy']],
      ['legume pulse bean lentil chickpea gram dal chana rajma', ['plant']],
      ['soy soya soybean tofu', ['soy']],
      ['egg', ['egg']],
      ['fish seafood', ['fish']],
      ['chicken poultry meat', ['chicken']],
      [
        'gluten wheat barley rye oat celery mustard sesame kiwi banana strawberry tomato garlic onion mushroom corn maize coconut shellfish shrimp prawn crab nut tree peanut almond cashew walnut',
        [],
      ],
      ['allergy allergic intolerant intolerance severe mild no all any and or to free product', []],
    ] as const
  ).flatMap(([words, groups]) => words.split(' ').map((word) => [word, groups] as const)),
);

const singulars = (word: string) => [
  word,
  word.replace(/s$/, ''),
  word.replace(/es$/, ''),
  word.replace(/ies$/, 'y'),
];

/** Null when a word is not known, since it could mean any food. */
function ruledOut(allergy: string): Group[] | null {
  const words = allergy.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu);
  if (!words) return null;
  const groups = words.map((word) => singulars(word).map((w) => WORDS.get(w)).find(Boolean));
  return groups.includes(undefined) ? null : groups.flatMap((group) => group ?? []);
}

const SHOWN = 3;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Up to three foods with protein that fit the diet and allergies. They change every day. */
export function proteinFoods(diet: Diet, allergies: readonly string[], date: string): string[] {
  const avoided = [...NOT_EATEN[diet]];
  for (const allergy of allergies) {
    const groups = ruledOut(allergy);
    if (!groups) return [];
    avoided.push(...groups);
  }
  const without = (foods: typeof FOODS, groups: readonly Group[]) =>
    foods.filter((food) => !food.groups.some((group) => groups.includes(group)));
  const eaten = without(FOODS, avoided);
  const best = without(eaten, LESS_OF[diet] ?? []);
  const allowed = best.length > 0 ? best : eaten;
  const start = Math.round(readDate(date).getTime() / DAY_MS);
  return allowed
    .slice(0, SHOWN)
    .map((_, i) => allowed[(start + i) % allowed.length].name);
}
