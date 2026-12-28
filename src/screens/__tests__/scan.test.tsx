import { act } from '@testing-library/react-native';
import { renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { AppState, Linking } from 'react-native';

import { getDay } from '@/diary/diaryStore';
import { findSavedByBarcode, keepPackagedFood } from '@/foods/foodStore';
import { toDateString } from '@/nutrition/profile';
import { testCamera } from '@/test-support/expoCameraMock';
import { testStorage } from '@/test-support/expoSqliteMock';
import { rice } from '@/test-support/foods';
import { openNodeDb, type NodeDb } from '@/test-support/nodeDb';
import { startWith } from '@/test-support/startedDb';
import { press, type } from '@/test-support/ui';

jest.mock('expo-sqlite', () => jest.requireActual('@/test-support/expoSqliteMock'));
jest.mock('expo-camera', () => jest.requireActual('@/test-support/expoCameraMock'));

const CODE = '3017620422003';
const realFetch = global.fetch;
const fetchMock = jest.fn();
let db: NodeDb;

const reply = (body: unknown, status = 200) => ({ status, text: async () => JSON.stringify(body) });
const nutella = reply({
  result: { id: 'product_found' },
  product: {
    product_name: 'Nutella',
    nutrition: {
      aggregated_set: { per: '100g', nutrients: { 'energy-kcal': { value: 539, unit: 'kcal' } } },
    },
  },
});
const missing = reply({ result: { id: 'product_not_found' } }, 404);

async function openScanner() {
  await renderRouter('src/app', { initialUrl: '/add' });
  await press('Scan barcode');
}
const scan = (data: string, kind = 'ean13') =>
  act(async () => testCamera.onScan?.({ data, type: kind }));

beforeEach(async () => {
  testCamera.reset();
  fetchMock.mockReset().mockRejectedValue(new TypeError('Network request failed'));
  global.fetch = fetchMock;
  db = await startWith({ setupSkipped: true });
});
afterEach(() => {
  global.fetch = realFetch;
  testStorage.open = openNodeDb;
  jest.restoreAllMocks();
});

test('the camera is asked for only after tapping Scan barcode', async () => {
  await renderRouter('src/app', { initialUrl: '/add' });
  await screen.findByLabelText('Search foods');
  expect(testCamera.requests).toBe(0);
  await press('Scan barcode');
  expect(await screen.findByTestId('camera')).toBeOnTheScreen();
  expect(testCamera.requests).toBe(1);
  expect(screen.getByText('Barcode numbers go to Open Food Facts.')).toBeOnTheScreen();
  expect(testCamera.barcodeTypes).toEqual(['ean13', 'ean8', 'upc_a', 'upc_e']);
});

test('the same barcode seen five times is looked up once, and can be added', async () => {
  fetchMock.mockResolvedValue(nutella);
  await openScanner();
  await screen.findByTestId('camera');
  const { onScan } = testCamera;
  await act(async () => {
    for (let i = 0; i < 5; i++) onScan?.({ data: CODE, type: 'ean13' });
  });
  expect(await screen.findByLabelText('Calories 539 kcal')).toBeOnTheScreen();
  expect(fetchMock).toHaveBeenCalledTimes(1);
  await press('Add to diary');
  await waitFor(() => expect(screen).toHavePathname('/diary'));
  expect((await getDay(db, toDateString(new Date()))).entries).toHaveLength(1);
});

test('a misread barcode is ignored', async () => {
  await openScanner();
  await screen.findByTestId('camera');
  await scan('3017620422004');
  expect(fetchMock).not.toHaveBeenCalled();
  expect(screen.getByTestId('camera')).toBeOnTheScreen();
});

test('refusing the camera still allows typing the number', async () => {
  testCamera.answer = { granted: false, canAskAgain: true };
  fetchMock.mockResolvedValue(nutella);
  await openScanner();
  expect(await screen.findByText(/camera is not allowed/)).toBeOnTheScreen();
  expect(screen.queryByTestId('camera')).toBeNull();
  expect(testCamera.requests).toBe(1);
  await type('Barcode number', '3017620 422003');
  await press('Find product');
  expect(await screen.findByLabelText('Calories 539 kcal')).toBeOnTheScreen();
});

test('when Android will not ask again, settings can be opened', async () => {
  testCamera.current = { granted: false, canAskAgain: false };
  const openSettings = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
  const listen = jest.spyOn(AppState, 'addEventListener');
  await openScanner();
  await press('Open settings');
  expect(openSettings).toHaveBeenCalled();
  expect(testCamera.requests).toBe(0);

  testCamera.current = { granted: true, canAskAgain: true };
  await act(async () => listen.mock.calls.forEach(([, f]) => f('active')));
  expect(await screen.findByTestId('camera')).toBeOnTheScreen();
});

test('an unknown product can be typed in and is found by its barcode next time', async () => {
  fetchMock.mockResolvedValue(missing);
  await openScanner();
  await screen.findByTestId('camera');
  await scan(CODE);
  expect(
    await screen.findByText('This product was not found. You can type it in.'),
  ).toBeOnTheScreen();
  await press('Type in this product');
  await type('Name', 'Home jam');
  await type('Calories (kcal)', '250');
  await press('Save');
  await screen.findByLabelText('Calories 250 kcal');
  await press('Add to diary');

  await press('Add', 'tab');
  await press('Scan barcode');
  await screen.findByTestId('camera');
  await scan(CODE);
  expect(await screen.findByLabelText('Calories 250 kcal')).toBeOnTheScreen();
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

test('after a problem the camera waits for Scan again', async () => {
  await openScanner();
  await screen.findByTestId('camera');
  await scan(CODE);
  expect(await screen.findByText(/^No internet connection\./)).toBeOnTheScreen();
  expect(screen.queryByTestId('camera')).toBeNull();
  fetchMock.mockResolvedValue(nutella);
  await press('Scan again');
  await screen.findByTestId('camera');
  await scan(CODE);
  expect(await screen.findByLabelText('Calories 539 kcal')).toBeOnTheScreen();
});

test.each(['3017620422004', '123', '', 'abc'])('a wrong typed number "%s" is explained', async (text) => {
  await openScanner();
  await type('Barcode number', text);
  await press('Find product');
  expect(
    await screen.findByText('Check the number. It should have 8, 12 or 13 digits.'),
  ).toBeOnTheScreen();
  expect(fetchMock).not.toHaveBeenCalled();
});

test('leaving the screen cancels the lookup and turns the camera off', async () => {
  let answer = (_: unknown) => {};
  fetchMock.mockReturnValue(new Promise((resolve) => (answer = resolve)));
  await openScanner();
  await screen.findByTestId('camera');
  await scan(CODE);
  const { signal } = fetchMock.mock.calls[0][1];
  expect(signal.aborted).toBe(false);
  await press('Back');
  expect(signal.aborted).toBe(true);
  await act(async () => answer(nutella));
  expect(await screen.findByLabelText('Search foods')).toBeOnTheScreen();
  expect(screen).toHavePathname('/add');
  expect(screen.queryByTestId('camera')).toBeNull();
});

test('a camera that cannot start says so', async () => {
  await openScanner();
  await screen.findByTestId('camera');
  await act(async () => testCamera.onMountError?.({ message: 'busy' }));
  expect(
    await screen.findByText('The camera could not start. You can type the number instead.'),
  ).toBeOnTheScreen();
});

test('Credits names both food databases', async () => {
  const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue();
  await renderRouter('src/app', { initialUrl: '/more' });
  await press('Credits and privacy');
  expect(await screen.findByText(/© Open Food Facts contributors/)).toBeOnTheScreen();
  expect(screen.getByText(/U\.S\. Department of Agriculture/)).toBeOnTheScreen();
  await press('Open Food Facts website');
  expect(openURL).toHaveBeenCalledWith('https://world.openfoodfacts.org');
});

test('wrong numbers of a product can be corrected, and win at the next scan', async () => {
  fetchMock.mockResolvedValue(
    reply({
      result: { id: 'product_found' },
      product: {
        product_name: 'Nutella',
        brands: 'Ferrero',
        nutrition: {
          aggregated_set: {
            per: '100g',
            nutrients: {
              'energy-kcal': { value: 539, unit: 'kcal' },
              fat: { value: 30.9, unit: 'g' },
            },
          },
        },
      },
    }),
  );
  await openScanner();
  await screen.findByTestId('camera');
  await scan(CODE);
  await screen.findByLabelText('Calories 539 kcal');
  await press('Correct these numbers');
  expect(await screen.findByLabelText('Name')).toHaveDisplayValue('Nutella');
  expect(screen.getByLabelText('Fat (g)')).toHaveDisplayValue('30.9');
  // Unknown stays unknown.
  expect(screen.getByLabelText('Protein (g)')).toHaveDisplayValue('');
  await type('Calories (kcal)', '500');
  await press('Save');
  expect(await screen.findByLabelText('Calories 500 kcal')).toBeOnTheScreen();
  await press('Add to diary');
  await waitFor(() => expect(screen).toHavePathname('/diary'));

  fetchMock.mockClear();
  const [entry] = (await getDay(db, toDateString(new Date()))).entries;
  expect(entry.food).toMatchObject({ source: 'own', barcode: CODE, brand: 'Ferrero' });
  const again = await findSavedByBarcode(db, CODE);
  expect(again?.food.nutrients).toMatchObject({ calories: 500, fatG: 30.9, proteinG: null });
  expect(fetchMock).not.toHaveBeenCalled();
});

test('numbers per odd amounts are filled in per 100, and portions stay', async () => {
  const drink = {
    ...rice,
    name: 'Drink',
    source: 'packaged',
    barcode: CODE,
    unit: 'ml',
    per: 330,
    nutrients: { calories: 99, proteinG: null, carbsG: 33, sugarsG: 33, fatG: 0 },
    portions: [{ label: '1 can', amount: 330 }],
  } as const;
  await keepPackagedFood(db, { ...drink, portions: [...drink.portions] }, new Date());
  await openScanner();
  await screen.findByTestId('camera');
  await scan(CODE);
  await press('Correct these numbers');
  expect(await screen.findByLabelText('Calories (kcal)')).toHaveDisplayValue('30');
  await press('Save');
  await screen.findByRole('button', { name: 'Add to diary' });
  const saved = await findSavedByBarcode(db, CODE);
  expect(saved?.food).toMatchObject({ unit: 'ml', per: 100, portions: drink.portions });
});
