import { act, fireEvent, userEvent } from '@testing-library/react-native';
import { renderRouter, screen } from 'expo-router/testing-library';

import { toDateString } from '@/nutrition/profile';
import { getSetting } from '@/storage/settings';
import { testStorage } from '@/test-support/expoSqliteMock';
import { openNodeDb, type NodeDb } from '@/test-support/nodeDb';
import { man } from '@/test-support/profiles';
import { startWith } from '@/test-support/startedDb';

jest.mock('expo-sqlite', () => jest.requireActual('@/test-support/expoSqliteMock'));

afterEach(() => {
  testStorage.open = openNodeDb;
});

const today = toDateString(new Date());
const press = async (name: string, role: 'button' | 'radio' | 'checkbox' = 'button') =>
  userEvent.press(await screen.findByRole(role, { name }));
const type = async (label: string, text: string) =>
  fireEvent.changeText(await screen.findByLabelText(label), text);
const anything = (value: unknown): value is unknown => value !== undefined;
const savedProfile = (db: NodeDb) => getSetting(db, 'profile', anything, null);

const open = () => renderRouter('src/app', { initialUrl: '/profile' });

async function fillIn({ weight = '80', height = '180' } = {}) {
  await type('Age', '30');
  await type('Height (cm)', height);
  await type('Weight (kg)', weight);
  await press('Male', 'radio');
  await press('Active most days', 'radio');
  await press('Stay the same', 'radio');
  await press('No', 'radio');
}

test('the form saves everything at once', async () => {
  const db = await startWith({ setupSkipped: true });
  await open();
  expect(await screen.findByText('Your details stay on this phone.')).toBeOnTheScreen();
  await fillIn();
  await press('Milk', 'checkbox');
  await type('Other allergies', ' Kiwi، kiwi,, mustard ');
  await press('Save');
  expect(await screen.findByRole('tab', { name: 'Today' })).toBeOnTheScreen();
  expect(await savedProfile(db)).toEqual({
    ...man,
    ageRecordedOn: today,
    allergies: ['milk', 'kiwi', 'mustard'],
  });
});

test('a birth date is shown instead of the age, and kept', async () => {
  const profile = { ...man, birthDate: '1996-04-17' };
  const db = await startWith({ profile });
  await open();
  expect(await screen.findByLabelText(/^Date of birth .*1996/)).toBeOnTheScreen();
  expect(screen.queryByLabelText('Age')).toBeNull();
  await type('Weight (kg)', '82');
  await press('Save');
  await screen.findByRole('tab', { name: 'Today' });
  expect(await savedProfile(db)).toEqual({ ...profile, weightKg: 82 });
});

test('an empty form shows what is missing and saves nothing', async () => {
  const db = await startWith({ setupSkipped: true });
  await open();
  await press('Save');
  expect(await screen.findByText('Enter an age from 13 to 100.')).toBeOnTheScreen();
  expect(screen.getByText('Enter a height from 100 to 250 cm.')).toBeOnTheScreen();
  expect(screen.getByText('Enter a weight from 30 to 300 kg.')).toBeOnTheScreen();
  expect(screen.getAllByText('Please choose one.')).toHaveLength(4);
  expect(await savedProfile(db)).toBeNull();
});

test('accepts 72,5 as 72.5 kg', async () => {
  const db = await startWith({ setupSkipped: true });
  await open();
  await fillIn({ weight: '72,5' });
  await press('Save');
  await screen.findByRole('tab', { name: 'Today' });
  expect(await savedProfile(db)).toMatchObject({ weightKg: 72.5 });
});

test('switching units converts typed values', async () => {
  const db = await startWith({ setupSkipped: true });
  await open();
  await fillIn();
  await press('Pounds and feet', 'radio');
  expect(screen.getByLabelText('Weight (lb)')).toHaveDisplayValue('176');
  expect(screen.getByLabelText('Height (feet)')).toHaveDisplayValue('5');
  expect(screen.getByLabelText('Height (inches)')).toHaveDisplayValue('11');

  await type('Weight (lb)', '176');
  await type('Height (inches)', '11');
  await press('Save');
  await screen.findByRole('tab', { name: 'Today' });
  expect(await savedProfile(db)).toMatchObject({ weightKg: 79.8, heightCm: 180.3 });
  expect(await getSetting(db, 'units', anything, null)).toBe('imperial');
});

test('switching units there and back without typing keeps the exact originals', async () => {
  const db = await startWith({ setupSkipped: true });
  await open();
  await fillIn();
  await press('Pounds and feet', 'radio');
  await press('Kilograms and centimetres', 'radio');
  expect(screen.getByLabelText('Weight (kg)')).toHaveDisplayValue('80');
  await press('Save');
  await screen.findByRole('tab', { name: 'Today' });
  expect(await savedProfile(db)).toMatchObject({ weightKg: 80, heightCm: 180 });
});

test('imperial limits are explained in imperial units', async () => {
  await startWith({ units: 'imperial', setupSkipped: true });
  await open();
  await type('Height (feet)', '5');
  await type('Height (inches)', '14');
  await type('Weight (lb)', '20');
  await press('Save');
  expect(await screen.findByText('Enter a height from 3 ft 4 in to 8 ft 2 in.')).toBeOnTheScreen();
  expect(screen.getByText('Enter a weight from 67 to 661 lb.')).toBeOnTheScreen();
});

test('a failed save keeps the typed values and shows the message', async () => {
  const db = await startWith({ setupSkipped: true });
  await open();
  await fillIn();
  db.runAsync = async () => {
    throw new Error('disk full');
  };
  await press('Save');
  expect(
    await screen.findByText(
      'Your details could not be saved. Check that your phone has free space, then try again.',
    ),
  ).toBeOnTheScreen();
  expect(screen.getByLabelText('Weight (kg)')).toHaveDisplayValue('80');
});

test('editing starts with saved values and keeps the age date', async () => {
  const profile = { ...man, ageRecordedOn: '2020-06-01', allergies: ['milk', 'kiwi'] };
  const db = await startWith({ profile });
  await renderRouter('src/app', { initialUrl: '/more' });
  await press('Your profile');

  expect(await screen.findByLabelText('Weight (kg)')).toHaveDisplayValue('80');
  expect(screen.getByLabelText('Other allergies')).toHaveDisplayValue('kiwi');
  expect(screen.getByRole('radio', { name: 'Male' })).toBeChecked();
  expect(screen.queryByRole('button', { name: 'Skip for now' })).toBeNull();

  await type('Weight (kg)', '82');
  await press('Save');
  expect(await screen.findByText('Storage: ready')).toBeOnTheScreen();
  // Saving another change must not push the next birthday back.
  expect(await savedProfile(db)).toEqual({ ...profile, weightKg: 82 });
});

test('too much allergy text is explained, never cut off', async () => {
  const db = await startWith({ setupSkipped: true });
  await open();
  await fillIn();
  const long = Array.from({ length: 80 }, (_, i) => `a${i}`).join(',');
  await type('Other allergies', long);
  await press('Save');
  expect(await screen.findByText('Use 200 characters or fewer.')).toBeOnTheScreen();
  expect(screen.getByLabelText('Other allergies')).toHaveDisplayValue(long);
  expect(screen.getByLabelText('Other allergies').props.maxLength).toBeUndefined();
  expect(await savedProfile(db)).toBeNull();
});

test('each answer is read out with its question', async () => {
  await startWith({ setupSkipped: true });
  await open();
  expect(await screen.findByRole('radio', { name: 'Yes' })).toHaveProp(
    'accessibilityHint',
    'Are you pregnant or breastfeeding, or have you ever had an eating disorder?',
  );
});

test('switching units keeps a number it cannot read', async () => {
  await startWith({ setupSkipped: true });
  await open();
  await type('Height (cm)', 'abc');
  await type('Weight (kg)', '8o');
  await press('Pounds and feet', 'radio');
  expect(screen.getByLabelText('Height (feet)')).toHaveDisplayValue('abc');
  expect(screen.getByLabelText('Weight (lb)')).toHaveDisplayValue('8o');
  await press('Save');
  expect(await screen.findByText('Enter a height from 3 ft 4 in to 8 ft 2 in.')).toBeOnTheScreen();
  await press('Kilograms and centimetres', 'radio');
  expect(screen.getByLabelText('Height (cm)')).toHaveDisplayValue('abc');
});

test('leaving during a save does not go back twice', async () => {
  const db = await startWith({ profile: man });
  await renderRouter('src/app');
  await press('More');
  await press('Your profile');
  await type('Weight (kg)', '82');

  const run = db.runAsync;
  let finish = () => {};
  const waiting = new Promise<void>((resolve) => (finish = resolve));
  db.runAsync = async (...args) => {
    await waiting;
    return run(...args);
  };
  await press('Save');
  await press('Back');
  await press('Daily targets');
  await screen.findByLabelText('Steps');
  await act(async () => finish());
  await act(async () => {});
  expect(screen.getByLabelText('Steps')).toBeOnTheScreen();
});

test('an unchanged age over 100 can be saved', async () => {
  const db = await startWith({ profile: { ...man, age: 100, ageRecordedOn: '2020-01-01' } });
  await renderRouter('src/app', { initialUrl: '/more' });
  await press('Your profile');
  await type('Weight (kg)', '82');
  await press('Save');
  expect(await screen.findByText('Storage: ready')).toBeOnTheScreen();
  expect(await savedProfile(db)).toMatchObject({ age: 100, weightKg: 82 });
});
