import { addUp, isFood, nutrientsFor, type Food } from '@/foods/food';
import { rice } from '@/test-support/foods';

test('scales to the amount eaten and keeps unknown unknown', () => {
  const n = nutrientsFor(rice, 150);
  expect(n.calories).toBeCloseTo(195);
  expect(n.proteinG).toBeCloseTo(4.05);
  expect(n.sugarsG).toBeNull();
});

test('foods measured per serving', () => {
  const pie: Food = {
    ...rice,
    unit: 'serving',
    per: 1,
    nutrients: { ...rice.nutrients, calories: 400 },
  };
  expect(nutrientsFor(pie, 1.5).calories).toBe(600);
});

test('an unknown value makes the total "at least"', () => {
  const a = { calories: 100, proteinG: 1, carbsG: 2, sugarsG: 5, fatG: 0 };
  const total = addUp([a, { ...a, sugarsG: null }]);
  expect(total.sugarsG).toEqual({ value: 5, atLeast: true });
  expect(total.calories).toEqual({ value: 200, atLeast: false });
});

test('nothing eaten is a true zero', () => {
  expect(addUp([]).calories).toEqual({ value: 0, atLeast: false });
});

test('accepts a complete food', () => {
  expect(isFood(rice)).toBe(true);
  expect(isFood({ ...rice, source: 'packaged', brand: 'Acme', barcode: '96385074' })).toBe(true);
});

test.each([
  ['nothing', null],
  ['an empty name', { ...rice, name: ' ' }],
  ['per 0', { ...rice, per: 0 }],
  ['a negative nutrient', { ...rice, nutrients: { ...rice.nutrients, fatG: -1 } }],
  ['a NaN nutrient', { ...rice, nutrients: { ...rice.nutrients, fatG: NaN } }],
  ['a missing nutrient', { ...rice, nutrients: { ...rice.nutrients, fatG: undefined } }],
  ['no nutrients', { ...rice, nutrients: null }],
  ['an unknown unit', { ...rice, unit: 'oz' }],
  ['an unknown source', { ...rice, source: 'web' }],
  ['an empty portion', { ...rice, portions: [{ label: '1 cup', amount: 0 }] }],
])('refuses %s', (_, value) => expect(isFood(value)).toBe(false));
