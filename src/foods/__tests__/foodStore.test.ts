import { addEntries, getDay } from '@/diary/diaryStore';
import type { Food } from '@/foods/food';
import {
  deleteOwnFood,
  findSavedByBarcode,
  keepPackagedFood,
  listOwnFoods,
  listRecentFoods,
  saveOwnFood,
} from '@/foods/foodStore';
import { migrate } from '@/storage/migrations';
import { milk, rice } from '@/test-support/foods';
import { openNodeDb, type NodeDb } from '@/test-support/nodeDb';

const own: Food = { ...rice, source: 'own', name: 'Idli' };
const packet: Food = { ...rice, source: 'packaged', name: 'Noodles', barcode: '96385074' };
const now = new Date('2026-12-26T12:00:00Z');
const eaten = (food: Food) => ({ date: '2026-12-26', meal: 'lunch', food, amount: 100 }) as const;

let db: NodeDb;
beforeEach(async () => {
  db = openNodeDb();
  await migrate(db);
});

test('own foods are listed by name, and can be changed and deleted', async () => {
  await saveOwnFood(db, own);
  await saveOwnFood(db, { ...own, name: 'appam' });
  expect((await listOwnFoods(db)).map((s) => s.food.name)).toEqual(['appam', 'Idli']);
  await saveOwnFood(db, { ...own, name: 'Rava idli' }, 1);
  await deleteOwnFood(db, 2);
  expect(await listOwnFoods(db)).toEqual([{ id: 1, food: { ...own, name: 'Rava idli' } }]);
});

test('editing an own food leaves old entries alone', async () => {
  await saveOwnFood(db, own);
  await addEntries(db, [eaten(own)]);
  await saveOwnFood(db, { ...own, per: 50 }, 1);
  expect((await getDay(db, '2026-12-26')).entries[0].food).toEqual(own);
});

test('a kept packaged food is found by barcode and replaced when looked up again', async () => {
  await keepPackagedFood(db, packet, now);
  await keepPackagedFood(db, { ...packet, name: 'New noodles' }, now);
  expect(await findSavedByBarcode(db, '96385074')).toEqual({
    food: { ...packet, name: 'New noodles' },
    savedAt: now,
  });
  expect(await findSavedByBarcode(db, '4006381333931')).toBeNull();
});

test('an own food wins over a packaged one, and one barcode has one own food', async () => {
  await keepPackagedFood(db, packet, now);
  await saveOwnFood(db, { ...own, barcode: '96385074' });
  await saveOwnFood(db, { ...own, name: 'Better', barcode: '96385074' });
  expect((await findSavedByBarcode(db, '96385074'))?.food.name).toBe('Better');
  expect(await listOwnFoods(db)).toHaveLength(1);
});

test('damaged saved foods are skipped', async () => {
  await db.runAsync(
    "INSERT INTO foods (source, barcode, food, saved_at) VALUES ('own', '96385074', '{broken', '')",
  );
  await keepPackagedFood(db, packet, now);
  expect(await listOwnFoods(db)).toEqual([]);
  expect((await findSavedByBarcode(db, '96385074'))?.food).toEqual(packet);
});

test('recent foods lists each food once, newest first', async () => {
  await addEntries(db, [eaten(rice), eaten(milk), eaten(own), eaten(rice)]);
  expect((await listRecentFoods(db, 10)).map((f) => f.name)).toEqual(['Rice', 'Idli', 'Milk']);
  expect(await listRecentFoods(db, 2)).toHaveLength(2);
});

test('a recent own food uses its corrected numbers', async () => {
  await saveOwnFood(db, own);
  await addEntries(db, [eaten(own)]);
  const fixed = { ...own, nutrients: { ...own.nutrients, calories: 58 } };
  await saveOwnFood(db, fixed, 1);
  expect(await listRecentFoods(db, 10)).toEqual([fixed]);
});

test('recent foods never mix up two own foods with the same name', async () => {
  const kcal = (calories: number, barcode: string | null = null): Food => ({
    ...own,
    name: 'Protein bar',
    barcode,
    nutrients: { ...own.nutrients, calories },
  });
  await saveOwnFood(db, kcal(200, '96385074'));
  await saveOwnFood(db, kcal(350, '4006381333931'));
  await addEntries(db, [eaten(kcal(350, '4006381333931'))]);
  expect(await listRecentFoods(db, 10)).toEqual([kcal(350, '4006381333931')]);

  await saveOwnFood(db, { ...kcal(100), name: 'Soup' });
  await saveOwnFood(db, { ...kcal(150), name: 'Soup' });
  await addEntries(db, [eaten({ ...kcal(150), name: 'Soup' })]);
  expect((await listRecentFoods(db, 1))[0].nutrients.calories).toBe(150);
});
