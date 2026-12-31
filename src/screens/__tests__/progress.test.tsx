import { userEvent } from '@testing-library/react-native';
import { renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { Dimensions } from 'react-native';

import { saveSteps } from '@/steps/stepStore';
import { addDays } from '@/diary/dates';
import { addEntries } from '@/diary/diaryStore';
import type { Food } from '@/foods/food';
import { getSetting } from '@/storage/settings';
import { testStorage } from '@/test-support/expoSqliteMock';
import { rice } from '@/test-support/foods';
import { testHealth } from '@/test-support/healthConnectMock';
import { openNodeDb, type NodeDb } from '@/test-support/nodeDb';
import { man } from '@/test-support/profiles';
import { startWith } from '@/test-support/startedDb';
import { press, type } from '@/test-support/ui';
import { isGoal } from '@/weight/weight';
import { listWeights, saveWeight } from '@/weight/weightStore';

jest.mock('expo-sqlite', () => jest.requireActual('@/test-support/expoSqliteMock'));

const TODAY = '2026-12-26'; // A Saturday
const stew: Food = {
  ...rice,
  name: 'Stew',
  nutrients: { calories: 200, proteinG: 10, carbsG: 20, sugarsG: 5, fatG: 8 },
  portions: [],
};
let db: NodeDb;
const usual = Dimensions.get('window');
const textSize = (fontScale: number) =>
  Dimensions.set({ window: { ...usual, fontScale }, screen: usual });
const eat = (date: string, amount: number) =>
  addEntries(db, [{ date, meal: 'lunch', food: stew, amount }]);
const open = (initialUrl = '/progress') => renderRouter('src/app', { initialUrl });
const shows = async (text: string | RegExp) =>
  expect(await screen.findByText(text)).toBeOnTheScreen();
const row = async (label: string | RegExp) =>
  expect(await screen.findByLabelText(label)).toBeOnTheScreen();
const start = async (settings: Record<string, unknown>, weights: [string, number][] = []) => {
  db = await startWith(settings);
  for (const [date, kg] of weights) await saveWeight(db, date, kg);
};

beforeEach(async () => {
  jest.useFakeTimers({
    now: new Date(2026, 11, 26, 12),
    doNotFake: ['queueMicrotask', 'nextTick', 'setImmediate', 'setTimeout', 'setInterval'],
  });
  textSize(1);
  await start({ profile: man }, [[TODAY, 80]]);
});
afterEach(() => {
  testStorage.open = openNodeDb;
  jest.useRealTimers();
});

test('shows the streak and all days with food', async () => {
  for (const date of ['2026-12-01', '2026-12-24', '2026-12-25']) await eat(date, 100);
  await open();
  await shows('2-day streak');
  await row('Days logged 3');
});

test('a new weight changes the profile and is shown', async () => {
  await open();
  await shows('80 kg');
  await press('Log weight');
  await type('Weight (kg)', '78,5');
  await press('Save');
  await waitFor(() => expect(screen).toHavePathname('/progress'));
  await shows('78.5 kg');
  expect(await listWeights(db)).toEqual([{ date: TODAY, kg: 78.5 }]);
});

test('an earlier weight can be added and removed, but not a future one', async () => {
  await open('/weight');
  expect(await screen.findByRole('button', { name: 'Next day' })).toBeDisabled();
  expect(screen.getByLabelText('Weight (kg)')).toHaveDisplayValue('80');
  await press('Previous day');
  expect(await screen.findByLabelText('Weight (kg)')).toHaveDisplayValue('');
  expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull();
  await type('Weight (kg)', '81');
  await press('Save');
  await waitFor(() => expect(screen).toHavePathname('/'));
  expect(await listWeights(db)).toHaveLength(2);
});

test('a weight can be deleted after asking', async () => {
  await open('/weight');
  await press('Delete');
  await shows('Delete this weight?');
  await press('Delete weight');
  await waitFor(() => expect(screen).toHavePathname('/'));
  expect(await listWeights(db)).toEqual([]);
});

test('impossible weights are refused, and a failed save says so', async () => {
  await open('/weight');
  await type('Weight (kg)', '8');
  await press('Save');
  await shows('Enter a weight from 30 to 300 kg.');
  db.runAsync = async () => {
    throw new Error('disk full');
  };
  await type('Weight (kg)', '81');
  await press('Save');
  await shows('This could not be saved. Check that your phone has free space, then try again.');
});

test('weight changes say when there is not enough data', async () => {
  await start({ profile: man }, [['2026-12-10', 82], [TODAY, 80]]);
  await open();
  await row('7 days −2.0 kg');
  await row('90 days Not enough data');
  await row('All time −2.0 kg');
  await row('Weight went from 82 kg to 80 kg.');
});

test('one weight draws no line', async () => {
  await open();
  await shows('Log your weight on another day to see a line here.');
});

test('a goal shows how far along you are', async () => {
  await start({ profile: man }, [['2026-12-10', 70], [TODAY, 80]]);
  await open();
  await press('Set a goal weight');
  await type('Goal weight (kg)', '76');
  await press('Save');
  await shows('0% of the way to your goal');
  await row('Start 80 kg');
  await row('Goal 76 kg');
  await press('Log weight');
  await type('Weight (kg)', '78');
  await press('Save');
  await shows('50% of the way to your goal');
});

test('a goal under a healthy weight is refused', async () => {
  await open('/goal-weight');
  await type('Goal weight (kg)', '59.9');
  await press('Save');
  await shows(
    'For your height, the lowest goal Photo Gym accepts is 60 kg. For less, talk to a doctor or dietitian.',
  );
});

test('a goal can be removed', async () => {
  await start({ profile: man, goalWeight: { kg: 76, startKg: 84 } }, [[TODAY, 80]]);
  await open();
  await press('Change goal');
  await press('Remove goal');
  expect(await screen.findByRole('button', { name: 'Set a goal weight' })).toBeOnTheScreen();
});

describe('reaching the goal weight', () => {
  const CHEER = 'You reached your goal weight!';
  const log = async (kg: string) => {
    await press('Log weight');
    await type('Weight (kg)', kg);
    await press('Save');
  };

  test('is celebrated once', async () => {
    await start({ profile: { ...man, goal: 'lose' }, goalWeight: { kg: 76, startKg: 84 } }, [['2026-12-20', 80]]);
    await open();
    await log('77');
    await shows('77 kg');
    expect(screen.queryByText(CHEER)).toBeNull();
    await log('76');
    await shows(CHEER);
    // Progress behind it shows the start too.
    expect(screen.getAllByLabelText('Start 84 kg').length).toBeGreaterThan(0);
    await row('Today 76 kg');
    await shows('Your calorie target now keeps your weight steady.');
    await press('Done');
    await waitFor(() => expect(screen.queryByText(CHEER)).toBeNull());
    await waitFor(async () =>
      expect(await getSetting(db, 'goalWeight', isGoal, null)).toEqual({ kg: 76, startKg: 84, celebratedOn: TODAY }),
    );
  });

  test('is not celebrated again after opening the app', async () => {
    await start({ profile: man, goalWeight: { kg: 76, startKg: 84, celebratedOn: TODAY } }, [[TODAY, 75]]);
    await open();
    await shows('75 kg');
    expect(screen.queryByText(CHEER)).toBeNull();
  });

  test('leads to a new goal', async () => {
    await start({ profile: man, goalWeight: { kg: 76, startKg: 84 } }, [[TODAY, 76]]);
    await open();
    await shows(CHEER);
    // The page behind has a button with this name too, but it cannot be used now.
    const buttons = screen.getAllByRole('button', { name: 'Change goal' });
    await userEvent.press(buttons[buttons.length - 1]);
    await waitFor(() => expect(screen).toHavePathname('/goal-weight'));
    expect(screen.queryByText(CHEER)).toBeNull();
  });

  test('is not celebrated for people without calorie targets', async () => {
    await start({ profile: { ...man, needsProfessionalAdvice: true }, goalWeight: { kg: 76, startKg: 84 } }, [[TODAY, 76]]);
    await open();
    await shows('76 kg');
    expect(screen.queryByText(CHEER)).toBeNull();
  });
});

test('average calories follow the chosen week and leave out today', async () => {
  await eat('2026-12-22', 500);
  await eat('2026-12-23', 1000);
  await eat(TODAY, 100);
  await eat('2026-12-16', 300);
  await open();
  await shows('1,500 kcal a day');
  await row('Protein 75 g');
  await shows('Average of 2 finished days with food.');
  await press('Last week', 'radio');
  await shows('600 kcal a day');
  await press('3 weeks ago', 'radio');
  await shows('No finished days with food in this week.');
});

test('BMI comes with its group and a warning', async () => {
  await open();
  await shows('24.7');
  await shows('Healthy');
  await shows('BMI is a rough guide. It does not know muscle, age or build.');
});

test('steps of the last days are shown', async () => {
  testHealth.granted = true;
  testHealth.steps = { [TODAY]: 5200, [addDays(TODAY, -1)]: 9000 };
  await open();
  await row(/9,000 steps/);
  await press('See all weeks');
  await waitFor(() => expect(screen).toHavePathname('/steps'));
});

test('large text gets a list instead of bars', async () => {
  textSize(2);
  await eat('2026-12-22', 500);
  await open();
  await shows(/Tue 1,000 kcal Wed/);
  expect(screen.queryAllByTestId('week-bar', { includeHiddenElements: true })).toEqual([]);
});

test('without step access, Progress offers it', async () => {
  testHealth.granted = false;
  await open();
  expect(await screen.findByRole('button', { name: 'Count my steps' })).toBeOnTheScreen();
});

test.each([
  ['the health question', { ...man, needsProfessionalAdvice: true }],
  ['an age under 18', { ...man, age: 16 }],
])('with %s there is no streak, goal, change or BMI', async (_, profile) => {
  await start({ profile, goalWeight: { kg: 60, startKg: 84 } }, [['2026-12-10', 84], [TODAY, 80]]);
  await eat('2026-12-25', 100);
  await open();
  await shows('80 kg');
  expect(screen.getByRole('button', { name: 'Log weight' })).toBeOnTheScreen();
  await shows('200 kcal a day');
  expect(screen.queryByText(/streak|goal|BMI|Healthy|All time/)).toBeNull();
  expect(screen.queryByRole('button', { name: /goal/ })).toBeNull();
});

test('the goal page is closed to them too', async () => {
  await start({ profile: { ...man, needsProfessionalAdvice: true } });
  await open('/goal-weight');
  await shows('Photo Gym does not set a goal weight for you. Your doctor or dietitian can help.');
  expect(screen.queryByLabelText('Goal weight (kg)')).toBeNull();
});

test('without a profile, weight and calories still work', async () => {
  await start({ setupSkipped: true });
  await open();
  await shows('Log your weight to see how it changes.');
  expect(screen.queryByText('Your BMI')).toBeNull();
  await press('Log weight');
  await type('Weight (kg)', '70');
  await press('Save');
  await shows('70 kg');
});

test('pounds are used when chosen', async () => {
  await start({ profile: man, units: 'imperial' }, [['2026-12-10', 81], [TODAY, 80]]);
  await open();
  await shows('176 lb');
  await row('All time −2.2 lb');
  await press('Log weight');
  expect(await screen.findByLabelText('Weight (lb)')).toHaveDisplayValue('176');
});

test('saving an unchanged weight in pounds keeps the exact weight', async () => {
  await start({ profile: man, units: 'imperial' }, [[TODAY, 72.5]]);
  await open('/weight');
  expect(await screen.findByLabelText('Weight (lb)')).toHaveDisplayValue('160');
  await press('Save');
  await waitFor(() => expect(screen).toHavePathname('/'));
  expect(await listWeights(db)).toEqual([{ date: TODAY, kg: 72.5 }]);
});

describe('month by month', () => {
  const month = (name: string) => new RegExp(`^${name}: `);
  const bars = () => screen.queryAllByTestId('month-bar', { includeHiddenElements: true });

  test('shows the average of finished days, and never 0 for no data', async () => {
    await eat('2026-12-01', 1000);
    await eat('2026-12-02', 500);
    await eat(TODAY, 5000);
    await eat('2026-10-31', 900);
    await open();
    await row('December: 1,500 kcal a day, 2 days');
    await shows('1,500 kcal, 2 days');
    await row('October: 1,800 kcal a day, 1 day');
    await row('November: no data');
    await row('July: no data');
    expect(screen.queryByLabelText(month('June'))).toBeNull();
    expect(bars()).toHaveLength(6);
  });

  test('steps come from the saved days', async () => {
    await saveSteps(db, [
      { date: '2026-11-03', steps: 4000 },
      { date: '2026-11-04', steps: 9000 },
      { date: '2026-11-05', steps: null },
      { date: TODAY, steps: 20 },
    ]);
    await open();
    await press('Steps', 'radio');
    await row('November: 6,500 steps a day, 2 days');
    await row('December: no data');
  });

  test('an unknown value makes it at least', async () => {
    const unknown = { ...stew, nutrients: { ...stew.nutrients, calories: null } };
    await addEntries(db, [{ date: '2026-12-01', meal: 'lunch', food: unknown, amount: 100 }]);
    await eat('2026-12-01', 100);
    await open();
    await row('December: at least 200 kcal a day, 1 day');
  });

  test('without any data it says so', async () => {
    await open();
    await shows('No finished days in the last six months.');
    expect(bars()).toEqual([]);
  });

  test('people without calorie targets see no target line', async () => {
    await start({ profile: { ...man, needsProfessionalAdvice: true } });
    await eat('2026-12-01', 1000);
    await open();
    await row('December: 2,000 kcal a day, 1 day');
    expect(screen.queryByText(/line is your target/)).toBeNull();
  });

  test('large text shows the words without bars', async () => {
    textSize(2);
    await eat('2026-12-01', 1000);
    await open();
    await row('December: 2,000 kcal a day, 1 day');
    expect(bars()).toEqual([]);
  });
});
