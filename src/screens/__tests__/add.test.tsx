import { act, fireEvent } from '@testing-library/react-native';
import { renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { getDay } from '@/diary/diaryStore';
import { keepPackagedFood, saveOwnFood } from '@/foods/foodStore';
import { toDateString } from '@/nutrition/profile';
import { testStorage } from '@/test-support/expoSqliteMock';
import { rice } from '@/test-support/foods';
import { openNodeDb, type NodeDb } from '@/test-support/nodeDb';
import { startWith } from '@/test-support/startedDb';
import { press, type } from '@/test-support/ui';

jest.mock('expo-sqlite', () => jest.requireActual('@/test-support/expoSqliteMock'));

const today = toDateString(new Date());
const own = { ...rice, source: 'own', name: 'Zesty stew' } as const;
const realFetch = global.fetch;
const fetchMock = jest.fn();
let db: NodeDb;

const reply = (body: unknown, status = 200) => ({ status, text: async () => JSON.stringify(body) });
const hits = (...names: string[]) =>
  reply({ hits: names.map((product_name) => ({ code: '96385074', product_name, brands: [] })) });
const product = (nutrients: object) =>
  reply({
    result: { id: 'product_found' },
    product: {
      product_name: 'Oat bar',
      nutrition: { aggregated_set: { per: '100g', preparation: 'as_sold', nutrients } },
    },
  });

const eaten = async () => (await getDay(db, today)).entries;
const diaryOpens = () => waitFor(() => expect(screen).toHavePathname('/diary'));

async function open() {
  await renderRouter('src/app', { initialUrl: '/add' });
  await screen.findByLabelText('Search foods');
}

async function searchPackaged(words: string) {
  await type('Search foods', words);
  await press('Search packaged foods');
}

beforeEach(async () => {
  fetchMock.mockReset().mockRejectedValue(new TypeError('Network request failed'));
  global.fetch = fetchMock;
  db = await startWith({ setupSkipped: true });
});
afterEach(() => {
  global.fetch = realFetch;
  testStorage.open = openNodeDb;
});

test('a basic food can be found offline and added', async () => {
  await open();
  await type('Search foods', 'dal');
  await press(/^Dal,/);
  expect(await screen.findByLabelText('Calories 348 kcal')).toBeOnTheScreen();
  expect(screen.getByText('From USDA food data. Your recipe may differ.')).toBeOnTheScreen();
  await press('Dinner', 'radio');
  await press('Add to diary');
  await diaryOpens();
  expect(await eaten()).toHaveLength(1);
  expect((await eaten())[0]).toMatchObject({ amount: 240, meal: 'dinner', food: { name: 'Dal' } });
  expect(fetchMock).not.toHaveBeenCalled();
});

test('the amount changes the numbers, by portion or by weight', async () => {
  await open();
  await type('Search foods', 'dal');
  await press(/^Dal,/);
  await type('How many', '2');
  expect(screen.getByLabelText('Calories 696 kcal')).toBeOnTheScreen();
  await press('Grams', 'radio');
  await type('How many grams', '72,5');
  expect(screen.getByLabelText('Calories 105 kcal')).toBeOnTheScreen();
  await press('Add to diary');
  await diaryOpens();
  expect((await eaten())[0]?.amount).toBe(72.5);
});

test.each(['0', '20000', 'abc', ''])('an amount of "%s" is refused', async (amount) => {
  await open();
  await type('Search foods', 'dal');
  await press(/^Dal,/);
  await press('Grams', 'radio');
  if (amount) await type('How many grams', amount);
  else await fireEvent.changeText(screen.getByLabelText('How many grams'), '');
  await press('Add to diary');
  expect(await screen.findByText('Enter an amount above 0, up to 10,000.')).toBeOnTheScreen();
  expect(await eaten()).toEqual([]);
});

test('a typed food is saved, added and offered again', async () => {
  await open();
  await press('Type it in');
  await press('Save');
  expect(await screen.findByText('Enter a name.')).toBeOnTheScreen();
  expect(screen.getByText('Enter the calories (kcal), from 0 to 900.')).toBeOnTheScreen();
  await type('Name', 'Sambar');
  await press('1 serving', 'radio');
  await type('Calories (kcal)', '150');
  await type('Protein (g)', '6');
  await press('Save');
  expect(await screen.findByLabelText('Calories 150 kcal')).toBeOnTheScreen();
  expect(screen.getByLabelText('Fat unknown')).toBeOnTheScreen();
  await press('Add to diary');
  await diaryOpens();
  expect((await eaten())[0]?.amount).toBe(1);
  await press('Add', 'tab');
  expect(await screen.findByText('Recent foods')).toBeOnTheScreen();
  expect(await screen.findAllByRole('button', { name: /^Sambar,/ })).toHaveLength(2);
});

test('impossible nutrients are refused', async () => {
  await open();
  await press('Type it in');
  await type('Name', 'Sambar');
  await type('Calories (kcal)', '150');
  await type('Fat (g)', '101');
  await press('Save');
  expect(await screen.findByText('Enter 0 to 100, or leave it empty.')).toBeOnTheScreen();
});

test('an own food can be changed and deleted', async () => {
  await saveOwnFood(db, own);
  await open();
  await press('Edit Zesty stew');
  await type('Calories (kcal)', '200');
  await press('Save');
  expect(await screen.findByRole('button', { name: 'Zesty stew, 200 kcal per 100 g' })).toBeOnTheScreen();
  await press('Edit Zesty stew');
  await press('Delete');
  expect(await screen.findByText('Delete this food? Your diary keeps what you already added.')).toBeOnTheScreen();
  await press('Delete food');
  await screen.findByLabelText('Search foods');
  await waitFor(() => expect(screen.queryByRole('button', { name: /^Zesty stew/ })).toBeNull());
});

test('own foods are found while typing', async () => {
  await saveOwnFood(db, own);
  await open();
  await type('Search foods', 'STEW zes');
  expect(await screen.findByRole('button', { name: /^Zesty stew,/ })).toBeOnTheScreen();
});

test('packaged search runs only on the button', async () => {
  fetchMock.mockResolvedValueOnce(hits('Oat bar'));
  await open();
  await type('Search foods', 'oat bar');
  expect(fetchMock).not.toHaveBeenCalled();
  expect(screen.getByText('Your search words go to Open Food Facts.')).toBeOnTheScreen();
  await press('Search packaged foods');
  fetchMock.mockResolvedValueOnce(product({ 'energy-kcal': { value: 400, unit: 'kcal' } }));
  await press('Oat bar');
  expect(await screen.findByLabelText('Calories 400 kcal')).toBeOnTheScreen();
  expect(screen.getByText('From Open Food Facts. Check it against the label.')).toBeOnTheScreen();
  expect(screen.getByLabelText('Sugars unknown')).toBeOnTheScreen();
});

test('says when there is no internet, and still finds basic foods', async () => {
  await open();
  await searchPackaged('dal');
  expect(
    await screen.findByText('No internet connection. Basic foods and your own foods still work.'),
  ).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: /^Dal,/ })).toBeOnTheScreen();
});

test('says when the service is busy or not working', async () => {
  fetchMock.mockResolvedValueOnce(reply({}, 503)).mockResolvedValueOnce(reply({}, 500));
  await open();
  await searchPackaged('bar');
  expect(
    await screen.findByText('The food database is busy. Wait a minute, then try again.'),
  ).toBeOnTheScreen();
  await press('Search packaged foods');
  expect(await screen.findByText(/did not answer properly/)).toBeOnTheScreen();
});

test('says when nothing was found', async () => {
  fetchMock.mockResolvedValueOnce(hits());
  await open();
  await searchPackaged('qqqq');
  expect(
    await screen.findByText('Nothing found. Try fewer words, or type it in.'),
  ).toBeOnTheScreen();
});

test('a product without calories can be typed in from the label', async () => {
  fetchMock.mockResolvedValueOnce(hits('Oat bar')).mockResolvedValueOnce(product({}));
  await open();
  await searchPackaged('oat');
  await press('Oat bar');
  expect(
    await screen.findByText(
      'This product has no calorie information yet. You can type it in from the label.',
    ),
  ).toBeOnTheScreen();
  await press('Type in Oat bar');
  expect(await screen.findByLabelText('Name')).toHaveDisplayValue('Oat bar');
  await type('Calories (kcal)', '390');
  await press('Save');
  await screen.findByLabelText('Calories 390 kcal');
  const rows = await db.getAllAsync('SELECT source, barcode FROM foods');
  expect(rows).toEqual([expect.objectContaining({ source: 'own', barcode: '96385074' })]);
});

test('a saved packaged food opens without internet', async () => {
  await keepPackagedFood(db, { ...rice, source: 'packaged', barcode: '96385074', prepared: true }, new Date());
  fetchMock.mockResolvedValueOnce(hits('Rice pack'));
  await open();
  await searchPackaged('rice pack');
  await press('Rice pack');
  expect(
    await screen.findByText('These numbers are for the prepared food, not the dry product.'),
  ).toBeOnTheScreen();
});

test('an older search never replaces a newer one', async () => {
  const answers: ((value: unknown) => void)[] = [];
  fetchMock.mockImplementation(() => new Promise((resolve) => answers.push(resolve)));
  await open();
  await searchPackaged('first');
  await searchPackaged('second');
  await act(async () => answers[1](hits('New bar')));
  await act(async () => answers[0](hits('Old bar')));
  expect(await screen.findByRole('button', { name: 'New bar' })).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Old bar' })).toBeNull();
});

test('a double tap adds the food once', async () => {
  await open();
  await type('Search foods', 'dal');
  await press(/^Dal,/);
  const button = await screen.findByRole('button', { name: 'Add to diary' });
  // Both taps land before the screen can redraw.
  await act(async () => {
    button.props.onClick({});
    button.props.onClick({});
  });
  await diaryOpens();
  expect(await eaten()).toHaveLength(1);
});

test('a failed save keeps the screen and shows the message', async () => {
  await open();
  await type('Search foods', 'dal');
  await press(/^Dal,/);
  const run = db.runAsync;
  db.runAsync = async () => {
    throw new Error('disk full');
  };
  await press('Add to diary');
  expect(await screen.findByText(/^This could not be saved\./)).toBeOnTheScreen();
  db.runAsync = run;
  await press('Add to diary');
  await diaryOpens();
  expect(await eaten()).toHaveLength(1);
});

test('the food page goes back to Add when the chosen food is gone', async () => {
  await renderRouter('src/app', { initialUrl: '/food' });
  expect(await screen.findByLabelText('Search foods')).toBeOnTheScreen();
});

test('a number typed with a thousands comma is not read as a decimal', async () => {
  await open();
  await press('Type it in');
  await type('Name', 'Feast');
  await press('1 serving', 'radio');
  await type('Calories (kcal)', '1,200');
  await press('Save');
  expect(await screen.findByLabelText('Calories 1,200 kcal')).toBeOnTheScreen();
});

test('kilojoules typed as calories are refused', async () => {
  await open();
  await press('Type it in');
  await type('Name', 'Spread');
  await type('Calories (kcal)', '2252');
  await press('Save');
  expect(await screen.findByText('Enter the calories (kcal), from 0 to 900.')).toBeOnTheScreen();
});

test('progress and problems show next to the tapped product', async () => {
  fetchMock.mockResolvedValueOnce(hits('First bar', 'Second bar', 'Third bar'));
  await open();
  await searchPackaged('bar');
  await press('Second bar');
  await screen.findByText('No internet connection. Basic foods and your own foods still work.');
  const text = JSON.stringify(screen.toJSON());
  expect(text.indexOf('Second bar')).toBeLessThan(text.indexOf('No internet connection'));
  expect(text.indexOf('No internet connection')).toBeLessThan(text.indexOf('Third bar'));
});

test('a double tap on a food opens it once', async () => {
  await open();
  await type('Search foods', 'dal');
  const item = await screen.findByRole('button', { name: /^Dal,/ });
  await act(async () => {
    item.props.onClick({});
    item.props.onClick({});
  });
  await screen.findByLabelText('Calories 348 kcal');
  await press('Back');
  await waitFor(() => expect(screen).toHavePathname('/add'));
});

test('a prepared food starts at 100 g, as its serving may be the dry weight', async () => {
  await keepPackagedFood(
    db,
    { ...rice, source: 'packaged', barcode: '96385074', prepared: true },
    new Date(),
  );
  fetchMock.mockResolvedValueOnce(hits('Rice pack'));
  await open();
  await searchPackaged('rice pack');
  await press('Rice pack');
  expect(await screen.findByLabelText('How many grams')).toHaveDisplayValue('100');
});

test.each([
  ['adding a food', 'Add to diary'],
  ['saving an own food', 'Save'],
])('leaving while %s stays where the person went', async (_, button) => {
  await open();
  if (button === 'Save') {
    await press('Type it in');
    await type('Name', 'Soup');
    await type('Calories (kcal)', '50');
  } else {
    await type('Search foods', 'dal');
    await press(/^Dal,/);
  }
  await screen.findByRole('button', { name: button });
  const run = db.runAsync;
  let finish = () => {};
  const held = new Promise<void>((resolve) => (finish = resolve));
  db.runAsync = async (...args) => {
    await held;
    return run(...args);
  };
  await press(button);
  await press('Back');
  await waitFor(() => expect(screen).toHavePathname('/add'));
  await act(async () => finish());
  await act(async () => {});
  expect(screen).toHavePathname('/add');
});
