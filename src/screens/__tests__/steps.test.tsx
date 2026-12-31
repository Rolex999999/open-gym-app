import { act } from '@testing-library/react-native';
import { renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { Dimensions, Linking, Platform, StyleSheet } from 'react-native';

import { formatDate } from '@/diary/dates';
import { saveSteps } from '@/steps/stepStore';
import { comeBack, followAppState } from '@/test-support/appState';
import { testStorage } from '@/test-support/expoSqliteMock';
import { testHealth } from '@/test-support/healthConnectMock';
import { openNodeDb, type NodeDb } from '@/test-support/nodeDb';
import { man } from '@/test-support/profiles';
import { startWith } from '@/test-support/startedDb';
import { press } from '@/test-support/ui';

jest.mock('expo-sqlite', () => jest.requireActual('@/test-support/expoSqliteMock'));

const TODAY = '2026-12-26';
let db: NodeDb;
const android = (version: number) =>
  Object.defineProperty(Platform, 'Version', { value: version, configurable: true });
const usual = Dimensions.get('window');
const textSize = (fontScale: number) =>
  Dimensions.set({ window: { ...usual, fontScale }, screen: usual });
const open = (initialUrl: string) => renderRouter('src/app', { initialUrl });
const shows = async (text: string) => expect(await screen.findByText(text)).toBeOnTheScreen();
/** The day as this computer's language writes it. */
const day = (date: string) => formatDate(date, TODAY);
const bars = () => screen.queryAllByTestId('week-bar', { includeHiddenElements: true });
const share = (i: number) => Number.parseFloat(String(StyleSheet.flatten(bars()[i].props.style).height));

beforeEach(async () => {
  jest.useFakeTimers({
    now: new Date(2026, 11, 26, 12),
    doNotFake: ['queueMicrotask', 'nextTick', 'setImmediate', 'setTimeout', 'setInterval'],
  });
  followAppState();
  textSize(1);
  android(37);
  testHealth.granted = true;
  db = await startWith({ profile: { ...man, ageRecordedOn: TODAY } });
});
afterEach(() => {
  testStorage.open = openNodeDb;
  jest.useRealTimers();
});

/** The big counter, as a screen reader says it. */
const counts = async (words: string) =>
  expect(await screen.findByLabelText(words)).toBeOnTheScreen();

describe('Today', () => {
  test('asks only after the button, then shows steps and what is left', async () => {
    testHealth.granted = false;
    testHealth.steps = { [TODAY]: 5200 };
    await open('/');
    await shows(
      'Photo Gym can show your steps from Health Connect, Android’s health store. They stay on this phone.',
    );
    await shows('Your target: 8,000 steps');
    expect(testHealth.asked).toEqual([]);
    await press('Count my steps');
    await counts('5,200 of 8,000 steps, 2,800 left');
    // Inside the ring, which the words above replace for screen readers.
    expect(screen.getByText('Target 8,000', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.queryByText(/comes in the next version/)).toBeNull();
  });

  test('new steps are looked for while the page is open', async () => {
    testHealth.steps = { [TODAY]: 100 };
    await open('/');
    await counts('100 of 8,000 steps, 7,900 left');
    testHealth.steps = { [TODAY]: 140 };
    await act(async () => void (await jest.advanceTimersByTimeAsync(31_000)));
    await counts('140 of 8,000 steps, 7,860 left');
  });

  test('a reached target is said in words', async () => {
    testHealth.steps = { [TODAY]: 9000 };
    await open('/');
    await counts('9,000 of 8,000 steps, Target reached');
    await shows('Target reached');
  });

  test('steps never change the calories left', async () => {
    testHealth.steps = { [TODAY]: 20000 };
    await open('/');
    await counts('20,000 of 8,000 steps, Target reached');
    await shows('2,760 kcal left');
  });

  test('without a profile there are steps but no target', async () => {
    await startWith({ setupSkipped: true });
    testHealth.steps = { [TODAY]: 1 };
    await open('/');
    await counts('1 step');
    expect(screen.queryByText(/of 8,000/)).toBeNull();
  });

  test.each([
    [37, 'No steps yet today. New steps can take a while to show. If none appear after a walk, update Android or use an app that saves steps to Health Connect.'],
    [33, 'No steps found. This phone needs another app that saves steps to Health Connect.'],
  ])('no data on Android level %s', async (version, text) => {
    android(version);
    await open('/');
    await shows(text);
  });

  test('blocked access opens the settings', async () => {
    testHealth.granted = false;
    await startWith({ setupSkipped: true, stepsBlocked: true });
    await open('/');
    await shows('Step access is off. You can allow it in Health Connect.');
    await shows('If it does not open, look for Health Connect in your phone’s settings.');
    await press('Open Health Connect');
    expect(testHealth.settingsOpened).toBe(1);
    testHealth.granted = true;
    testHealth.steps = { [TODAY]: 70 };
    await comeBack();
    await counts('70 steps');
  });

  test('says when the Play Store cannot be opened', async () => {
    testHealth.status = 2;
    jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error('no app'));
    await open('/');
    await press('Open Play Store');
    await shows('The Play Store could not be opened. Look for Health Connect there yourself.');
  });

  test('an old Health Connect opens the Play Store', async () => {
    testHealth.status = 2;
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue();
    await open('/');
    await shows('Steps need Health Connect. Install or update it first.');
    await press('Open Play Store');
    expect(openURL).toHaveBeenCalledWith('market://details?id=com.google.android.apps.healthdata');
    openURL.mockRestore();
  });

  test('a phone without Health Connect gets no button', async () => {
    testHealth.status = 1;
    await open('/');
    await shows('This phone does not support Health Connect, so steps cannot be shown.');
    expect(screen.queryByRole('button', { name: 'See your week' })).toBeNull();
  });

  test('a failed read can be tried again', async () => {
    testHealth.broken = true;
    await open('/');
    await shows('Your steps could not be read.');
    testHealth.broken = false;
    testHealth.steps = { [TODAY]: 5200 };
    await press('Try again');
    await counts('5,200 of 8,000 steps, 2,800 left');
  });
});

describe('Your steps', () => {
  const week = {
    '2026-12-20': 0,
    '2026-12-21': 4000,
    '2026-12-23': 16000,
    '2026-12-25': 8000,
    [TODAY]: 100,
  };

  test('lists seven days, oldest first, with bars to the same scale', async () => {
    testHealth.steps = week;
    await open('/');
    await press('See your week');
    await waitFor(() => expect(screen).toHavePathname('/steps'));
    await screen.findByLabelText(`${day('2026-12-25')}: 8,000 steps, target reached`);
    const rows = screen.getAllByLabelText(/: (No data|[\d,]+ steps)/);
    expect(rows.map((row) => row.props.accessibilityLabel)).toEqual([
      `${day('2026-12-20')}: 0 steps`,
      `${day('2026-12-21')}: 4,000 steps`,
      `${day('2026-12-22')}: No data`,
      `${day('2026-12-23')}: 16,000 steps, target reached`,
      `${day('2026-12-24')}: No data`,
      `${day('2026-12-25')}: 8,000 steps, target reached`,
      'Today: 100 steps',
    ]);
    expect(bars()).toHaveLength(7);
    expect([0, 1, 2, 3, 5].map(share)).toEqual([0, 25, 0, 100, 50]);
    await shows('Target 8,000');
    await shows('Average 7,000 a day');
  });

  test('a low week is measured against the target', async () => {
    testHealth.steps = { '2026-12-25': 2000 };
    await open('/steps');
    await screen.findByLabelText(`${day('2026-12-25')}: 2,000 steps`);
    expect(share(5)).toBe(25);
  });

  test('without a target there is no line, and without full days no average', async () => {
    await startWith({ setupSkipped: true });
    testHealth.steps = { [TODAY]: 100 };
    await open('/steps');
    await screen.findByLabelText('Today: 100 steps');
    expect(screen.queryByText(/^Target/)).toBeNull();
    expect(screen.queryByText(/^Average/)).toBeNull();
  });

  test('goes back twelve weeks and no further', async () => {
    testHealth.steps = { '2026-12-19': 321 };
    await open('/steps');
    await screen.findByLabelText('Today: No data');
    expect(screen.getByRole('button', { name: 'Next week' })).toBeDisabled();
    await press('Previous week');
    await screen.findByLabelText(`${day('2026-12-19')}: 321 steps`);
    for (let i = 0; i < 11; i++) await press('Previous week');
    await screen.findByLabelText(`${day('2026-10-03')}: No data`);
    expect(screen.getByRole('button', { name: 'Previous week' })).toBeDisabled();
    await press('Next week');
    await screen.findByLabelText(`${day('2026-10-10')}: No data`);
  });

  test('very large text shows only the list', async () => {
    textSize(2);
    testHealth.steps = week;
    await open('/steps');
    await screen.findByLabelText('Today: 100 steps');
    expect(bars()).toEqual([]);
  });

  test('without access it helps, and still shows saved days', async () => {
    testHealth.granted = false;
    await saveSteps(db, [{ date: '2026-12-25', steps: 6000 }]);
    await open('/more');
    await press('Your steps');
    await screen.findByLabelText(`${day('2026-12-25')}: 6,000 steps`);
    expect(screen.getByRole('button', { name: 'Count my steps' })).toBeOnTheScreen();
  });

  test('without access and saved days there is only help', async () => {
    testHealth.granted = false;
    await open('/steps');
    await screen.findByRole('button', { name: 'Count my steps' });
    expect(screen.queryByLabelText(/No data/)).toBeNull();
  });

  test('one unreadable day keeps the others', async () => {
    testHealth.steps = week;
    testHealth.hold = (date) => {
      if (date === '2026-12-23') throw new Error('busy');
    };
    await open('/steps');
    await screen.findByLabelText('Today: 100 steps');
    await shows('Some days could not be read.');
    expect(screen.getByLabelText(`${day('2026-12-21')}: 4,000 steps`)).toBeOnTheScreen();
  });

  test('a week that cannot be read says so', async () => {
    testHealth.steps = week;
    await open('/steps');
    await screen.findByLabelText('Today: 100 steps');
    testHealth.hold = (date) => {
      if (date < '2026-12-20') throw new Error('busy');
    };
    await press('Previous week');
    await shows('Some days could not be read.');
  });
});
