import type { Db } from '@/storage/db';

import type { Food } from './food';
import { parseFood } from './parseFood';

export type SavedFood = { id: number; food: Food };

/** Enough entries to find different foods without reading the whole diary. */
const RECENT_ENTRIES = 300;

export async function listOwnFoods(db: Db): Promise<SavedFood[]> {
  const rows = await db.getAllAsync<{ id: number; food: string }>(
    "SELECT id, food FROM foods WHERE source = 'own'",
  );
  return rows
    .flatMap(({ id, food: json }) => {
      const food = parseFood(json);
      return food ? [{ id, food }] : [];
    })
    .sort((a, b) => a.food.name.localeCompare(b.food.name));
}

/** A food with the same source and barcode is replaced. */
async function insertFood(db: Db, food: Food, savedAt: Date): Promise<void> {
  await db.runAsync(
    `INSERT INTO foods (source, barcode, food, saved_at) VALUES (?, ?, ?, ?)
     ON CONFLICT (source, barcode) WHERE barcode IS NOT NULL
     DO UPDATE SET food = excluded.food, saved_at = excluded.saved_at`,
    food.source,
    food.barcode,
    JSON.stringify(food),
    savedAt.toISOString(),
  );
}

/** Pass the id to change a food that is already saved. */
export async function saveOwnFood(db: Db, food: Food, id?: number): Promise<void> {
  if (id === undefined) return insertFood(db, food, new Date());
  await db.runAsync(
    "UPDATE foods SET barcode = ?, food = ? WHERE id = ? AND source = 'own'",
    food.barcode,
    JSON.stringify(food),
    id,
  );
}

export async function deleteOwnFood(db: Db, id: number): Promise<void> {
  await db.runAsync("DELETE FROM foods WHERE id = ? AND source = 'own'", id);
}

export const keepPackagedFood = (db: Db, food: Food, now: Date) => insertFood(db, food, now);

/** A food the person typed in wins over a downloaded one. */
export async function findSavedByBarcode(
  db: Db,
  barcode: string,
): Promise<{ food: Food; savedAt: Date } | null> {
  const rows = await db.getAllAsync<{ food: string; saved_at: string }>(
    "SELECT food, saved_at FROM foods WHERE barcode = ? ORDER BY source = 'own' DESC",
    barcode,
  );
  for (const row of rows) {
    const food = parseFood(row.food);
    if (food) return { food, savedAt: new Date(row.saved_at) };
  }
  return null;
}

/**
 * Entries hold a copy, so take the numbers the person may have corrected since.
 * Keeps the copy when it is not certain which saved food it came from.
 */
function findCorrected(eaten: Food, own: SavedFood[]): Food {
  const same = own.filter(({ food }) =>
    eaten.barcode ? food.barcode === eaten.barcode : food.name === eaten.name,
  );
  return same.length === 1 ? same[0].food : eaten;
}

/** Different foods from the diary, newest first. */
export async function listRecentFoods(db: Db, limit: number): Promise<Food[]> {
  const [rows, own] = await Promise.all([
    db.getAllAsync<{ food: string }>(
      'SELECT food FROM diary_entries ORDER BY id DESC LIMIT ?',
      RECENT_ENTRIES,
    ),
    listOwnFoods(db),
  ]);
  const recent = new Map<string, Food>();
  for (const row of rows) {
    const eaten = parseFood(row.food);
    if (!eaten) continue;
    const food = eaten.source === 'own' ? findCorrected(eaten, own) : eaten;
    const key = JSON.stringify([food.source, food.barcode ?? food.name, food.brand]);
    if (!recent.has(key)) recent.set(key, food);
    if (recent.size === limit) break;
  }
  return [...recent.values()];
}
