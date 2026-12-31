import { fireEvent, userEvent } from '@testing-library/react-native';
import { renderRouter, screen } from 'expo-router/testing-library';

import { toDateString, type Profile } from '@/nutrition/profile';
import { getSetting } from '@/storage/settings';
import { testStorage } from '@/test-support/expoSqliteMock';
import { openNodeDb, type NodeDb } from '@/test-support/nodeDb';
import { man as sample } from '@/test-support/profiles';
import { startWith } from '@/test-support/startedDb';

jest.mock('expo-sqlite', () => jest.requireActual('@/test-support/expoSqliteMock'));

afterEach(() => {
  testStorage.open = openNodeDb;
});

// Recorded today, so these tests do not change when his next birthday passes.
const man: Profile = { ...sample, ageRecordedOn: toDateString(new Date()) };

const press = async (name: string) =>
  userEvent.press(await screen.findByRole('button', { name }));
const type = async (label: string, text: string) =>
  fireEvent.changeText(await screen.findByLabelText(label), text);
const anything = (value: unknown): value is unknown => value !== undefined;
const savedEdits = (db: NodeDb) => getSetting(db, 'targetEdits', anything, null);
const see = async (...texts: string[]) => {
  for (const text of texts) expect(await screen.findByText(text)).toBeOnTheScreen();
};

const small: Profile = {
  ...man,
  sex: 'female',
  age: 60,
  weightKg: 50,
  heightCm: 150,
  activity: 'low',
  goal: 'lose',
};

test('Today shows the suggested targets', async () => {
  await startWith({ profile: man });
  await renderRouter('src/app');
  await see('0 of 2,760 kcal', 'of 128 g', 'of 355 g', 'of 92 g', 'Your target: 8,000 steps');
  await see('These are estimates, not medical advice.');
});

test('tracking only shows steps and advice, but no calorie number or field', async () => {
  await startWith({
    profile: { ...man, needsProfessionalAdvice: true },
    targetEdits: { calories: 1600 },
  });
  await renderRouter('src/app');
  await see(
    'Your target: 8,000 steps',
    'Photo Gym does not set calorie targets for you. Your doctor, midwife or dietitian can help with food goals.',
  );
  // Only what was eaten, with no target to compare it to.
  await see('0 kcal');
  expect(screen.queryByText(/ of | left$/)).toBeNull();

  await press('Edit targets');
  expect(await screen.findByLabelText('Steps')).toBeOnTheScreen();
  expect(screen.queryByLabelText('Calories (kcal)')).toBeNull();
  expect(screen.queryByLabelText('Protein (g)')).toBeNull();
});

test.each([
  [
    { ...man, age: 17, ageRecordedOn: '2999-01-01' },
    'Photo Gym does not set calorie targets for under-18s. A doctor or dietitian can help with food goals.',
  ],
  [
    small,
    'This is the lowest calorie target Photo Gym suggests. For less, talk to a doctor or dietitian.',
  ],
  [
    { ...man, weightKg: 55, goal: 'lose' },
    'Your weight is low for your height, so this target keeps your weight steady. A doctor or dietitian can help you choose a goal.',
  ],
])('explains a safety rule', async (profile, text) => {
  await startWith({ profile });
  await renderRouter('src/app');
  await see(text);
});

test('skipped setup offers setup', async () => {
  await startWith({ setupSkipped: true });
  await renderRouter('src/app');
  await see('Set up your profile to get daily targets.');
  await press('Set up');
  await see('Which formula fits your body?');
});

test('an edited target is shown and survives a restart', async () => {
  const db = await startWith({ profile: man });
  const view = await renderRouter('src/app');
  await press('Edit targets');
  await type('Calories (kcal)', '2000');
  await press('Save');
  await see('0 of 2,000 kcal', 'of 221 g');
  expect(await savedEdits(db)).toEqual({ calories: 2000 });
  await view.unmount();

  await renderRouter('src/app');
  await see('0 of 2,000 kcal');
});

test('calories under the minimum are refused with the message', async () => {
  const db = await startWith({ profile: man });
  await renderRouter('src/app');
  await press('Edit targets');
  await type('Calories (kcal)', '1499');
  await press('Save');
  await see('Enter at least 1,500 kcal.');
  expect(await savedEdits(db)).toBeNull();
});

test('other numbers outside their range are refused', async () => {
  const db = await startWith({ profile: small });
  await renderRouter('src/app');
  await press('Edit targets');
  await type('Calories (kcal)', '9000');
  await type('Protein (g)', 'abc');
  await type('Steps', '10');
  await press('Save');
  await see(
    'Enter a number from 1,200 to 6,000.',
    'Enter a number from 0 to 1,000.',
    'Enter a number from 1,000 to 50,000.',
    'Some numbers need attention. Check the messages above.',
  );
  expect(await savedEdits(db)).toBeNull();
});

test('editing only steps still lets calories follow a new weight', async () => {
  const db = await startWith({ profile: man });
  await renderRouter('src/app');
  await press('Edit targets');
  await type('Steps', '10000');
  await press('Save');
  await see('Your target: 10,000 steps');
  expect(await savedEdits(db)).toEqual({ steps: 10000 });

  await press('More');
  await press('Your profile');
  await type('Weight (kg)', '90');
  await press('Save');
  await press('Back');
  await see('0 of 2,910 kcal', 'Your target: 10,000 steps');
});

test('a number typed back to its old value is not an edit', async () => {
  const db = await startWith({ profile: man });
  await renderRouter('src/app');
  await press('Edit targets');
  await type('Calories (kcal)', '2000');
  await type('Calories (kcal)', '2760');
  await press('Save');
  await see('0 of 2,760 kcal');
  expect(await savedEdits(db)).toEqual({});
});

test('Use suggested targets removes edits', async () => {
  const db = await startWith({ profile: man, targetEdits: { calories: 2000, steps: 5000 } });
  await renderRouter('src/app');
  await see('0 of 2,000 kcal');
  await press('Edit targets');
  await press('Use suggested targets');
  await see('0 of 2,760 kcal', 'Your target: 8,000 steps');
  expect(await savedEdits(db)).toEqual({});
});

test('a failed save keeps the typed value and shows the message', async () => {
  const db = await startWith({ profile: man });
  await renderRouter('src/app');
  await press('Edit targets');
  await type('Steps', '9000');
  db.runAsync = async () => {
    throw new Error('disk full');
  };
  await press('Save');
  await see(
    'Your targets could not be saved. Check that your phone has free space, then try again.',
  );
  expect(screen.getByLabelText('Steps')).toHaveDisplayValue('9000');
});

test('accepts a number typed the way the app shows it', async () => {
  const db = await startWith({ profile: man });
  await renderRouter('src/app');
  await press('Edit targets');
  await type('Calories (kcal)', '2,000');
  await type('Steps', '10,000');
  await press('Save');
  await see('0 of 2,000 kcal', 'Your target: 10,000 steps');
  expect(await savedEdits(db)).toEqual({ calories: 2000, steps: 10000 });
});

test('an underweight person who edits calories still sees the advice', async () => {
  await startWith({
    profile: { ...man, weightKg: 55, goal: 'lose' },
    targetEdits: { calories: 1500 },
  });
  await renderRouter('src/app');
  await see(
    'Your weight is low for your height. A doctor or dietitian can help you choose a goal.',
  );
});
