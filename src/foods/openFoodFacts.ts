import { APP_VERSION, REPO_URL } from '@/about';
import type { Db } from '@/storage/db';

import { readBarcode } from './barcode';
import type { Food, Nutrients } from './food';
import { findSavedByBarcode, keepPackagedFood } from './foodStore';

const PRODUCT_URL = 'https://world.openfoodfacts.org/api/v3.6/product';
const PRODUCT_FIELDS =
  'code,product_name,brands,serving_size,serving_quantity,serving_quantity_unit,nutrition';
const SEARCH_URL = 'https://search.openfoodfacts.org/search';
const USER_AGENT = `PhotoGym/${APP_VERSION} (Android; +${REPO_URL})`;

const TIMEOUT_MS = 10_000;
const KEEP_FOR_MS = 30 * 24 * 60 * 60 * 1000;
const KJ_PER_KCAL = 4.184;
/** Pure fat has 900 kcal per 100 g, so more than that is a mistake. */
const MAX_KCAL = 900;

export type SearchHit = { barcode: string; name: string; brand: string | null };

export type Lookup =
  | { kind: 'found'; food: Food }
  | { kind: 'missing' }
  /** Known, but without usable calories. */
  | { kind: 'incomplete'; name: string | null };

export class FoodServiceError extends Error {
  constructor(readonly reason: 'offline' | 'busy' | 'failed') {
    super(`Open Food Facts: ${reason}`);
    this.name = 'FoodServiceError';
  }
}

type Json = Record<string, unknown>;

const asObject = (value: unknown): Json =>
  typeof value === 'object' && value !== null ? (value as Json) : {};

const asText = (value: unknown): string | null =>
  typeof value === 'string' && value.trim() !== '' ? value.trim() : null;

async function getJson(url: string, signal?: AbortSignal): Promise<Json> {
  const controller = new AbortController();
  const stop = () => controller.abort();
  const timer = setTimeout(stop, TIMEOUT_MS);
  signal?.addEventListener('abort', stop);
  let status: number;
  let text: string;
  try {
    const response = await fetch(url, {
      headers: { 'User-Agent': USER_AGENT },
      signal: controller.signal,
    });
    status = response.status;
    text = await response.text();
  } catch {
    throw new FoodServiceError('offline');
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', stop);
  }

  if (status === 429 || status === 503) throw new FoodServiceError('busy');
  // An unknown barcode is a normal answer with status 404.
  if (status >= 400 && status !== 404) throw new FoodServiceError('failed');
  try {
    const value: unknown = JSON.parse(text);
    if (typeof value === 'object' && value !== null) return value as Json;
  } catch {
    // Not JSON, such as the sign-in page of a public Wi-Fi network.
  }
  throw new FoodServiceError('failed');
}

/** Volunteers type these in, so anything impossible counts as unknown. */
function readNutrients(raw: Json): Nutrients {
  const read = (key: string, unit: string, max: number) => {
    const { value: typed, value_computed: computed, unit: actualUnit } = asObject(raw[key]);
    const value = typed ?? computed;
    return typeof value === 'number' && actualUnit === unit && value >= 0 && value <= max
      ? value
      : null;
  };
  const kj = read('energy-kj', 'kJ', MAX_KCAL * KJ_PER_KCAL);
  return {
    calories: read('energy-kcal', 'kcal', MAX_KCAL) ?? (kj === null ? null : kj / KJ_PER_KCAL),
    proteinG: read('proteins', 'g', 100),
    carbsG: read('carbohydrates', 'g', 100),
    sugarsG: read('sugars', 'g', 100),
    fatG: read('fat', 'g', 100),
  };
}

/**
 * The combined numbers are usually per 100 g, even for drinks. 100 ml can weigh more or less than
 * that, so something served in ml uses its own numbers per 100 ml, or else stays in grams.
 */
function chooseSet(nutrition: Json, inMl: boolean): Json {
  const combined = asObject(nutrition.aggregated_set);
  if (!inMl || !Array.isArray(nutrition.input_sets)) return combined;
  const perMl = nutrition.input_sets
    .map(asObject)
    .find(
      (set) =>
        set.per === '100ml' &&
        set.preparation === combined.preparation &&
        readNutrients(asObject(set.nutrients)).calories !== null,
    );
  return perMl ?? combined;
}

function readProduct(barcode: string, product: Json): Lookup {
  const name = asText(product.product_name);
  const brand = asText(product.brands);
  const servingUnit = asText(product.serving_quantity_unit)?.toLowerCase();
  const set = chooseSet(asObject(product.nutrition), servingUnit === 'ml');
  const per = asText(set.per)?.replace(/\s/g, '');
  const nutrients = readNutrients(asObject(set.nutrients));
  if ((per !== '100g' && per !== '100ml') || nutrients.calories === null) {
    return { kind: 'incomplete', name: name ?? brand };
  }

  const unit = per === '100ml' ? 'ml' : 'g';
  const serving = Number(product.serving_quantity);
  const hasServing = serving > 0 && Number.isFinite(serving) && servingUnit === unit;
  return {
    kind: 'found',
    food: {
      name: name ?? brand ?? 'Unnamed product',
      brand,
      source: 'packaged',
      barcode,
      unit,
      per: 100,
      nutrients,
      portions: hasServing
        ? [{ label: asText(product.serving_size) ?? '1 serving', amount: serving }]
        : [],
      prepared: set.preparation === 'prepared',
    },
  };
}

/** Sends only the barcode to Open Food Facts. */
export async function lookupBarcode(barcode: string, signal?: AbortSignal): Promise<Lookup> {
  const reply = await getJson(
    `${PRODUCT_URL}/${encodeURIComponent(barcode)}.json?fields=${PRODUCT_FIELDS}`,
    signal,
  );
  if (asObject(reply.result).id === 'product_not_found') return { kind: 'missing' };
  if (typeof reply.product !== 'object' || reply.product === null) {
    throw new FoodServiceError('failed');
  }
  return readProduct(barcode, asObject(reply.product));
}

/** Sends only the search words to Open Food Facts. Results come without nutrients. */
export async function searchPackagedFoods(
  query: string,
  signal?: AbortSignal,
): Promise<SearchHit[]> {
  const words = encodeURIComponent(query.trim());
  const { hits } = await getJson(
    `${SEARCH_URL}?q=${words}&page_size=20&fields=code,product_name,brands`,
    signal,
  );
  if (!Array.isArray(hits)) throw new FoodServiceError('failed');
  return hits.map(asObject).flatMap((hit) => {
    const barcode = readBarcode(String(hit.code));
    const name = asText(hit.product_name);
    if (!barcode || !name) return [];
    const firstBrand = Array.isArray(hit.brands) ? hit.brands[0] : hit.brands;
    // Brands come with a language in front, such as "xx:maggi".
    const brand = asText(firstBrand)?.replace(/^[a-z]{2}:/, '') ?? null;
    return [{ barcode, name, brand }];
  });
}

/** Uses the copy on this phone for 30 days, and after that whenever a new answer cannot be had. */
export async function findPackagedFood(
  db: Db,
  barcode: string,
  now: Date,
  signal?: AbortSignal,
): Promise<Lookup> {
  const saved = await findSavedByBarcode(db, barcode);
  const copy: Lookup | null = saved && { kind: 'found', food: saved.food };
  if (saved && copy) {
    const age = Math.abs(now.getTime() - saved.savedAt.getTime());
    if (saved.food.source === 'own' || age <= KEEP_FOR_MS) return copy;
  }

  let result: Lookup;
  try {
    result = await lookupBarcode(barcode, signal);
  } catch (error) {
    if (copy) return copy;
    throw error;
  }
  if (result.kind !== 'found') return copy ?? result;
  // The food can still be used now if the phone could not keep a copy.
  await keepPackagedFood(db, result.food, now).catch(() => {});
  return result;
}
