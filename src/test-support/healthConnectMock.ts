import { toDateString } from '@/nutrition/profile';

type Range = { startTime: string; endTime: string };

const start = () => ({
  status: 3,
  granted: false,
  /** What the person answers when asked. */
  allows: true,
  /** Runs while Android's question is open. */
  whileAsking: null as null | (() => void),
  /** Android's question stays open until this finishes. */
  holdQuestion: null as null | Promise<unknown>,
  /** Total per date. A missing date has no data. */
  steps: {} as Record<string, number>,
  /** Makes reading fail. */
  broken: false,
  /** Makes starting fail this many times. */
  failStarts: 0,
  /** When set, reading waits for it. */
  hold: null as null | ((date: string) => Promise<void> | void),
  starts: 0,
  asked: [] as unknown[],
  reads: [] as Range[],
  settingsOpened: 0,
});

/** Stands in for Android's Health Connect. */
export const testHealth = {
  ...start(),
  reset() {
    Object.assign(testHealth, start());
  },
};

const STEPS = { accessType: 'read', recordType: 'Steps' };
const access = () => (testHealth.granted ? [STEPS] : []);

export const getSdkStatus = async () => testHealth.status;

export async function initialize() {
  testHealth.starts++;
  if (testHealth.failStarts > 0) {
    testHealth.failStarts--;
    throw new Error('not started');
  }
  return true;
}

export const getGrantedPermissions = async () => access();

export async function requestPermission(permissions: unknown) {
  testHealth.asked.push(permissions);
  testHealth.whileAsking?.();
  await testHealth.holdQuestion;
  testHealth.granted = testHealth.allows;
  return access();
}

export async function aggregateRecord(request: { recordType: string; timeRangeFilter: Range }) {
  const range = request.timeRangeFilter;
  testHealth.reads.push(range);
  const date = toDateString(new Date(range.startTime));
  await testHealth.hold?.(date);
  if (testHealth.broken || !testHealth.granted) throw new Error('SecurityException');
  const total = testHealth.steps[date];
  return { COUNT_TOTAL: total ?? 0, dataOrigins: total === undefined ? [] : ['phone'] };
}

export const openHealthConnectSettings = () => {
  testHealth.settingsOpened++;
};
