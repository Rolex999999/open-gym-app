type Module = typeof import('../healthConnect');
type Mock = typeof import('@/test-support/healthConnectMock');
let health: Module;
let testHealth: Mock['testHealth'];
beforeEach(() => {
  jest.isolateModules(() => {
    // Starts fresh, together with the stand-in it uses.
    health = jest.requireActual<Module>('../healthConnect');
    ({ testHealth } = jest.requireMock<Mock>('react-native-health-connect'));
  });
  testHealth.granted = true;
});

const NOON = new Date(2026, 11, 26, 12);
const hours = ({ startTime, endTime }: { startTime: string; endTime: string }) =>
  (Date.parse(endTime) - Date.parse(startTime)) / 3_600_000;

test.each([
  [3, 'ready'],
  [2, 'needsUpdate'],
  [1, 'unsupported'],
])('library status %s means %s', async (status, expected) => {
  testHealth.status = status;
  expect(await health.getAvailability()).toBe(expected);
});

test('a past day runs from midnight to midnight', async () => {
  await health.readDay('2026-12-24', NOON);
  expect(testHealth.reads).toEqual([
    {
      operator: 'between',
      startTime: new Date(2026, 11, 24).toISOString(),
      endTime: new Date(2026, 11, 25).toISOString(),
    },
  ]);
});

test('today ends now', async () => {
  await health.readDay('2026-12-26', NOON);
  expect(testHealth.reads[0].endTime).toBe(NOON.toISOString());
});

test.each([
  ['2026-03-29', 23],
  ['2026-10-25', 25],
])('%s has %s hours', async (date, length) => {
  await health.readDay(date, NOON);
  expect(hours(testHealth.reads[0])).toBe(length);
});

test('no data is not the same as no steps', async () => {
  testHealth.steps = { '2026-12-24': 0, '2026-12-25': 5200 };
  expect(await health.readDay('2026-12-23', NOON)).toBeNull();
  expect(await health.readDay('2026-12-24', NOON)).toBe(0);
  expect(await health.readDay('2026-12-25', NOON)).toBe(5200);
});

test('a day that has not begun is not read', async () => {
  expect(await health.readDay('2026-12-27', NOON)).toBeNull();
  expect(testHealth.reads).toEqual([]);
});

test('asks only to read steps', async () => {
  testHealth.granted = false;
  expect(await health.hasStepAccess()).toBe(false);
  expect(await health.askStepAccess()).toBe(true);
  expect(testHealth.asked).toEqual([[{ accessType: 'read', recordType: 'Steps' }]]);
  expect(await health.hasStepAccess()).toBe(true);
});

test('starts Health Connect once, and tries again after a failure', async () => {
  testHealth.failStarts = 1;
  await expect(health.hasStepAccess()).rejects.toThrow('not started');
  await Promise.all([health.hasStepAccess(), health.readDay('2026-12-25', NOON)]);
  await health.hasStepAccess();
  expect(testHealth.starts).toBe(2);
});

describe('when Health Connect never answers', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  test('reading fails after 15 seconds', async () => {
    testHealth.hold = () => new Promise(() => {});
    const reading = expect(health.readDay('2026-12-25', NOON)).rejects.toThrow('No answer');
    await jest.advanceTimersByTimeAsync(15_000);
    await reading;
  });

  test('the person has all the time they need to answer', async () => {
    testHealth.granted = false;
    testHealth.holdQuestion = new Promise((resolve) => setTimeout(resolve, 60_000));
    const asking = health.askStepAccess();
    await jest.advanceTimersByTimeAsync(60_000);
    expect(await asking).toBe(true);
  });
});
