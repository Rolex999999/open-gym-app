import type { Food } from './food';
import { namesFor } from './names';

/** Name, nutrients per 100 g in the order of NUTRIENTS, then portion names and grams in turn. */
type PackedFood = [string, (number | null)[], (string | number)[]];

/** `main` holds the words before the first comma, such as "Egg" in "Egg, whole, raw". */
type Indexed = { food: Food; words: string[]; main: string[] };

/** Other names people use, and the word the list uses. */
const ALIASES: Record<string, string> = {
  roti: 'chappatti',
  chapati: 'chappatti',
  chapathi: 'chappatti',
  chapatti: 'chappatti',
  chappati: 'chappatti',
  dhal: 'dal',
  daal: 'dal',
  dahi: 'yogurt',
  curd: 'yogurt',
  chawal: 'rice',
  aloo: 'potato',
  anda: 'egg',
  murgh: 'chicken',
};

const splitWords = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .split(/[^\p{L}\p{M}\p{N}]+/u)
    .filter(Boolean);

/** The word, and what it may be without a plural ending, such as "eggs" and "egg". */
function formsOf(word: string): string[] {
  if (word.length < 4 || !word.endsWith('s') || word.endsWith('ss')) return [word];
  const forms = [word, word.slice(0, -1)];
  if (word.endsWith('ies')) forms.push(`${word.slice(0, -3)}y`);
  else if (word.endsWith('es')) forms.push(word.slice(0, -2));
  return forms;
}

/** Chinese and Japanese put no spaces between words, so there a word can start anywhere. */
const NO_SPACES = /[\u3040-\u30ff\u4e00-\u9fff]/;

const startsWithAny = (word: string | undefined, starts: string[]) =>
  word !== undefined &&
  starts.some((start) => (NO_SPACES.test(start) ? word.includes(start) : word.startsWith(start)));

function unpack([name, nutrients, portions]: PackedFood): Food {
  const [calories, proteinG, carbsG, sugarsG, fatG] = nutrients;
  return {
    name,
    brand: null,
    source: 'basic',
    barcode: null,
    unit: 'g',
    per: 100,
    nutrients: { calories, proteinG, carbsG, sugarsG, fatG },
    portions: Array.from({ length: portions.length / 2 }, (_, i) => ({
      label: String(portions[i * 2]),
      amount: Number(portions[i * 2 + 1]),
    })),
    prepared: false,
  };
}

let index: Indexed[] | null = null;

function getIndex(): Indexed[] {
  if (!index) {
    // Loaded on first use, so the list does not slow down opening the app.
    const packed: PackedFood[] = require('./basicFoods.json');
    index = packed.map((item) => {
      const food = unpack(item);
      return {
        food,
        words: splitWords(food.name),
        main: splitWords(food.name.split(',')[0]),
      };
    });
  }
  return index;
}

let byName: Map<string, Food> | null = null;

function findBasicFood(name: string): Food | undefined {
  byName ??= new Map(getIndex().map(({ food }) => [food.name, food]));
  return byName.get(name);
}

export const allBasicFoods = (): Food[] => getIndex().map(({ food }) => food);

/** Aliases also match while they are still being typed. */
const aliasesOf = (word: string) =>
  word.length < 3
    ? []
    : Object.keys(ALIASES)
        .filter((alias) => startsWithAny(alias, formsOf(word)))
        .map((alias) => ALIASES[alias]);

/** Every typed word must start a word in the name. */
export function matchesSearch(name: string, text: string): boolean {
  const words = splitWords(name);
  return splitWords(text)
    .map(formsOf)
    .every((forms) => words.some((word) => startsWithAny(word, forms)));
}

/** Lower is better. Null when the food does not match. */
function rank({ words, main }: Indexed, typed: string[]): number | null {
  const forms = typed.map(formsOf);
  if (forms.every((form) => words.some((word) => startsWithAny(word, form)))) {
    const startsTheName = forms.every((form, i) => startsWithAny(words[i], form));
    const wholeWords = forms.every((form) => words.some((word) => form.includes(word)));
    if (startsTheName && wholeWords) {
      if (words.length === typed.length) return 0;
      // The food itself comes before dishes: "Egg, whole", then "Egg, creamed", then "Egg burrito".
      if (main.length > typed.length) return 1.4;
      return words[main.length] === 'whole' ? 1 : 1.2;
    }
    if (wholeWords) return 2;
    return startsTheName ? 3 : 4;
  }
  const matches = typed.every((word, i) =>
    words.some((w) => startsWithAny(w, [...forms[i], ...aliasesOf(word)])),
  );
  return matches ? 5 : null;
}

function search(typed: string[], limit: number): Food[] {
  if (typed.length === 0) return [];
  return getIndex()
    .flatMap((item) => {
      const score = rank(item, typed);
      return score === null ? [] : [{ score, food: item.food }];
    })
    .sort((a, b) => a.score - b.score || a.food.name.length - b.food.name.length)
    .slice(0, limit)
    .map(({ food }) => food);
}

/** Foods with a name in the app's language, best first. */
export function searchLocalNames(text: string): Food[] {
  const typed = splitWords(text);
  if (typed.length === 0) return [];
  const found: { food: Food; score: number }[] = [];
  for (const [english, names] of namesFor()) {
    const scores = names.flatMap((name) => {
      const words = splitWords(name);
      if (!typed.every((word) => words.some((w) => startsWithAny(w, formsOf(word))))) return [];
      return words.length === typed.length && typed.every((word) => words.includes(word)) ? 0 : words.length;
    });
    const food = scores.length > 0 && findBasicFood(english);
    if (food) found.push({ food: { ...food, name: names[0] }, score: Math.min(...scores) });
  }
  return found.sort((a, b) => a.score - b.score).map(({ food }) => food);
}

/** In other languages, everyday foods come first, with the name people there use. */
export function searchBasicFoods(text: string, limit = 30): Food[] {
  const typed = splitWords(text);
  const local = searchLocalNames(text);
  const names = namesFor();
  const known = new Map(local.map((food) => [food.name, food]));
  const others = searchEnglish(typed, limit).map((food) => {
    const [shown] = names.get(food.name) ?? [];
    return shown ? { ...food, name: shown } : food;
  });
  return [...local, ...others.filter(({ name }) => !known.has(name))].slice(0, limit);
}

function searchEnglish(typed: string[], limit: number): Food[] {
  const found = search(typed, limit);
  // "2 eggs" means eggs, unless a name really has the number in it.
  return found.length > 0 ? found : search(typed.filter((word) => !/^\d+$/.test(word)), limit);
}
