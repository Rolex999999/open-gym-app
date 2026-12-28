import type { Food } from '@/foods/food';
import { parseFood } from '@/foods/parseFood';
import type { Db } from '@/storage/db';

export const MEALS = ['breakfast', 'lunch', 'dinner', 'snacks'] as const;
export type Meal = (typeof MEALS)[number];

/** Keeps its own copy of the food, so later edits to a food never change the past. */
export type Entry = { id: number; date: string; meal: Meal; food: Food; amount: number };
export type NewEntry = Omit<Entry, 'id'>;

/** `unreadable` counts damaged entries, so totals can say something is missing. */
export type Day = { entries: Entry[]; unreadable: number };

type Row = { id: number; date: string; meal: string; food: string; amount: number };

export const isMeal = (value: string): value is Meal => (MEALS as readonly string[]).includes(value);

export function mealFor(time: Date): Meal {
  const hour = time.getHours();
  if (hour < 11) return 'breakfast';
  if (hour < 16) return 'lunch';
  return hour >= 18 && hour < 23 ? 'dinner' : 'snacks';
}

function readRow({ id, date, meal, food: json, amount }: Row): Entry | null {
  const food = parseFood(json);
  return food && isMeal(meal) && amount > 0 ? { id, date, meal, food, amount } : null;
}

export async function getDay(db: Db, date: string): Promise<Day> {
  const rows = await db.getAllAsync<Row>(
    'SELECT id, date, meal, food, amount FROM diary_entries WHERE date = ? ORDER BY id',
    date,
  );
  const entries = rows.map(readRow).filter((entry) => entry !== null);
  return { entries, unreadable: rows.length - entries.length };
}

/** Days without entries are left out. Both ends are included. */
export async function getDays(db: Db, from: string, to: string): Promise<Map<string, Day>> {
  const rows = await db.getAllAsync<Row>(
    `SELECT id, date, meal, food, amount FROM diary_entries
     WHERE date BETWEEN ? AND ? ORDER BY date, id`,
    from,
    to,
  );
  const days = new Map<string, Day>();
  for (const row of rows) {
    const day = days.get(row.date) ?? { entries: [], unreadable: 0 };
    const entry = readRow(row);
    if (entry) day.entries.push(entry);
    else day.unreadable++;
    days.set(row.date, day);
  }
  return days;
}

export async function listLoggedDates(db: Db): Promise<Set<string>> {
  const rows = await db.getAllAsync<{ date: string }>('SELECT DISTINCT date FROM diary_entries');
  return new Set(rows.map(({ date }) => date));
}

/** One statement, so either every entry is stored or none. */
export async function addEntries(db: Db, entries: readonly NewEntry[]): Promise<void> {
  if (entries.length === 0) return;
  const now = new Date().toISOString();
  await db.runAsync(
    `INSERT INTO diary_entries (date, meal, food, amount, created_at)
     VALUES ${entries.map(() => '(?, ?, ?, ?, ?)').join(', ')}`,
    ...entries.flatMap((e) => [e.date, e.meal, JSON.stringify(e.food), e.amount, now]),
  );
}

export async function changeEntry(
  db: Db,
  id: number,
  to: { amount: number; meal: Meal },
): Promise<void> {
  await db.runAsync(
    'UPDATE diary_entries SET amount = ?, meal = ? WHERE id = ?',
    to.amount,
    to.meal,
    id,
  );
}

export async function removeEntry(db: Db, id: number): Promise<void> {
  await db.runAsync('DELETE FROM diary_entries WHERE id = ?', id);
}
