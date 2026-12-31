import { act, fireEvent } from '@testing-library/react-native';
import { renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { BackHandler, Dimensions } from 'react-native';

import { TICK } from '@/components/Ruler';
import { ITEM } from '@/components/Wheel';
import { setCurrentLanguage } from '@/i18n';
import { getTargets } from '@/nutrition/targets';
import { getSetting } from '@/storage/settings';
import { testStorage } from '@/test-support/expoSqliteMock';
import { openNodeDb, type NodeDb } from '@/test-support/nodeDb';
import { man } from '@/test-support/profiles';
import { startWith } from '@/test-support/startedDb';
import { press, type } from '@/test-support/ui';
import { listWeights, saveWeight } from '@/weight/weightStore';

jest.mock('expo-sqlite', () => jest.requireActual('@/test-support/expoSqliteMock'));

const NOW = new Date(2026, 11, 26, 12);
const usual = Dimensions.get('window');
const textSize = (fontScale: number) =>
  Dimensions.set({ window: { ...usual, fontScale }, screen: usual });
let db: NodeDb;
const anything = (value: unknown): value is unknown => value !== undefined;
const setting = (key: string) => getSetting(db, key, anything, null);
const open = (initialUrl = '/') => renderRouter('src/app', { initialUrl });
const shows = async (text: string | RegExp) =>
  expect(await screen.findByText(text)).toBeOnTheScreen();
const isOff = async () =>
  expect(await screen.findByRole('button', { name: 'Continue' })).toBeDisabled();
const next = () => press('Continue');
const turn = async (wheel: number, to: number) =>
  fireEvent((await screen.findAllByTestId('wheel', { includeHiddenElements: true }))[wheel], 'momentumScrollEnd', {
    nativeEvent: { contentOffset: { x: 0, y: ITEM * to } },
  });
const typeBirth = async (day: string, month: string, year: string) => {
  await press('Type it instead');
  await type('Day', day);
  await type('Month (1 to 12)', month);
  await type('Year', year);
};
/** From the language to the question about the body. */
const begin = async () => {
  await open();
  await shows('Choose your language');
  await next();
  await shows('Welcome to Photo Gym');
  await press('Start');
  await shows('Which formula fits your body?');
};
/** `man`, but with a birth date. */
const answerUntil = async (last: string) => {
  const steps: [string, () => Promise<void>][] = [
    ['sex', () => press('Male', 'radio')],
    ['activity', () => press(/^Active most days/, 'radio')],
    [
      'height',
      async () => {
        await press('Type it instead');
        await type('Height (cm)', '180');
      },
    ],
    [
      'weight',
      async () => {
        await press('Type it instead');
        await type('Weight (kg)', '80');
      },
    ],
    ['birth', () => typeBirth('26', '12', '1996')],
    ['advice', () => press('No', 'radio')],
    ['goal', () => press('Stay the same', 'radio')],
    ['diet', () => press('No specific diet', 'radio')],
    ['allergies', () => press('None', 'radio')],
  ];
  for (const [name, answer] of steps) {
    if (name === last) return;
    await answer();
    await next();
  }
};

beforeEach(async () => {
  jest.useFakeTimers({
    now: NOW,
    doNotFake: ['queueMicrotask', 'nextTick', 'setImmediate', 'setTimeout', 'setInterval'],
  });
  textSize(1);
  db = await startWith({});
});
afterEach(() => {
  Dimensions.set({ window: usual, screen: usual });
  testStorage.open = openNodeDb;
  setCurrentLanguage('en');
  jest.restoreAllMocks();
  jest.useRealTimers();
});

test('all questions lead to the same targets as before, and to Today', async () => {
  await begin();
  await isOff();
  await answerUntil('plan');
  await shows('Your plan');
  const { nutrition } = getTargets(man, {}, NOW);
  expect(screen.getByLabelText(`Calories ${nutrition?.calories.toLocaleString()} kcal`)).toBeOnTheScreen();
  await shows('These are estimates, not medical advice.');
  expect(await setting('profile')).toBeNull();
  await press('Looks good');
  await screen.findByRole('tab', { name: 'Today' });
  expect(await setting('profile')).toEqual({ ...man, birthDate: '1996-12-26' });
  expect(await setting('startAnswers')).toBeNull();
  expect(await listWeights(db)).toEqual([{ date: '2026-12-26', kg: 80 }]);
});

test('going back keeps the answers, also with the phone’s own button', async () => {
  const pressed: Parameters<typeof BackHandler.addEventListener>[1][] = [];
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_, listener) => {
    pressed.push(listener);
    return { remove: () => pressed.splice(pressed.indexOf(listener), 1) };
  });
  await begin();
  await press('Female', 'radio');
  await next();
  await shows('How active are you?');
  await press('Back');
  await shows('Which formula fits your body?');
  expect(screen.getByRole('radio', { name: 'Female' })).toBeChecked();
  await next();
  await shows('How active are you?');
  await act(async () => void pressed.at(-1)?.({} as never));
  await shows('Which formula fits your body?');
});

test('the answers are still there after Android closed the app', async () => {
  await begin();
  await answerUntil('advice');
  await shows(/^Are you pregnant/);
  await waitFor(async () => expect(await setting('startAnswers')).toMatchObject({ step: 'advice' }));
  await screen.unmount();
  await open();
  await shows(/^Are you pregnant/);
  await press('Back');
  await shows('When were you born?');
  await press('Type it instead');
  expect(screen.getByLabelText('Year')).toHaveDisplayValue('1996');
});

test('damaged answers start again', async () => {
  db = await startWith({ startAnswers: { step: 'plan', sex: 'robot' } });
  await open();
  await shows('Choose your language');
});

test('the welcome page has no way around the questions, and Other explains nothing', async () => {
  await begin();
  expect(screen.queryByText(/middle of the two/)).toBeNull();
  expect(screen.getByRole('radio', { name: 'Other' })).toBeOnTheScreen();
  await press('Back');
  await shows('Welcome to Photo Gym');
  expect(screen.queryByText(/skip/i)).toBeNull();
});

test('wheels: feet and inches, and a day that fits the month', async () => {
  await begin();
  await answerUntil('height');
  await press('ft, in', 'radio');
  await turn(0, 2);
  await turn(1, 6);
  await next();
  await press('lb', 'radio');
  await next();
  await shows('When were you born?');
  await isOff();
  // January 31 becomes February 28 in 2001. The years start 101 years ago.
  await turn(2, 76);
  await turn(1, 30);
  await turn(0, 1);
  await press('Type it instead');
  expect(await screen.findByLabelText('Day')).toHaveDisplayValue('28');
  await next();
  await waitFor(async () =>
    expect(await setting('startAnswers')).toMatchObject({
      heightCm: 167.6,
      units: 'imperial',
      birthDate: '2001-02-28',
    }),
  );
});

test.each([
  ['29', '2', '2001', 'This is not a real date.'],
  ['30', '2', '2000', 'This is not a real date.'],
  ['1', '1', '2027', 'Photo Gym is for people from 13 to 100 years old.'],
  ['27', '12', '2013', 'Photo Gym is for people from 13 to 100 years old.'],
])('a birth date of %s/%s/%s is refused', async (day, month, year, message) => {
  await begin();
  await answerUntil('birth');
  await typeBirth(day, month, year);
  await shows(message);
  await isOff();
});

test('a height or weight that cannot be right is explained', async () => {
  await begin();
  await answerUntil('height');
  await press('Type it instead');
  await type('Height (cm)', '18');
  await shows('Enter a height from 100 to 250 cm.');
  await isOff();
});

test('someone under 18 gets a plan without calories', async () => {
  await begin();
  await answerUntil('birth');
  await typeBirth('1', '6', '2010');
  await next();
  await press('No', 'radio');
  await next();
  await press('Lose weight', 'radio');
  await next();
  await press(/^Vegan/, 'radio');
  await next();
  await press('None', 'radio');
  await next();
  await shows(/does not set calorie targets for under-18s/);
  expect(screen.queryByText('Calories')).toBeNull();
});

test('allergies: none and others exclude each other, and own words count', async () => {
  await begin();
  await answerUntil('allergies');
  await isOff();
  await press('None', 'radio');
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Milk' }));
  expect(screen.getByRole('radio', { name: 'None' })).not.toBeChecked();
  await type('Other allergies', 'Kiwi، mustard');
  await next();
  await press('Looks good');
  await screen.findByRole('tab', { name: 'Today' });
  expect(await setting('profile')).toMatchObject({ allergies: ['milk', 'kiwi', 'mustard'] });
});

test('a plan that cannot be saved says so and can be tried again', async () => {
  await begin();
  await answerUntil('plan');
  const run = db.runAsync;
  db.runAsync = async () => {
    throw new Error('full');
  };
  await press('Looks good');
  await shows(/could not be saved/);
  db.runAsync = run;
  await press('Looks good');
  await screen.findByRole('tab', { name: 'Today' });
});

test('large text always gets text fields', async () => {
  textSize(2);
  await begin();
  await answerUntil('height');
  expect(await screen.findByLabelText('Height (cm)')).toHaveDisplayValue('170');
  expect(screen.queryByText('Choose instead')).toBeNull();
});

test('the questions can be answered again, starting with the saved answers', async () => {
  db = await startWith({ profile: man });
  await open('/profile');
  await press('Answer the questions again');
  await shows('Which formula fits your body?');
  expect(screen.getByRole('radio', { name: 'Male' })).toBeChecked();
  await press('Female', 'radio');
  for (let page = 0; page < 4; page++) await next();
  // The birth date was never asked before.
  await isOff();
  await typeBirth('26', '12', '1996');
  for (let page = 0; page < 5; page++) await next();
  await press('Looks good');
  await screen.findByRole('tab', { name: 'Today' });
  expect(await setting('profile')).toMatchObject({ sex: 'female', birthDate: '1996-12-26', weightKg: 80 });
});

test('leaving the questions halfway changes nothing', async () => {
  db = await startWith({ profile: man });
  await open('/questions');
  await press('Female', 'radio');
  await press('Back');
  await screen.findByRole('tab', { name: 'Today' });
  expect(await setting('profile')).toEqual(man);
});

test('looking at the languages and keeping the same one goes on', async () => {
  await open();
  await next();
  await press('Language');
  await shows('Choose your language');
  await next();
  await shows('Welcome to Photo Gym');
  await press('Language');
  await press('Deutsch, German', 'radio');
  await next();
  expect(await screen.findByRole('button', { name: 'Sprache' })).toBeOnTheScreen();
});

test('the plan shows the numbers the person will really get', async () => {
  const targetEdits = { calories: 3000, steps: 5000 };
  db = await startWith({ profile: { ...man, birthDate: '1996-12-26' }, targetEdits });
  await open('/questions');
  await shows('Which formula fits your body?');
  for (let page = 0; page < 9; page++) await next();
  expect(await screen.findByLabelText('Calories 3,000 kcal')).toBeOnTheScreen();
  expect(screen.getByLabelText('Steps 5,000')).toBeOnTheScreen();
});

test('questions after skipping start from the logged weight', async () => {
  db = await startWith({ setupSkipped: true });
  await saveWeight(db, '2026-12-26', 92);
  await open('/questions');
  await answerUntil('weight');
  await shows('92.0 kg');
});

test('a wheel counts while it is still turning', async () => {
  await begin();
  await answerUntil('height');
  const [wheel] = await screen.findAllByTestId('wheel', { includeHiddenElements: true });
  await fireEvent.scroll(wheel, { nativeEvent: { contentOffset: { x: 0, y: ITEM * 85 } } });
  await next();
  await waitFor(async () => expect(await setting('startAnswers')).toMatchObject({ heightCm: 185 }));
});

test('turning the month past February keeps the 31st', async () => {
  await begin();
  await answerUntil('birth');
  await turn(2, 60);
  await turn(1, 30);
  await turn(0, 1);
  await turn(0, 2);
  await next();
  await waitFor(async () =>
    expect(String(((await setting('startAnswers')) as { birthDate: string }).birthDate)).toMatch(/-03-31$/),
  );
});

test('typing milkshake does not tick milk', async () => {
  await begin();
  await answerUntil('allergies');
  for (const text of ['milk', 'milkshake', '']) await type('Other allergies', text);
  expect(screen.getByRole('checkbox', { name: 'Milk' })).not.toBeChecked();
  await isOff();
});

test('pounds become a short number of kilograms', async () => {
  await begin();
  await answerUntil('weight');
  await press('lb', 'radio');
  const ruler = await screen.findByTestId('ruler', { includeHiddenElements: true });
  await fireEvent(ruler, 'scrollBeginDrag');
  await fireEvent.scroll(ruler, { nativeEvent: { contentOffset: { x: (155 - 67) * TICK, y: 0 } } });
  await press('kg', 'radio');
  await press('Type it instead');
  expect(screen.getByLabelText('Weight (kg)')).toHaveDisplayValue('70.3');
});

test('digits of any keyboard are read', async () => {
  await begin();
  await answerUntil('weight');
  await press('Type it instead');
  await type('Weight (kg)', '٧٢٫٥');
  expect(screen.getByLabelText('Weight (kg)')).toHaveDisplayValue('72.5');
  await next();
  await waitFor(async () => expect(await setting('startAnswers')).toMatchObject({ weightKg: 72.5 }));
});

describe('goal weight', () => {
  const finish = async () => {
    await press('No specific diet', 'radio');
    await next();
    await press('None', 'radio');
    await next();
    await shows('Your plan');
  };

  test('is asked after wanting to lose weight, and decides calories and steps', async () => {
    await begin();
    await answerUntil('goal');
    await press('Lose weight', 'radio');
    await next();
    await shows('What is your goal weight?');
    await shows('72.0 kg');
    await press('Type it instead');
    await type('Weight (kg)', '65');
    await next();
    await finish();
    expect(screen.getByLabelText('Calories 2,210 kcal')).toBeOnTheScreen();
    expect(screen.getByLabelText('Goal weight 65 kg')).toBeOnTheScreen();
    expect(screen.getByLabelText('Steps 10,000')).toBeOnTheScreen();
    await press('Looks good');
    await screen.findByRole('tab', { name: 'Today' });
    expect(await setting('goalWeight')).toEqual({ kg: 65, startKg: 80 });
  });

  test.each(['59.9', '80', '90'])('to lose from 80 kg at 180 cm, %s kg is refused', async (kg) => {
    await begin();
    await answerUntil('goal');
    await press('Lose weight', 'radio');
    await next();
    await press('Type it instead');
    await type('Weight (kg)', kg);
    await shows('Enter a number from 60.0 kg to 79.5 kg.');
    await isOff();
  });

  test('is not asked to stay the same, and an old one is forgotten', async () => {
    db = await startWith({ profile: { ...man, goal: 'lose', birthDate: '1996-12-26' }, goalWeight: { kg: 70, startKg: 82 } });
    await open('/questions');
    await shows('Which formula fits your body?');
    for (let page = 0; page < 6; page++) await next();
    await shows('What is your goal?');
    await press('Stay the same', 'radio');
    await next();
    await shows('Do you follow a diet?');
    await next();
    await next();
    await press('Looks good');
    await screen.findByRole('tab', { name: 'Today' });
    expect(await setting('goalWeight')).toBeNull();
  });

  test('is never asked after a yes to the health question', async () => {
    await begin();
    await answerUntil('advice');
    await press('Yes', 'radio');
    await next();
    await press('Lose weight', 'radio');
    await next();
    await shows('Do you follow a diet?');
    await finish();
    expect(screen.queryByText('Calories')).toBeNull();
    expect(screen.queryByText('Goal weight')).toBeNull();
  });
});
