import { act, fireEvent } from '@testing-library/react-native';
import { renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { addEntries, getDay, type Meal } from '@/diary/diaryStore';
import type { Food } from '@/foods/food';
import { toDateString } from '@/nutrition/profile';
import { AppState } from 'react-native';
import { testStorage } from '@/test-support/expoSqliteMock';
import { rice } from '@/test-support/foods';
import { openNodeDb, type NodeDb } from '@/test-support/nodeDb';
import { man } from '@/test-support/profiles';
import { startWith } from '@/test-support/startedDb';
import { press, type } from '@/test-support/ui';

jest.mock('expo-sqlite', () => jest.requireActual('@/test-support/expoSqliteMock'));

const TODAY = '2026-12-26';
const YESTERDAY = '2026-12-25';
/** 100 g has 200 kcal, 10 g protein, 20 g carbs, 5 g sugars and 8 g fat. */
const stew: Food = {
  ...rice,
  name: 'Stew',
  nutrients: { calories: 200, proteinG: 10, carbsG: 20, sugarsG: 5, fatG: 8 },
  portions: [],
};
const mystery: Food = { ...stew, name: 'Mystery', nutrients: { ...stew.nutrients, proteinG: null } };

let db: NodeDb;

const eat = (food: Food, amount: number, meal: Meal = 'lunch', date = TODAY) =>
  addEntries(db, [{ date, meal, food, amount }]);

const open = (initialUrl: string) => renderRouter('src/app', { initialUrl });
const entries = async (date = TODAY) => (await getDay(db, date)).entries;

beforeEach(async () => {
  jest.useFakeTimers({
    now: new Date(2026, 11, 26, 12),
    doNotFake: ['queueMicrotask', 'nextTick', 'setImmediate', 'setTimeout', 'setInterval'],
  });
  db = await startWith({ profile: { ...man, ageRecordedOn: TODAY } });
});
afterEach(() => {
  testStorage.open = openNodeDb;
  jest.useRealTimers();
});

test('the clock is set for these tests', () => {
  expect(toDateString(new Date())).toBe(TODAY);
});

test('Today adds up the day and shows what is left', async () => {
  await eat(stew, 300);
  await eat(stew, 200, 'dinner');
  await eat(stew, 900, 'lunch', YESTERDAY);
  await open('/');
  expect(await screen.findByText('1,760 kcal left')).toBeOnTheScreen();
  expect(screen.getByText('1,000 of 2,760 kcal')).toBeOnTheScreen();
  expect(screen.getByLabelText('Protein, 50 of 128 g, 78 g left')).toBeOnTheScreen();
  expect(screen.getByLabelText('Sugars 25 g')).toBeOnTheScreen();
  expect(screen.getByText('Good afternoon')).toBeOnTheScreen();
  await press('Add', 'tab');
  expect(await screen.findByLabelText('Search foods')).toBeOnTheScreen();
});

test('unknown values say at least', async () => {
  await eat(stew, 100);
  await eat(mystery, 100);
  await open('/');
  expect(
    await screen.findByLabelText('Protein, At least 10 of 128 g, Up to 118 g left'),
  ).toHaveTextContent(/At least/);
  expect(screen.getByLabelText('Fat, 16 of 92 g, 76 g left')).not.toHaveTextContent(/At least/);
  expect(
    screen.getByText('Some foods have missing values, so totals may be higher.'),
  ).toBeOnTheScreen();
});

test('going over is plain', async () => {
  await eat(stew, 1480);
  await open('/');
  expect(await screen.findByText('200 kcal over')).toBeOnTheScreen();
});

test('tracking only shows totals without targets', async () => {
  db = await startWith({ profile: { ...man, needsProfessionalAdvice: true, ageRecordedOn: TODAY } });
  await eat(stew, 100);
  await open('/');
  expect(await screen.findByText('200 kcal')).toBeOnTheScreen();
  expect(screen.getByLabelText('Protein, 10 g')).toBeOnTheScreen();
  expect(screen.queryByText(/ left$/)).toBeNull();
});

test('skipped setup still shows totals', async () => {
  db = await startWith({ setupSkipped: true });
  await eat(stew, 100);
  await open('/');
  expect(await screen.findByText('200 kcal')).toBeOnTheScreen();
  expect(screen.getByText('Set up your profile to get daily targets.')).toBeOnTheScreen();
});

test('damaged entries are mentioned', async () => {
  await eat(stew, 100);
  await db.runAsync(
    "INSERT INTO diary_entries (date, meal, food, amount, created_at) VALUES (?, 'lunch', '{broken', 1, '')",
    TODAY,
  );
  await open('/diary');
  expect(
    await screen.findByText('1 item could not be read, so totals may be too low.'),
  ).toBeOnTheScreen();
  await press('Today', 'tab');
  expect(
    await screen.findByText('1 item could not be read, so totals may be too low.'),
  ).toBeOnTheScreen();
});

test('a full day can be logged', async () => {
  await open('/diary');
  for (const meal of ['breakfast', 'lunch', 'dinner', 'snacks']) {
    await press(`Add to ${meal}`);
    await type('Search foods', 'dal');
    await press(/^Dal,/);
    await press('Add to diary');
    await waitFor(() => expect(screen).toHavePathname('/diary'));
  }
  expect(await screen.findByLabelText('Total 1,392 kcal')).toBeOnTheScreen();
  expect((await entries()).map((e) => e.meal)).toEqual(['breakfast', 'lunch', 'dinner', 'snacks']);
});

test('days can be browsed, but not the future', async () => {
  await eat(stew, 100, 'lunch', YESTERDAY);
  await open('/diary');
  expect(await screen.findByLabelText('Total 0 kcal')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Next day' })).toBeDisabled();
  await press('Previous day');
  expect(await screen.findByRole('button', { name: 'Stew, 100 g, 200 kcal' })).toBeOnTheScreen();
  expect(screen.getByText('Yesterday')).toBeOnTheScreen();
  await press('Previous day');
  // The order of the words depends on the language of the computer.
  expect(await screen.findByText(/^Thursday.*24/)).toBeOnTheScreen();
  await press('Back to today');
  expect(await screen.findByLabelText('Total 0 kcal')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Back to today' })).toBeNull();
});

test("food added from yesterday's diary goes to yesterday, and the Add tab to today", async () => {
  await open('/diary');
  await press('Previous day');
  await press('Add to dinner');
  await type('Search foods', 'dal');
  await press(/^Dal,/);
  await press('Add to diary');
  expect(await screen.findByText('Yesterday')).toBeOnTheScreen();
  expect(await entries(YESTERDAY)).toMatchObject([{ meal: 'dinner', food: { name: 'Dal' } }]);

  await press('Add', 'tab');
  await type('Search foods', 'dal');
  await press(/^Dal,/);
  await press('Add to diary');
  expect(await screen.findByLabelText('Total 348 kcal')).toBeOnTheScreen();
  expect(screen.queryByText('Yesterday')).toBeNull();
  expect(await entries(TODAY)).toMatchObject([{ meal: 'lunch' }]);
});

test('Repeat today copies the meal once', async () => {
  await eat(stew, 100, 'dinner', YESTERDAY);
  await eat(mystery, 50, 'dinner', YESTERDAY);
  await eat(stew, 100, 'lunch', YESTERDAY);
  await open('/diary');
  await screen.findByLabelText('Total 0 kcal');
  expect(screen.queryByRole('button', { name: /^Repeat/ })).toBeNull();
  await press('Previous day');
  const button = await screen.findByRole('button', { name: 'Repeat dinner today' });
  await fireEvent.press(button);
  expect(await screen.findByText('Added to dinner today.')).toBeOnTheScreen();
  expect(await entries()).toMatchObject([
    { meal: 'dinner', amount: 100, food: { name: 'Stew' } },
    { meal: 'dinner', amount: 50, food: { name: 'Mystery' } },
  ]);
  expect(screen.queryByRole('button', { name: 'Repeat dinner today' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Repeat lunch today' })).toBeOnTheScreen();
});

test('an entry can be changed, and Today follows', async () => {
  await eat(stew, 100);
  await open('/diary');
  await press('Stew, 100 g, 200 kcal');
  expect(await screen.findByLabelText('How many grams')).toHaveDisplayValue('100');
  await type('How many grams', '150');
  await press('Dinner', 'radio');
  await press('Save changes');
  expect(await screen.findByRole('button', { name: 'Stew, 150 g, 300 kcal' })).toBeOnTheScreen();
  expect(await entries()).toMatchObject([{ amount: 150, meal: 'dinner' }]);
  await press('Today', 'tab');
  expect(await screen.findByText('300 of 2,760 kcal')).toBeOnTheScreen();
});

test('deleting asks first', async () => {
  await eat(stew, 100);
  await open('/diary');
  await press('Stew, 100 g, 200 kcal');
  await press('Delete');
  expect(await screen.findByText('Delete this food from your diary?')).toBeOnTheScreen();
  await press('Keep it');
  expect(await entries()).toHaveLength(1);
  await press('Delete');
  await press('Delete food');
  expect(await screen.findByLabelText('Total 0 kcal')).toBeOnTheScreen();
  expect(await entries()).toEqual([]);
});

test('an entry that is gone says so', async () => {
  await open('/entry?id=99&date=2026-12-26');
  expect(await screen.findByText('This food is no longer in your diary.')).toBeOnTheScreen();
});

test('bars are hidden from screen readers', async () => {
  await eat(stew, 100);
  await open('/');
  await screen.findByLabelText('Protein, 10 of 128 g, 118 g left');
  expect(screen.queryAllByTestId('bar')).toEqual([]);
  expect(screen.queryAllByTestId('bar', { includeHiddenElements: true })).toHaveLength(4);
});

test('food added after midnight goes to the new day', async () => {
  await open('/diary');
  await press('Add to snacks');
  await type('Search foods', 'dal');
  await press(/^Dal,/);
  jest.setSystemTime(new Date(2026, 11, 27, 0, 5));
  await press('Add to diary');
  await waitFor(() => expect(screen).toHavePathname('/diary'));
  expect(await entries('2026-12-27')).toHaveLength(1);
  expect(await entries(TODAY)).toEqual([]);
});

test('the greeting follows the time of day', async () => {
  const listen = jest.spyOn(AppState, 'addEventListener');
  await open('/');
  await screen.findByText('Good afternoon');
  jest.setSystemTime(new Date(2026, 11, 26, 20));
  await act(async () => listen.mock.calls.forEach(([, f]) => f('active')));
  expect(await screen.findByText('Good evening')).toBeOnTheScreen();
});

test('an amount from portions reopens as a tidy number', async () => {
  await eat(stew, 28.35 * 3);
  await open('/diary');
  await press(/^Stew,/);
  expect(await screen.findByLabelText('How many grams')).toHaveDisplayValue('85.05');
});
