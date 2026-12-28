import { act } from '@testing-library/react-native';
import { renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { Alert, BackHandler } from 'react-native';

import { getDay } from '@/diary/diaryStore';
import { toDateString } from '@/nutrition/profile';
import claudeReply from '@/test-support/aiReplies/claude.json';
import { testStorage } from '@/test-support/expoSqliteMock';
import { openNodeDb, type NodeDb } from '@/test-support/nodeDb';
import { testPhotos } from '@/test-support/photoMocks';
import { testKeys } from '@/test-support/secureStoreMock';
import { startWith } from '@/test-support/startedDb';
import { press, type } from '@/test-support/ui';

jest.mock('expo-sqlite', () => jest.requireActual('@/test-support/expoSqliteMock'));

const TODAY = toDateString(new Date());
const WRONG = 'Enter an amount above 0, up to 10,000.';
const realFetch = global.fetch;
const fetchMock = jest.fn();
let db: NodeDb;

const shows = async (text: string | RegExp) =>
  expect(await screen.findByText(text)).toBeOnTheScreen();
const today = async () => (await getDay(db, TODAY)).entries;
/** Photographs dal (240 g, 348 kcal) and rice (180 g, 180 kcal). */
const scan = async (from = '/add') => {
  await renderRouter('src/app', { initialUrl: from });
  await press('Scan food with a photo');
  await press('Take a photo');
  await screen.findByLabelText('Your food photo');
  await press('Find the food');
  await shows('Total: about 528 kcal');
};
const answer = (foods: unknown[]) =>
  fetchMock.mockResolvedValue({
    status: 200,
    text: async () =>
      JSON.stringify({ ...claudeReply, content: [{ type: 'text', text: JSON.stringify({ foods }) }] }),
  });

beforeEach(async () => {
  fetchMock.mockReset().mockResolvedValue({
    status: 200,
    text: async () => JSON.stringify(claudeReply),
  });
  global.fetch = fetchMock;
  testKeys.saved.set('aiKey.claude', 'sk-SECRET');
  db = await startWith({ setupSkipped: true, aiProvider: 'claude', aiAgreed: ['claude'] });
});
afterEach(() => {
  global.fetch = realFetch;
  testStorage.open = openNodeDb;
  jest.restoreAllMocks();
});

test('shows the photo, each food and the totals, and saves nothing by itself', async () => {
  await scan();
  await shows(
    'These are estimates from a photo. Check the amounts before saving. Do not rely on this for allergies.',
  );
  expect(screen.getByLabelText('Your food photo')).toBeOnTheScreen();
  expect(screen.getByLabelText('Grams of Dal').props.value).toBe('240');
  for (const row of ['Calories 348 kcal', 'Protein 18 g', 'Carbs 48 g', 'Sugars 4 g', 'Fat 9 g']) {
    expect(screen.getAllByLabelText(row)[0]).toBeOnTheScreen();
  }
  expect(screen.getByLabelText('Total Protein 22 g')).toBeOnTheScreen();
  expect(await today()).toEqual([]);
});

test('changing an amount changes that food and the total', async () => {
  await scan();
  await type('Grams of Rice', '90');
  await shows('Total: about 438 kcal');
  expect(screen.getByLabelText('Calories 90 kcal')).toBeOnTheScreen();
  await type('Grams of Rice', '1,5');
  await shows('Total: about 350 kcal');
});

test.each(['0', '', 'abc', '10001'])('the amount "%s" is explained and not saved', async (text) => {
  await scan();
  await type('Grams of Rice', text);
  await shows('Enter every amount to see the total.');
  expect(screen.queryByText(/NaN/)).toBeNull();
  await press('Save meal');
  await shows(WRONG);
  expect(await today()).toEqual([]);
});

test('the whole meal is saved once, opens the diary, and the photo is gone', async () => {
  await scan();
  await type('Grams of Rice', '90');
  await press('Lunch', 'radio');
  const button = await screen.findByRole('button', { name: 'Save meal' });
  await act(async () => {
    button.props.onClick({});
    button.props.onClick({});
  });
  await waitFor(() => expect(screen).toHavePathname('/diary'));
  const entries = await today();
  expect(entries.map(({ meal, amount, food }) => [meal, amount, food.name, food.source])).toEqual([
    ['lunch', 240, 'Dal', 'ai'],
    ['lunch', 90, 'Rice', 'ai'],
  ]);
  await waitFor(() => expect(testPhotos.files.size).toBe(0));

  await press(/^Dal/);
  await shows('AI estimate from a photo. The real numbers may differ.');
});

test('a scan from the diary goes to that day and meal', async () => {
  await scan('/add-food?date=2026-12-20&meal=dinner');
  await press('Save meal');
  await waitFor(() => expect(screen).toHavePathname('/diary'));
  const { entries } = await getDay(db, '2026-12-20');
  expect(entries.map((entry) => entry.meal)).toEqual(['dinner', 'dinner']);
});

test('a failed save keeps everything and can be tried again', async () => {
  await scan();
  const run = db.runAsync;
  db.runAsync = async () => {
    throw new Error('disk full');
  };
  await press('Save meal');
  await shows(/^This could not be saved\./);
  await shows('Total: about 528 kcal');
  db.runAsync = run;
  expect(await today()).toEqual([]);
  await press('Save meal');
  await waitFor(() => expect(screen).toHavePathname('/diary'));
  expect(await today()).toHaveLength(2);
});

test('foods can be removed, but an empty meal cannot be saved', async () => {
  await scan();
  await press('Remove Rice');
  await shows('Total: about 348 kcal');
  await press('Remove Dal');
  expect(await screen.findByRole('button', { name: 'Save meal' })).toBeDisabled();
});

test('foods with impossible numbers are counted', async () => {
  const dal = { name: 'Dal', grams: 100, calories: 145, protein_g: 7, carbs_g: 20, sugars_g: 2, fat_g: 4 };
  answer([dal, { ...dal, calories: 5000 }, { ...dal, grams: -1 }]);
  await renderRouter('src/app', { initialUrl: '/add' });
  await press('Scan food with a photo');
  await press('Take a photo');
  await screen.findByLabelText('Your food photo');
  await press('Find the food');
  await shows('2 foods could not be read. Add them yourself.');
});

test('a missing food is searched for and joins the scan, not the diary', async () => {
  await scan();
  await press('Add missing food');
  await type('Search foods', 'egg boiled');
  expect(screen.queryByRole('button', { name: 'Scan food with a photo' })).toBeNull();
  await press(/^Egg, whole, boiled/i);
  await type('How many', '1');
  expect(screen.queryByText('Meal')).toBeNull();
  await press('Add to scan');
  await waitFor(() => expect(screen).toHavePathname('/scan-review'));
  expect(await screen.findByLabelText(/^Grams of Egg, whole, boiled/i)).toBeOnTheScreen();
  expect(await today()).toEqual([]);
  await press('Save meal');
  await waitFor(() => expect(screen).toHavePathname('/diary'));
  expect(await today()).toHaveLength(3);
  expect((await today())[2].food.source).toBe('basic');
});

test('a typed food also joins the scan', async () => {
  await scan();
  await press('Add missing food');
  await press('Type it in');
  await type('Name', 'Raita');
  await type('Calories (kcal)', '60');
  await press('Save');
  await press('Add to scan');
  expect(await screen.findByLabelText('Grams of Raita')).toBeOnTheScreen();
});

test('scanning again keeps the photo and note, and the last result', async () => {
  await scan();
  await type('Grams of Rice', '90');
  await press('Scan again');
  await waitFor(() => expect(screen).toHavePathname('/photo'));
  expect(await screen.findByLabelText('Your food photo')).toBeOnTheScreen();
  await press('Back to the last result');
  await shows('Total: about 438 kcal');
  await press('Scan again');
  await press('Find the food');
  await shows('Total: about 528 kcal');
});

test('a new photo removes the old one', async () => {
  await scan();
  await press('New photo');
  await waitFor(() => expect(screen).toHavePathname('/photo'));
  expect(screen.queryByLabelText('Your food photo')).toBeNull();
  expect(testPhotos.files.size).toBe(0);
});

test('leaving asks first, also with the phone’s own Back', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const listen = jest.spyOn(BackHandler, 'addEventListener');
  await scan();
  await press('Back');
  expect(alert).toHaveBeenCalledTimes(1);
  expect(alert.mock.calls[0][0]).toBe('Leave without saving this meal?');
  const back = listen.mock.calls.at(-1)?.[1] as (() => boolean) | undefined;
  await act(async () => expect(back?.()).toBe(true));
  expect(alert).toHaveBeenCalledTimes(2);
  expect(screen).toHavePathname('/scan-review');

  const leave = alert.mock.calls[0][2]?.find((button) => button.text === 'Leave');
  await act(async () => leave?.onPress?.());
  await waitFor(() => expect(screen).toHavePathname('/add'));
  await waitFor(() => expect(testPhotos.files.size).toBe(0));
  expect(await today()).toEqual([]);
});

test('scanning again keeps the foods the person added', async () => {
  await scan();
  await press('Add missing food');
  await press('Type it in');
  await type('Name', 'Raita');
  await type('Calories (kcal)', '60');
  await press('Save');
  await press('Add to scan');
  await type('Grams of Raita', '50');
  await press('Scan again');
  await press('Find the food');
  expect((await screen.findByLabelText('Grams of Raita')).props.value).toBe('50');
  expect(screen.getAllByLabelText('Grams of Dal')).toHaveLength(1);
});
