export const NUTRIENTS = ['calories', 'proteinG', 'carbsG', 'sugarsG', 'fatG'] as const;
export type Nutrient = (typeof NUTRIENTS)[number];
/** Null means unknown, which is never the same as zero. */
export type Nutrients = Record<Nutrient, number | null>;

const UNITS = ['g', 'ml', 'serving'] as const;
export type Unit = (typeof UNITS)[number];
const SOURCES = ['basic', 'packaged', 'own', 'ai'] as const;

/** `amount` is in the food's unit. */
export type Portion = { label: string; amount: number };

export type Food = {
  name: string;
  brand: string | null;
  source: (typeof SOURCES)[number];
  barcode: string | null;
  unit: Unit;
  /** How many units the nutrients are for, such as 100 g or 1 serving. */
  per: number;
  nutrients: Nutrients;
  portions: Portion[];
  /** The nutrients describe the prepared food, not the dry product in the packet. */
  prepared: boolean;
};

/** `atLeast` means something unknown was left out, so the real total may be higher. */
export type Total = { value: number; atLeast: boolean };

export const MAX_AMOUNT = 10000;

const isPositive = (value: unknown) =>
  typeof value === 'number' && Number.isFinite(value) && value > 0;

const isTextOrNull = (value: unknown) => value === null || typeof value === 'string';

function isPortion(value: unknown): value is Portion {
  const portion = value as Portion | null;
  return typeof portion?.label === 'string' && isPositive(portion.amount);
}

export function isFood(value: unknown): value is Food {
  if (typeof value !== 'object' || value === null) return false;
  const f = value as Record<keyof Food, unknown>;
  const nutrients = f.nutrients as Record<string, unknown> | null | undefined;
  return (
    typeof f.name === 'string' &&
    f.name.trim() !== '' &&
    isTextOrNull(f.brand) &&
    isTextOrNull(f.barcode) &&
    (SOURCES as readonly unknown[]).includes(f.source) &&
    (UNITS as readonly unknown[]).includes(f.unit) &&
    isPositive(f.per) &&
    NUTRIENTS.every((key) => {
      const n = nutrients?.[key];
      return n === null || n === 0 || isPositive(n);
    }) &&
    Array.isArray(f.portions) &&
    f.portions.every(isPortion) &&
    typeof f.prepared === 'boolean'
  );
}

const mapNutrients = <T>(make: (key: Nutrient) => T) =>
  Object.fromEntries(NUTRIENTS.map((key) => [key, make(key)])) as Record<Nutrient, T>;

/** Not rounded, so totals stay exact. Round only when showing a number. */
export const nutrientsFor = (food: Food, amount: number): Nutrients =>
  mapNutrients((key) => {
    const value = food.nutrients[key];
    return value === null ? null : (value * amount) / food.per;
  });

export const addUp = (items: Nutrients[]): Record<Nutrient, Total> =>
  mapNutrients((key) => ({
    value: items.reduce((sum, item) => sum + (item[key] ?? 0), 0),
    atLeast: items.some((item) => item[key] === null),
  }));
