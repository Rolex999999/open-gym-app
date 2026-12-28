import { allBasicFoods, matchesSearch, searchBasicFoods } from '@/foods/basicSearch';
import { isFood } from '@/foods/food';
import * as foodNames from '@/foods/names';

const names = (query: string, limit?: number) => searchBasicFoods(query, limit).map((f) => f.name);

test.each([
  ['dal', 'Dal'],
  ['dosa', 'Dosa, plain'],
  ['roti', 'Bread, chappatti or roti'],
  ['chapati', 'Bread, chappatti or roti'],
  ['samosa', 'Samosa'],
  ['biryani', 'Biryani with chicken'],
  ['idli', 'Idli'],
  ['dhal', 'Dal'],
])('%s finds %s near the top', (query, name) => {
  expect(names(query).slice(0, 5)).toContain(name);
});

test('capitals and accents do not matter', () => {
  expect(names('RICE')).toEqual(names('rice'));
  expect(names('crème brûlée')).toEqual(names('creme brulee'));
  expect(names('crème brûlée')).not.toEqual([]);
});

test('words work in any order, and every word must match', () => {
  expect(names('raw egg')).toContain('Egg, whole, raw');
  expect(names('egg xylophone')).toEqual([]);
});

test('an exact name comes first, and real matches come before other names for a food', () => {
  expect(names('dal')[0]).toBe('Dal');
  expect(names('cur')[0]).toMatch(/^Cur/);
});

test('an other name works while it is being typed', () => {
  expect(names('chapa')).toContain('Bread, chappatti or roti');
});

test.each(['', '  ', ',', '!?'])('the empty search "%s" finds nothing', (query) => {
  expect(names(query)).toEqual([]);
});

test('the list of results is limited', () => {
  expect(names('chicken')).toHaveLength(30);
  expect(names('chicken', 5)).toHaveLength(5);
});

test('the built-in list is complete and valid', () => {
  const foods = allBasicFoods();
  expect(foods.length).toBeGreaterThanOrEqual(5000);
  expect(foods.filter((food) => !isFood(food))).toEqual([]);
  expect(foods.map((food) => food.name)).not.toContain('Cheese, paneer');
});

test('nutrients are in the right places', () => {
  expect(searchBasicFoods('dal')[0]).toEqual({
    name: 'Dal',
    brand: null,
    source: 'basic',
    barcode: null,
    unit: 'g',
    per: 100,
    nutrients: { calories: 145, proteinG: 8.6, carbsG: 19.2, sugarsG: 1.71, fatG: 4.31 },
    portions: [{ label: '1 cup', amount: 240 }],
    prepared: false,
  });
});

test.each([
  ['eggs', /^Egg/],
  ['bananas', /^Banana/],
  ['oranges', /^Orange/],
  ['dosas', /^Dosa/],
  ['samosas', /^Samosa/],
  ['cherries', /^Cherr/],
])('the plural %s finds the food itself first', (query, name) => {
  const top = names(query, 3);
  expect(top).not.toEqual([]);
  top.forEach((found) => expect(found).toMatch(name));
});

test('plurals work together with other words and a count', () => {
  expect(names('boiled eggs').join()).toMatch(/Egg, whole, boiled/);
  expect(names('2 eggs')[0]).toMatch(/^Egg/);
  expect(matchesSearch('Home egg curry', 'eggs')).toBe(true);
});

test.each(['chapatti', 'chappati', 'chapatis'])('%s finds roti', (query) => {
  expect(names(query)).toContain('Bread, chappatti or roti');
});

test('eggs lists plain eggs before dishes', () => {
  names('eggs', 3).forEach((name) => expect(name).toMatch(/^Egg, whole/));
  expect(names('eggs', 5)).toContain('Egg, whole, boiled or poached');
});

describe('in another language', () => {
  const NAMES = { 'Dal': ['दाल', 'dal', 'वरण'], 'Rice, fried, NFS': ['फ्राइड राइस'], 'Biryani with chicken': ['चिकन बिरयानी'] };
  beforeEach(() => jest.spyOn(foodNames, 'namesFor').mockReturnValue(new Map(Object.entries(NAMES))));
  afterEach(() => jest.restoreAllMocks());

  test('a food is found by its name there, and shown with it', () => {
    expect(names('दाल')[0]).toBe('दाल');
    expect(names('दा')[0]).toBe('दाल');
    expect(names('वरण')).toEqual(['दाल']);
    expect(names('बिरयानी')).toEqual(['चिकन बिरयानी']);
    expect(names('राइस फ्राइड')).toEqual(['फ्राइड राइस']);
  });

  test('its numbers are the same, and it is listed once', () => {
    const [food] = searchBasicFoods('दाल');
    const [english] = searchBasicFoods('dal').filter(({ name }) => name === 'दाल');
    expect(english.nutrients).toEqual(food.nutrients);
    expect(names('dal').filter((name) => name === 'दाल' || name === 'Dal')).toEqual(['दाल']);
  });

  test('English still works, and nonsense finds nothing', () => {
    expect(names('samosa')).toContain('Samosa');
    expect(names('कखग')).toEqual([]);
  });

  test('own foods in any letters are found by their own words only', () => {
    expect(matchesSearch('माँ की दाल', 'दाल')).toBe(true);
    expect(matchesSearch('पनीर', 'दाल')).toBe(false);
    expect(matchesSearch('妈妈的米饭', '米饭')).toBe(true);
  });
});
