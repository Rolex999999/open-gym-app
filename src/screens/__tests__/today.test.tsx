import { renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
import { Dimensions } from 'react-native';

import { formatDate } from '@/diary/dates';
import { addEntries } from '@/diary/diaryStore';
import type { Food } from '@/foods/food';
import { comeBack, followAppState } from '@/test-support/appState';
import { testStorage } from '@/test-support/expoSqliteMock';
import { testHealth } from '@/test-support/healthConnectMock';
import { rice } from '@/test-support/foods';
import { openNodeDb, type NodeDb } from '@/test-support/nodeDb';
import { man } from '@/test-support/profiles';
import { startWith } from '@/test-support/startedDb';
import { press, type } from '@/test-support/ui';
import { newSet } from '@/workouts/workout';
import { addWorkout } from '@/workouts/workoutStore';

jest.mock('expo-sqlite', () => jest.requireActual('@/test-support/expoSqliteMock'));

const TODAY = '2026-12-26';
const stew: Food = {
  ...rice,
  name: 'Stew',
  nutrients: { calories: 200, proteinG: 10, carbsG: 20, sugarsG: 5, fatG: 8 },
  portions: [],
};
let db: NodeDb;
const eat = (date: string, amount: number, name = 'Stew') =>
  addEntries(db, [{ date, meal: 'lunch', food: { ...stew, name }, amount }]);
const open = () => renderRouter('src/app', { initialUrl: '/' });

beforeEach(async () => {
  jest.useFakeTimers({
    now: new Date(2026, 11, 26, 12),
    doNotFake: ['queueMicrotask', 'nextTick', 'setImmediate', 'setTimeout', 'setInterval'],
  });
  db = await startWith({ profile: man });
});
afterEach(() => {
  testStorage.open = openNodeDb;
  jest.useRealTimers();
});

test('the last seven days are shown in words', async () => {
  await eat('2026-12-23', 1380); // 2,760 kcal
  await eat('2026-12-24', 300);
  await open();
  expect(
    await screen.findByRole('button', { name: /23.*Close to your calorie target$/ }),
  ).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: /24.*Food logged$/ })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: /22.*Nothing logged$/ })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: /20.*Nothing logged$/ })).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: /27/ })).toBeNull();
});

describe('another day', () => {
  const shows = async (text: string | RegExp) =>
    expect(await screen.findByText(text)).toBeOnTheScreen();

  beforeEach(() => {
    testHealth.granted = true;
    testHealth.steps = { [TODAY]: 5000, '2026-12-24': 10_000 };
  });

  test('a tap shows its calories, food, steps and calories burned', async () => {
    await eat('2026-12-24', 300, 'Dal');
    await eat(TODAY, 100, 'Tea');
    const at = new Date(2026, 11, 24, 10).getTime();
    const exercises = [{ exerciseId: 'squat-barbell', restSeconds: 90, note: '', sets: [{ ...newSet(), kg: 100, reps: 5, done: true }] }];
    await addWorkout(db, { title: '', startedAt: at, endedAt: at + 3_600_000, exercises });
    await open();
    await press(/24.*Food logged$/);
    await shows('600 kcal');
    expect(screen).toHavePathname('/');
    expect(screen.getByRole('header', { name: formatDate('2026-12-24', TODAY) })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: /24.*Food logged$/ })).toBeSelected();
    expect(screen.getByRole('button', { name: /^Dal/ })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /^Tea/ })).toBeNull();
    expect(await screen.findByLabelText('10,000 of 8,000 steps, Target reached')).toBeOnTheScreen();
    // The whole day at rest, not only until now.
    expect(await screen.findByLabelText('At rest 1,780 kcal')).toBeOnTheScreen();
    expect(screen.getByLabelText('Steps 299 kcal')).toBeOnTheScreen();
    expect(screen.getByLabelText('Workouts 200 kcal')).toBeOnTheScreen();
    // Words that are only true today.
    for (const text of ['Calories today', 'Logged today', 'Tips', /left/]) {
      expect(screen.queryByText(text)).toBeNull();
    }
  });

  test('without food and steps says so', async () => {
    await open();
    await press(/25.*Nothing logged$/);
    await shows('Yesterday');
    await shows('No data');
    await shows('Nothing logged');
  });

  test('older weeks can be reached, but not days to come', async () => {
    await eat('2026-12-17', 300);
    await open();
    expect(await screen.findByRole('button', { name: 'Next week' })).toBeDisabled();
    await press('Previous week');
    await shows('1 week earlier');
    await press(/17.*Food logged$/);
    await shows('600 kcal');
    await press('Next week');
    await shows('Last 7 days');
    expect(await screen.findByRole('header', { name: formatDate('2026-12-24', TODAY) })).toBeOnTheScreen();
  });

  test('a button and the Today tab go back to today', async () => {
    await open();
    await press(/24.*Nothing logged$/);
    await press('Back to today');
    await shows('Calories today');
    expect(screen.queryByText('Back to today')).toBeNull();
    await press(/24.*Nothing logged$/);
    await waitFor(() => expect(screen.queryByText('Calories today')).toBeNull());
    await press('Today', 'tab');
    await shows('Calories today');
  });

  test('opens in the diary to change it', async () => {
    await eat('2026-12-24', 300);
    await open();
    await press(/24.*Food logged$/);
    await press('Diary', 'button');
    await waitFor(() => expect(screen).toHavePathname('/diary'));
    expect(await screen.findByLabelText('Total 600 kcal')).toBeOnTheScreen();
  });

  test('a new day starts with today again', async () => {
    followAppState();
    await open();
    await press(/24.*Nothing logged$/);
    await shows('Back to today');
    jest.setSystemTime(new Date(2026, 11, 27, 8));
    await comeBack();
    await shows('Calories today');
  });
});

test('a day with food has a solid circle, also when it was drawn empty before', async () => {
  await eat('2026-12-24', 300);
  await open();
  const day = await screen.findByRole('button', { name: /24.*Food logged$/ });
  // Android keeps the old dashes unless the new style says solid.
  expect(within(day).getByTestId('circle')).toHaveStyle({ borderStyle: 'solid' });
});

test('the streak counts days in a row, and opens Progress', async () => {
  await eat('2026-12-24', 100);
  await eat('2026-12-25', 100);
  await open();
  await press('2-day streak');
  await waitFor(() => expect(screen).toHavePathname('/progress'));
});

test('the newest three foods are listed and can be opened', async () => {
  for (const name of ['Dal', 'Roti', 'Curd', 'Tea']) await eat(TODAY, 100, name);
  await open();
  await screen.findByRole('button', { name: /^Tea/ });
  expect(screen.getByRole('button', { name: /^Roti/ })).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: /^Dal/ })).toBeNull();
  await press(/^Tea/);
  await waitFor(() => expect(screen).toHavePathname('/entry'));
});

test('an empty day points to the add button', async () => {
  await open();
  expect(await screen.findByText('Tap + to add your first food today.')).toBeOnTheScreen();
});

test('without calorie targets there is no streak and no day is judged', async () => {
  db = await startWith({ profile: { ...man, needsProfessionalAdvice: true } });
  await eat('2026-12-25', 1380);
  await open();
  expect(await screen.findByRole('button', { name: /25.*Food logged$/ })).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: /streak/ })).toBeNull();
});

test('More opens from Today', async () => {
  await open();
  await press('More');
  expect(await screen.findByText('Storage: ready')).toBeOnTheScreen();
});

describe('tips', () => {
  test('follow the diary', async () => {
    await open();
    expect(await screen.findByText('Add what you eat to get food tips.')).toBeOnTheScreen();
    await press('Add', 'tab');
    await type('Search foods', 'dal');
    await press(/^Dal,/);
    await press('Add to diary');
    await press('Today', 'tab');
    expect(await screen.findByText(/g of protein left today\./)).toBeOnTheScreen();
    expect(screen.queryByText('Add what you eat to get food tips.')).toBeNull();
  });

  test('look at the week before', async () => {
    for (const day of [20, 21, 22, 23]) await eat(`2026-12-${day}`, 1000);
    await open();
    expect(
      await screen.findByText(
        'You were under your protein target on 4 of 4 days with enough food logged.',
      ),
    ).toBeOnTheScreen();
  });

  test('start again after midnight', async () => {
    followAppState();
    await eat(TODAY, 300);
    await open();
    await screen.findByText(/g of protein left today\./);
    jest.setSystemTime(new Date(2026, 11, 27, 8));
    await comeBack();
    expect(await screen.findByText('Add what you eat to get food tips.')).toBeOnTheScreen();
    expect(screen.queryByText(/g of protein left today\./)).toBeNull();
  });

  test('of today still show when the week cannot be read', async () => {
    await eat(TODAY, 300);
    const read = db.getAllAsync;
    db.getAllAsync = async (sql, ...params) => {
      if (params[0] === '2026-12-19') throw new Error('disk error');
      return read(sql, ...params);
    };
    await open();
    expect(await screen.findByText(/g of protein left today\./)).toBeOnTheScreen();
  });

  test('say up to when a food of today cannot be read', async () => {
    await eat(TODAY, 300);
    await db.runAsync(
      "INSERT INTO diary_entries (date, meal, food, amount, created_at) VALUES (?, 'lunch', '{broken', 1, '')",
      TODAY,
    );
    await open();
    expect(await screen.findByText(/^You have up to 98 g of protein left today\./)).toBeOnTheScreen();
  });

  test('without any there is no empty card', async () => {
    db = await startWith({ setupSkipped: true });
    await open();
    await screen.findByText('Logged today');
    expect(screen.queryByText('Tips')).toBeNull();
  });
});

test.each([
  [2, 'Hello'],
  [5, 'Good morning'],
  [12, 'Good afternoon'],
  [18, 'Good evening'],
])('at %s o’clock it says %s', async (hour, greeting) => {
  jest.setSystemTime(new Date(2026, 11, 26, hour, 30));
  await open();
  expect(await screen.findByText(greeting)).toBeOnTheScreen();
});

test('with large text the greeting gets the whole width, so words stay whole', async () => {
  const usual = Dimensions.get('window');
  Dimensions.set({ window: { ...usual, fontScale: 2 }, screen: usual });
  try {
    await open();
    await screen.findByRole('header', { name: /^(Good|Hello)/ });
    expect(screen.getByTestId('page-names')).toHaveStyle({ minWidth: '100%' });
  } finally {
    Dimensions.set({ window: usual, screen: usual });
  }
});
