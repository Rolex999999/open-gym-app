import { act, render, screen, userEvent } from '@testing-library/react-native';
import { DefaultTheme, ThemeProvider } from 'expo-router';
import { useEffect } from 'react';
import { AppState, Text } from 'react-native';

import type { Profile } from '@/nutrition/profile';
import { ProfileProvider, useProfile, type ProfileState } from '@/profile/ProfileProvider';
import { StorageProvider } from '@/storage/StorageProvider';
import { setSettings } from '@/storage/settings';
import { migrate } from '@/storage/migrations';
import { setSetting } from '@/storage/settings';
import { comeBack, followAppState } from '@/test-support/appState';
import { testStorage } from '@/test-support/expoSqliteMock';
import { saveWeight } from '@/weight/weightStore';
import { openNodeDb, type NodeDb } from '@/test-support/nodeDb';
import { man } from '@/test-support/profiles';

jest.mock('expo-sqlite', () => jest.requireActual('@/test-support/expoSqliteMock'));

let db: NodeDb;
let state: ProfileState;

function Probe() {
  const current = useProfile();
  useEffect(() => {
    state = current;
  });
  return <Text>App content</Text>;
}

async function start() {
  const view = await render(
    <ThemeProvider value={DefaultTheme}>
      <StorageProvider>
        <ProfileProvider>
          <Probe />
        </ProfileProvider>
      </StorageProvider>
    </ThemeProvider>,
  );
  await screen.findByText('App content');
  return view;
}

beforeEach(async () => {
  jest.useFakeTimers({
    now: new Date(2026, 11, 26, 12),
    doNotFake: ['queueMicrotask', 'nextTick', 'setImmediate', 'setTimeout', 'setInterval'],
  });
  db = openNodeDb();
  await migrate(db);
  testStorage.open = () => db;
});

afterEach(() => {
  testStorage.open = openNodeDb;
  jest.useRealTimers();
  jest.restoreAllMocks();
});

test('starts empty', async () => {
  await start();
  expect(state).toMatchObject({
    profile: null,
    units: 'metric',
    setupSkipped: false,
    edits: {},
    targets: null,
  });
});

test('saved details survive a restart', async () => {
  const view = await start();
  await act(() => state.saveProfile(man, 'imperial'));
  await act(() => state.saveEdits({ steps: 10000 }));
  expect(state.targets?.nutrition?.calories).toBe(2760);
  await view.unmount();

  await start();
  expect(state.profile).toEqual(man);
  expect(state.units).toBe('imperial');
  expect(state.targets).toMatchObject({ steps: 10000, nutrition: { calories: 2760 } });
});

test('people who skipped the setup in an earlier version are not asked again', async () => {
  await setSettings(db, { setupSkipped: true });
  await start();
  expect(state.setupSkipped).toBe(true);
});

test('damaged profile starts setup again', async () => {
  await db.runAsync('INSERT INTO settings (key, value) VALUES (?, ?)', 'profile', '{broken');
  await start();
  expect(state.profile).toBeNull();
});

test('a failed save changes nothing', async () => {
  await start();
  await act(() => state.saveProfile(man, 'metric'));
  const run = jest.spyOn(db, 'runAsync').mockRejectedValue(new Error('disk full'));

  await act(async () => {
    await expect(state.saveProfile({ ...man, weightKg: 90 }, 'imperial')).rejects.toThrow('disk full');
    await expect(state.saveEdits({ steps: 2000 })).rejects.toThrow('disk full');
  });
  run.mockRestore();
  expect(state.profile).toEqual(man);
  expect(state.units).toBe('metric');
  expect(state.edits).toEqual({});
});

test('targets follow the date when the app is reopened', async () => {
  const listen = jest.spyOn(AppState, 'addEventListener');
  const teen: Profile = { ...man, age: 17 };
  await setSetting(db, 'profile', teen);
  await start();
  expect(state.targets?.nutrition).toBeNull();

  jest.setSystemTime(new Date(2027, 11, 26, 12));
  const onChange = listen.mock.calls.filter(([type]) => type === 'change').map(([, f]) => f);
  await act(async () => onChange.forEach((f) => f('active')));
  expect(state.targets?.nutrition).not.toBeNull();
});

test('a failed read shows the storage message and can be retried', async () => {
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  const read = db.getFirstAsync;
  let fail = true;
  db.getFirstAsync = (async (sql: string, ...params: string[]) => {
    if (fail && sql.includes('settings')) throw new Error('disk error');
    return read(sql, ...params);
  }) as typeof read;

  await render(
    <ThemeProvider value={DefaultTheme}>
      <StorageProvider>
        <ProfileProvider>
          <Probe />
        </ProfileProvider>
      </StorageProvider>
    </ThemeProvider>,
  );
  const retry = await screen.findByRole('button', { name: 'Try again' });
  fail = false;
  await userEvent.press(retry);
  expect(await screen.findByText('App content')).toBeOnTheScreen();
});

test('an old calorie target does not return after a tracking-only answer', async () => {
  const view = await start();
  await act(() => state.saveProfile(man, 'metric'));
  await act(() => state.saveEdits({ calories: 1500, steps: 9000 }));
  await act(() => state.saveProfile({ ...man, needsProfessionalAdvice: true }, 'metric'));
  await act(() => state.saveProfile(man, 'metric'));
  expect(state.targets).toMatchObject({ steps: 9000, nutrition: { calories: 2760 } });
  await view.unmount();

  await start();
  expect(state.edits).toEqual({ steps: 9000 });
});

test('the newest weight is the weight in the profile, so targets follow', async () => {
  const view = await start();
  await act(() => state.saveProfile(man, 'metric'));
  expect(state.weights).toEqual([{ date: '2026-12-26', kg: 80 }]);
  await act(() => state.saveWeight('2026-12-20', 85));
  expect(state.profile?.weightKg).toBe(80);
  await act(() => state.saveWeight('2026-12-26', 90));
  expect(state.profile?.weightKg).toBe(90);
  expect(state.targets?.nutrition?.calories).toBe(2910);
  await act(() => state.removeWeight('2026-12-26'));
  expect(state.profile?.weightKg).toBe(85);
  await view.unmount();
  await start();
  expect(state.weights).toEqual([{ date: '2026-12-20', kg: 85 }]);
  expect(state.profile?.weightKg).toBe(85);
});

test('saving the profile logs only a new weight', async () => {
  followAppState();
  await start();
  await act(() => state.saveProfile(man, 'metric'));
  jest.setSystemTime(new Date(2026, 11, 28, 12));
  await comeBack();
  await act(() => state.saveProfile({ ...man, goal: 'gain' }, 'metric'));
  expect(state.weights).toHaveLength(1);
  await act(() => state.saveProfile({ ...man, weightKg: 79 }, 'metric'));
  expect(state.weights).toEqual([
    { date: '2026-12-26', kg: 80 },
    { date: '2026-12-28', kg: 79 },
  ]);
});

test('weights can be logged without a profile, and a goal is remembered', async () => {
  const view = await start();
  await act(() => state.saveWeight('2026-12-26', 70));
  await act(() => state.saveGoal(68));
  expect(state.profile).toBeNull();
  await view.unmount();
  await start();
  expect(state).toMatchObject({ weights: [{ kg: 70 }], goal: { kg: 68, startKg: 70 } });
});

test('a weight from the future, after the clock was wrong, is left out', async () => {
  await db.runAsync("INSERT INTO weights (date, kg) VALUES ('2099-01-01', 50), ('2026-12-25', 80)");
  await start();
  expect(state.weights).toEqual([{ date: '2026-12-25', kg: 80 }]);
});

test('a goal starts from the weight of that moment, not the first ever', async () => {
  await start();
  await act(() => state.saveProfile(man, 'metric'));
  await act(() => state.saveWeight('2026-12-01', 70));
  await act(() => state.saveGoal(75));
  expect(state.goal).toEqual({ kg: 75, startKg: 80 });
  await act(() => state.saveWeight('2026-12-26', 78));
  // Saving the same goal again keeps the start.
  await act(() => state.saveGoal(75));
  expect(state.goal).toEqual({ kg: 75, startKg: 80 });
  await act(() => state.saveGoal(74));
  expect(state.goal).toEqual({ kg: 74, startKg: 78 });
});

test('the log and the profile agree after a save that failed half way', async () => {
  const view = await start();
  await act(() => state.saveProfile(man, 'metric'));
  const run = db.runAsync;
  db.runAsync = async (sql, ...params) => {
    if (sql.includes('weights')) throw new Error('disk full');
    return run(sql, ...params);
  };
  await act(async () => {
    await expect(state.saveProfile({ ...man, weightKg: 90 }, 'metric')).rejects.toThrow();
  });
  db.runAsync = run;
  await view.unmount();
  await start();
  expect(state.weights).toEqual([{ date: '2026-12-26', kg: 80 }]);
  expect(state.profile?.weightKg).toBe(80);
});

test('a newer weight in the log wins over an older one in the profile', async () => {
  await setSetting(db, 'profile', man);
  await db.runAsync("INSERT INTO weights (date, kg) VALUES ('2026-12-26', 90)");
  await start();
  expect(state.profile?.weightKg).toBe(90);
  expect(state.targets?.nutrition?.calories).toBe(2910);
});

test('a goal weight decides the direction and the targets', async () => {
  await setSettings(db, { profile: man });
  await saveWeight(db, '2026-12-26', 80);
  await start();
  await act(() => state.saveGoal(70));
  expect(state.profile?.goal).toBe('lose');
  expect(state.targets?.nutrition?.calories).toBe(2210);
  await act(() => state.saveGoal(90));
  expect(state.profile?.goal).toBe('gain');
  // Changing the direction by hand makes the old goal weight meaningless.
  await act(() => state.saveProfile({ ...man, goal: 'lose' }, 'metric'));
  expect(state.goal).toBeNull();
  await act(() => state.saveProfile({ ...man, goal: 'lose' }, 'metric', 72));
  expect(state.goal).toEqual({ kg: 72, startKg: 80 });
});
