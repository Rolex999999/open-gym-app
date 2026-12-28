import { Linking } from 'react-native';
import {
  aggregateRecord,
  getGrantedPermissions,
  getSdkStatus,
  initialize,
  openHealthConnectSettings,
  requestPermission,
} from 'react-native-health-connect';

import { rangeOf } from './days';

/** Health Connect is Android's shared health store. Only this file talks to it. */
export type Availability = 'ready' | 'needsUpdate' | 'unsupported';

const STORE_ID = 'com.google.android.apps.healthdata';
const TIMEOUT_MS = 15_000;

const canReadSteps = (granted: { accessType: string; recordType: string }[]) =>
  granted.some(({ accessType, recordType }) => accessType === 'read' && recordType === 'Steps');

/** Not for the permission question: a person may take as long as they like. */
function inTime<T>(work: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const tooLate = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('No answer from Health Connect')), TIMEOUT_MS);
  });
  return Promise.race([work, tooLate]).finally(() => clearTimeout(timer));
}

let started: Promise<unknown> | null = null;

/** The library must be started once before most calls. */
function start(): Promise<unknown> {
  started ??= inTime(initialize()).catch((error: unknown) => {
    started = null;
    throw error;
  });
  return started;
}

export async function getAvailability(): Promise<Availability> {
  const status = await inTime(getSdkStatus());
  if (status === 3) return 'ready';
  return status === 2 ? 'needsUpdate' : 'unsupported';
}

export async function hasStepAccess(): Promise<boolean> {
  await start();
  return canReadSteps(await inTime(getGrantedPermissions()));
}

/** Shows Android's question. After two refusals Android answers no at once, by itself. */
export async function askStepAccess(): Promise<boolean> {
  await start();
  return canReadSteps(await requestPermission([{ accessType: 'read', recordType: 'Steps' }]));
}

/** The day's total without counting a phone and a watch twice. Null when there is no data. */
export async function readDay(
  date: string,
  now: Date,
  { from, to } = rangeOf(date),
): Promise<number | null> {
  if (from >= now) return null;
  await start();
  const { COUNT_TOTAL, dataOrigins } = await inTime(
    aggregateRecord({
      recordType: 'Steps',
      timeRangeFilter: {
        operator: 'between',
        startTime: from.toISOString(),
        endTime: (to < now ? to : now).toISOString(),
      },
    }),
  );
  // Without data the library also says 0, but then nobody counted.
  return dataOrigins.length > 0 ? COUNT_TOTAL : null;
}

export function openStepSettings(): void {
  openHealthConnectSettings();
}

/** Android 13 and older get Health Connect from the Play Store. */
export async function openHealthConnectInStore(): Promise<void> {
  await Linking.openURL(`market://details?id=${STORE_ID}`).catch(() =>
    Linking.openURL(`https://play.google.com/store/apps/details?id=${STORE_ID}`),
  );
}
