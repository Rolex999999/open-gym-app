import { act, render, screen, userEvent, waitFor } from '@testing-library/react-native';
import { Pressable, Text } from 'react-native';

import { comeBack, followAppState } from '@/test-support/appState';
import { SQLiteProvider, testStorage } from '@/test-support/expoSqliteMock';
import { testHealth } from '@/test-support/healthConnectMock';
import { openNodeDb, type NodeDb } from '@/test-support/nodeDb';
import { startWith } from '@/test-support/startedDb';

import { StepsProvider, useSteps } from '../StepsProvider';
import { loadSteps, saveSteps } from '../stepStore';
import { useWeek } from '../useWeek';

jest.mock('expo-sqlite', () => jest.requireActual('@/test-support/expoSqliteMock'));

let db: NodeDb;

function Today() {
  const { status, today, allow, refresh } = useSteps();
  return (
    <>
      <Text testID="state">{`${status} ${today}`}</Text>
      <Pressable testID="allow" onPress={allow} />
      <Pressable testID="refresh" onPress={refresh} />
    </>
  );
}

function Week({ end }: { end: string }) {
  const { days, failed } = useWeek(end);
  return (
    <Text testID="week">{`${days?.map((day) => day.steps).join() ?? 'loading'} ${failed}`}</Text>
  );
}

const app = (page: React.ReactNode) => (
  <SQLiteProvider>
    <StepsProvider>{page}</StepsProvider>
  </SQLiteProvider>
);
const state = (text: string) =>
  waitFor(() => expect(screen.getByTestId('state')).toHaveTextContent(new RegExp(`^${text}`)));
const week = (text: string) =>
  waitFor(() => expect(screen.getByTestId('week')).toHaveTextContent(text));
const tap = (id: string) => userEvent.press(screen.getByTestId(id));
/** Lets work in the background finish. */
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 100)));

beforeEach(async () => {
  jest.useFakeTimers({
    now: new Date(2026, 11, 26, 12),
    doNotFake: ['queueMicrotask', 'nextTick', 'setImmediate', 'setTimeout', 'setInterval'],
  });
  followAppState();
  db = await startWith({});
  testHealth.steps = { '2026-12-26': 5200, '2026-12-25': 9000, '2026-12-01': 700 };
});
afterEach(() => {
  testStorage.open = openNodeDb;
  jest.useRealTimers();
});

test('opening never asks, and allowing shows the steps', async () => {
  await render(app(<Today />));
  await state('notAllowed null');
  expect(testHealth.asked).toEqual([]);
  await tap('allow');
  await state('ready 5200');
});

test.each([
  [1, 'unsupported null'],
  [2, 'needsUpdate null'],
])('library status %s is shown as %s', async (status, text) => {
  testHealth.status = status;
  await render(app(<Today />));
  await state(text);
});

test('saying no, going back or reading the privacy page never blocks the question', async () => {
  testHealth.allows = false;
  testHealth.whileAsking = () => jest.setSystemTime(Date.now() + 3000);
  await render(app(<Today />));
  await state('notAllowed');
  for (let times = 1; times <= 3; times++) {
    await tap('allow');
    await waitFor(() => expect(testHealth.asked).toHaveLength(times));
    await settle();
    await state('notAllowed');
  }
});

test('when Android answers no by itself, the settings help, also after a restart', async () => {
  testHealth.allows = false;
  const first = await render(app(<Today />));
  await state('notAllowed');
  await tap('allow');
  await state('blocked');
  await first.unmount();
  await render(app(<Today />));
  await state('blocked');

  // Allowed in the settings, and later removed again.
  testHealth.granted = true;
  await comeBack();
  await state('ready 5200');
  testHealth.granted = false;
  await comeBack();
  await state('notAllowed null');
});

test('two taps ask once', async () => {
  await render(app(<Today />));
  await state('notAllowed');
  const button = screen.getByTestId('allow');
  await act(async () => {
    button.props.onClick({});
    button.props.onClick({});
  });
  await state('ready');
  expect(testHealth.asked).toHaveLength(1);
});

test('a failed read says so without logging, and can be tried again', async () => {
  const logs = (['log', 'warn', 'error'] as const).map((name) => jest.spyOn(console, name));
  testHealth.granted = true;
  testHealth.broken = true;
  await render(app(<Today />));
  await state('failed null');
  testHealth.broken = false;
  await tap('refresh');
  await state('ready 5200');
  logs.forEach((log) => {
    expect(log).not.toHaveBeenCalled();
    log.mockRestore();
  });
});

test('the new day starts with its own steps', async () => {
  testHealth.granted = true;
  await render(app(<Today />));
  await state('ready 5200');
  testHealth.steps['2026-12-27'] = 12;
  jest.setSystemTime(new Date(2026, 11, 27, 0, 5));
  await comeBack();
  await state('ready 12');
});

test('answering after midnight loads the new day', async () => {
  testHealth.steps['2026-12-27'] = 12;
  let answer = () => {};
  testHealth.holdQuestion = new Promise<void>((resolve) => (answer = resolve));
  await render(app(<Today />));
  await state('notAllowed');
  const button = screen.getByTestId('allow');
  await act(async () => button.props.onClick({}));
  jest.setSystemTime(new Date(2026, 11, 27, 0, 5));
  await comeBack();
  await state('notAllowed');
  await act(async () => answer());
  await state('ready 12');
});

test('the last 30 days are saved once a day', async () => {
  testHealth.granted = true;
  await render(app(<Today />));
  await state('ready 5200');
  await settle();
  expect(await loadSteps(db, '2026-01-01', '2026-12-31')).toEqual(
    new Map([
      ['2026-12-01', 700],
      ['2026-12-25', 9000],
      ['2026-12-26', 5200],
    ]),
  );
  const reads = testHealth.reads.length;
  await comeBack();
  await settle();
  expect(testHealth.reads.length - reads).toBe(1);
});

test('steps show even when they cannot be saved', async () => {
  testHealth.granted = true;
  db.runAsync = async () => {
    throw new Error('disk full');
  };
  await render(app(<Today />));
  await state('ready 5200');
});

test('a week falls back to saved totals', async () => {
  await saveSteps(db, [
    { date: '2026-12-22', steps: 3000 },
    { date: '2026-12-25', steps: 1 },
  ]);
  testHealth.granted = true;
  await render(app(<Week end="2026-12-26" />));
  await week(',,3000,,,9000,5200 false');
});

test('without access a week shows saved totals and does not ask Health Connect', async () => {
  await saveSteps(db, [{ date: '2026-12-22', steps: 3000 }]);
  await render(app(<Week end="2026-12-26" />));
  await week(',,3000,,,, false');
  expect(testHealth.reads).toEqual([]);
});

test('a late answer never appears under another week', async () => {
  testHealth.granted = true;
  testHealth.steps['2026-12-19'] = 111;
  let finish = () => {};
  const held = new Promise<void>((resolve) => (finish = resolve));
  testHealth.hold = (date) => (date === '2026-12-23' ? held : undefined);
  const view = await render(app(<Week end="2026-12-26" />));
  await week('loading false');
  await view.rerender(app(<Week end="2026-12-19" />));
  await week(',,,,,,111 false');
  await act(async () => finish());
  await week(',,,,,,111 false');
});

test('a week that cannot be read says so and keeps saved totals', async () => {
  await saveSteps(db, [{ date: '2026-12-22', steps: 3000 }]);
  testHealth.granted = true;
  let broken = false;
  testHealth.hold = () => {
    if (broken) throw new Error('busy');
  };
  await render(app(<><Today /><Week end="2026-12-19" /></>));
  await state('ready');
  await settle();
  broken = true;
  await screen.rerender(app(<><Today /><Week end="2026-12-26" /></>));
  await week(',,3000,,,9000,5200 true');
});

test('days before Android’s limit are never read, so a cut-off day cannot look complete', async () => {
  await saveSteps(db, [{ date: '2026-11-25', steps: 8000 }]);
  testHealth.granted = true;
  testHealth.steps = { '2026-11-26': 40, '2026-11-27': 6000 };
  // Access was first seen on December 26, so November 27 is the first full day.
  await render(app(<><Today /><Week end="2026-11-28" /></>));
  await week(',,,8000,,6000, false');
  await settle();
  const first = testHealth.reads.map((read) => read.startTime).sort()[0];
  expect(first).toBe(new Date(2026, 10, 27).toISOString());
});

test('the limit stays where it was, and moves after access was removed', async () => {
  testHealth.granted = true;
  testHealth.steps = { '2026-11-27': 6000 };
  jest.setSystemTime(new Date(2026, 11, 26, 12));
  await render(app(<><Today /><Week end="2026-11-28" /></>));
  await week(',,,,,6000, false');
  jest.setSystemTime(new Date(2026, 11, 28, 12));
  testHealth.steps = { '2026-11-27': 7000 };
  await comeBack();
  await week(',,,,,7000, false');

  testHealth.granted = false;
  await comeBack();
  await state('notAllowed');
  testHealth.granted = true;
  testHealth.steps = { '2026-11-27': 5 };
  await comeBack();
  await state('ready');
  await settle();
  await week(',,,,,7000, false');
});

test('after deleting everything, steps are not even read until the person asks', async () => {
  db = await startWith({ stepsOff: true });
  testHealth.granted = true;
  await render(app(<Today />));
  await state('notAllowed null');
  await settle();
  expect(testHealth.reads).toEqual([]);
  await tap('allow');
  await state('ready 5200');
});

test('steps that were still being read during a deletion are not saved', async () => {
  testHealth.granted = true;
  let finish = () => {};
  const waiting = new Promise<void>((resolve) => (finish = resolve));
  testHealth.hold = () => waiting;
  await render(app(<Today />));
  await waitFor(() => expect(testHealth.reads.length).toBeGreaterThan(0));
  await db.runAsync("INSERT INTO settings (key, value) VALUES ('stepsOff', 'true')");
  await act(async () => finish());
  await settle();
  expect((await loadSteps(db, '2026-12-01', '2026-12-26')).size).toBe(0);
});

test('a question that Android lost can be asked again', async () => {
  testHealth.holdQuestion = new Promise(() => {});
  await render(app(<Today />));
  await state('notAllowed');
  const button = screen.getByTestId('allow');
  await act(async () => button.props.onClick({}));
  await waitFor(() => expect(testHealth.asked).toHaveLength(1));
  testHealth.holdQuestion = null;
  await comeBack();
  await state('notAllowed');
  await tap('allow');
  await state('ready 5200');
});
