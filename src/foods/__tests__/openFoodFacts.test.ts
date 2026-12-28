import {
  findPackagedFood,
  FoodServiceError,
  lookupBarcode,
  searchPackagedFoods,
} from '@/foods/openFoodFacts';
import { keepPackagedFood, saveOwnFood } from '@/foods/foodStore';
import { migrate } from '@/storage/migrations';
import { rice } from '@/test-support/foods';
import { openNodeDb, type NodeDb } from '@/test-support/nodeDb';

import cola from './replies/cola.json';
import maggi from './replies/maggi.json';
import nutella from './replies/nutella.json';
import search from './replies/search.json';
import unknown from './replies/unknown.json';

const realFetch = global.fetch;
const fetchMock = jest.fn();

const reply = (body: unknown, status = 200) =>
  fetchMock.mockResolvedValue({
    ok: status < 400,
    status,
    text: async () => (typeof body === 'string' ? body : JSON.stringify(body)),
  });

/** A small product with these nutrients. */
const product = (nutrients: Record<string, [number, string]>, more = {}) => ({
  status: 'success',
  result: { id: 'product_found' },
  product: {
    product_name: 'Test bar',
    ...more,
    nutrition: {
      aggregated_set: {
        per: '100g',
        preparation: 'as_sold',
        nutrients: Object.fromEntries(
          Object.entries(nutrients).map(([key, [value, unit]]) => [key, { value, unit }]),
        ),
      },
    },
  },
});

const found = async () => {
  const result = await lookupBarcode('96385074');
  if (result.kind !== 'found') throw new Error(result.kind);
  return result.food;
};

beforeEach(() => {
  fetchMock.mockReset();
  global.fetch = fetchMock;
});
afterEach(() => {
  global.fetch = realFetch;
  jest.useRealTimers();
});

test('reads a product', async () => {
  reply(nutella);
  expect(await lookupBarcode('3017620422003')).toEqual({
    kind: 'found',
    food: {
      name: 'Nutella',
      brand: 'Ferrero, Nutella',
      source: 'packaged',
      barcode: '3017620422003',
      unit: 'g',
      per: 100,
      nutrients: { calories: 539, proteinG: 6.3, carbsG: 57.5, sugarsG: 56.3, fatG: 30.9 },
      portions: [],
      prepared: false,
    },
  });
});

test('drinks use ml and keep their portion', async () => {
  reply(cola);
  expect(await found()).toMatchObject({
    unit: 'ml',
    // Its own numbers per 100 ml. Per 100 g they are 44 and 10.9.
    nutrients: { calories: 42.4, sugarsG: 10.6 },
    portions: [{ label: '1 portion (330 ml)', amount: 330 }],
  });
});

test('says when the numbers are for the prepared food', async () => {
  reply(maggi);
  expect(await found()).toMatchObject({ prepared: true, nutrients: { calories: 132.3 } });
});

test('an unknown barcode is missing', async () => {
  reply(unknown, 404);
  expect(await lookupBarcode('96385074')).toEqual({ kind: 'missing' });
  reply(unknown, 200);
  expect(await lookupBarcode('96385074')).toEqual({ kind: 'missing' });
});

test('turns kJ into kcal when that is all there is', async () => {
  reply(product({ 'energy-kj': [418.4, 'kJ'], fat: [1, 'g'] }));
  expect((await found()).nutrients).toEqual({
    calories: expect.closeTo(100),
    proteinG: null,
    carbsG: null,
    sugarsG: null,
    fatG: 1,
  });
});

test('impossible values become unknown', async () => {
  reply(
    product({
      'energy-kcal': [200, 'kcal'],
      proteins: [-1, 'g'],
      carbohydrates: [101, 'g'],
      fat: [5, 'mg'],
    }),
  );
  expect((await found()).nutrients).toEqual({
    calories: 200,
    proteinG: null,
    carbsG: null,
    sugarsG: null,
    fatG: null,
  });
});

test.each([
  ['no nutrients', product({})],
  ['too many calories', product({ 'energy-kcal': [2252, 'kcal'] })],
  ['no nutrition', { ...nutella, product: { product_name: 'Test bar' } }],
])('%s is incomplete', async (_, body) => {
  reply(body);
  expect(await lookupBarcode('96385074')).toEqual({ kind: 'incomplete', name: 'Test bar' });
});

test('a product without a name still works', async () => {
  reply(product({ 'energy-kcal': [200, 'kcal'] }, { product_name: ' ', brands: 'Acme' }));
  expect(await found()).toMatchObject({ name: 'Acme' });
  reply(product({ 'energy-kcal': [200, 'kcal'] }, { product_name: '' }));
  expect(await found()).toMatchObject({ name: 'Unnamed product', brand: null });
});

const reason = (work: Promise<unknown>) =>
  work.then(
    () => 'none',
    (e: unknown) => (e instanceof FoodServiceError ? e.reason : e),
  );

test('says what went wrong', async () => {
  reply('<html>Sign in to Wi-Fi</html>');
  expect(await reason(lookupBarcode('96385074'))).toBe('failed');
  reply('null');
  expect(await reason(lookupBarcode('96385074'))).toBe('failed');
  reply('{}', 500);
  expect(await reason(lookupBarcode('96385074'))).toBe('failed');
  reply('{}', 503);
  expect(await reason(lookupBarcode('96385074'))).toBe('busy');
  reply('{}', 429);
  expect(await reason(searchPackagedFoods('x'))).toBe('busy');
  fetchMock.mockRejectedValue(new TypeError('Network request failed'));
  expect(await reason(lookupBarcode('96385074'))).toBe('offline');
});

test('gives up after 10 seconds', async () => {
  jest.useFakeTimers();
  fetchMock.mockImplementation(
    (_: string, { signal }: RequestInit) =>
      new Promise((_resolve, reject) =>
        signal?.addEventListener('abort', () => reject(new Error('Aborted'))),
      ),
  );
  const result = reason(lookupBarcode('96385074'));
  await jest.advanceTimersByTimeAsync(9_900);
  expect(jest.getTimerCount()).toBe(1);
  await jest.advanceTimersByTimeAsync(200);
  expect(await result).toBe('offline');
});

test('names the app, and sends only the barcode', async () => {
  reply(nutella);
  await lookupBarcode('3017620422003');
  const [url, options] = fetchMock.mock.calls[0];
  expect(url).toBe(
    'https://world.openfoodfacts.org/api/v3.6/product/3017620422003.json?fields=code,product_name,brands,serving_size,serving_quantity,serving_quantity_unit,nutrition',
  );
  expect(options.headers).toEqual({ 'User-Agent': expect.stringMatching(/^GymApp\/\d+\.\d+\.\d+ \(Android; \+https:\/\/github\.com\/JaideepKalekudithi\/open-gym-app\)$/) });
  expect(options.body).toBeUndefined();
});

test('search lists products and sends only the words', async () => {
  reply(search);
  expect(await searchPackagedFoods(' maggi & noodles ')).toEqual([
    { barcode: '8901058022193', name: 'Maggi Noodles', brand: 'maggi' },
    { barcode: '8901058892819', name: 'Maggi Noodles', brand: 'maggi' },
    { barcode: '8901058000528', name: 'Maggi Noodles', brand: 'maggi' },
  ]);
  expect(fetchMock.mock.calls[0][0]).toBe(
    'https://search.openfoodfacts.org/search?q=maggi%20%26%20noodles&page_size=20&fields=code,product_name,brands',
  );
});

test('search leaves out results that cannot be opened', async () => {
  reply({ hits: [{ code: 'abc', product_name: 'X' }, { code: '96385074' }, null, search.hits[0]] });
  expect(await searchPackagedFoods('x')).toHaveLength(1);
  reply({});
  expect(await reason(searchPackagedFoods('x'))).toBe('failed');
});

describe('saved copies', () => {
  const now = new Date('2026-12-26T12:00:00Z');
  const daysAgo = (days: number) => new Date(now.getTime() - days * 86_400_000);
  const packet = { ...rice, source: 'packaged', barcode: '96385074' } as const;
  let db: NodeDb;
  beforeEach(async () => {
    db = openNodeDb();
    await migrate(db);
  });

  test('a new product is kept for next time', async () => {
    reply(nutella);
    const first = await findPackagedFood(db, '3017620422003', now);
    expect(await findPackagedFood(db, '3017620422003', now)).toEqual(first);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  test('a 5 day old copy makes no request', async () => {
    await keepPackagedFood(db, packet, daysAgo(5));
    expect(await findPackagedFood(db, '96385074', now)).toEqual({ kind: 'found', food: packet });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test('a 40 day old copy is refreshed, or used when that fails', async () => {
    await keepPackagedFood(db, packet, daysAgo(40));
    fetchMock.mockRejectedValue(new TypeError('Network request failed'));
    expect(await findPackagedFood(db, '96385074', now)).toEqual({ kind: 'found', food: packet });
    reply(unknown, 404);
    expect(await findPackagedFood(db, '96385074', now)).toEqual({ kind: 'found', food: packet });
    reply(nutella);
    expect(await findPackagedFood(db, '96385074', now)).toMatchObject({ food: { name: 'Nutella' } });
  });

  test('an own food never expires', async () => {
    await saveOwnFood(db, { ...packet, source: 'own' });
    const later = new Date('2030-01-01');
    expect(await findPackagedFood(db, '96385074', later)).toMatchObject({ food: { source: 'own' } });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test('without a copy, a failed request is reported', async () => {
    fetchMock.mockRejectedValue(new TypeError('Network request failed'));
    expect(await reason(findPackagedFood(db, '96385074', now))).toBe('offline');
  });
});

test('numbers per 100 g are never shown as per 100 ml', async () => {
  const drink = { serving_quantity: 100, serving_quantity_unit: 'ml', serving_size: '100 ml' };
  reply(product({ 'energy-kcal': [200, 'kcal'] }, drink));
  expect(await found()).toMatchObject({ unit: 'g', portions: [], nutrients: { calories: 200 } });

  const body = product({ 'energy-kcal': [200, 'kcal'] }, drink);
  Object.assign(body.product.nutrition, {
    input_sets: [
      {
        per: '100ml',
        preparation: 'as_sold',
        nutrients: { 'energy-kcal': { value: 110, unit: 'kcal' }, fat: { value_computed: 6, unit: 'g' } },
      },
    ],
  });
  reply(body);
  expect(await found()).toMatchObject({
    unit: 'ml',
    portions: [{ label: '100 ml', amount: 100 }],
    nutrients: { calories: 110, fatG: 6 },
  });
});
