import { useSQLiteContext } from 'expo-sqlite';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AppState } from 'react-native';

import { addDays } from '@/diary/dates';
import { useToday } from '@/hooks/useToday';
import type { Db } from '@/storage/db';
import { getSetting, setSetting } from '@/storage/settings';

import { askStepAccess, getAvailability, hasStepAccess, readDay } from './healthConnect';
import { readDays } from './readDays';
import { areStepsOff, saveSteps, STEPS_OFF } from './stepStore';

export type StepsStatus =
  | 'checking'
  | 'unsupported'
  | 'needsUpdate'
  | 'notAllowed'
  /** Android no longer shows its question, so only the settings help. */
  | 'blocked'
  | 'ready'
  | 'failed';

type Steps = {
  status: StepsStatus;
  /** Null when there is no data yet. */
  today: number | null;
  /** The first day Android lets the app read in full. Null without access. */
  readFrom: string | null;
  /** Goes up after every check, so other pages know when to read again. */
  version: number;
  allow(): Promise<void>;
  refresh(): Promise<void>;
};

type Result = Pick<Steps, 'status' | 'today' | 'readFrom'> & { date: string };

/** True once Android answers no by itself instead of showing its question. */
const BLOCKED = 'stepsBlocked';
/** Android's own answer takes under 0.1 s. Nobody reads and answers its question this fast. */
const PERSON_NEEDS_MS = 1000;
/** The day access was first seen. Forgotten when access is gone. */
const ACCESS_SINCE = 'stepAccessSince';
/** Android gives 30 days before access. The oldest of those can be cut off. */
const DAYS_BEFORE_ACCESS = 29;
const isFlag = (value: unknown): value is boolean => typeof value === 'boolean';
const isDate = (value: unknown): value is string | null =>
  value === null || (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value));

const StepsContext = createContext<Steps | null>(null);

async function check(db: Db, date: string): Promise<Result> {
  const without = (status: StepsStatus): Result => ({
    date,
    status,
    today: null,
    readFrom: null,
  });
  try {
    const availability = await getAvailability();
    if (availability !== 'ready') return without(availability);
    if (await areStepsOff(db)) return without('notAllowed');
    if (!(await hasStepAccess())) {
      await setSetting(db, ACCESS_SINCE, null).catch(() => {});
      return without((await getSetting(db, BLOCKED, isFlag, false)) ? 'blocked' : 'notAllowed');
    }
    const today = await readDay(date, new Date());
    // Android asks again after access was given once.
    await setSetting(db, BLOCKED, false).catch(() => {});
    const since = await getSetting(db, ACCESS_SINCE, isDate, null);
    if (since === null) await setSetting(db, ACCESS_SINCE, date).catch(() => {});
    if (today !== null) await saveSteps(db, [{ date, steps: today }]).catch(() => {});
    return {
      date,
      status: 'ready',
      today,
      readFrom: addDays(since ?? date, -DAYS_BEFORE_ACCESS),
    };
  } catch {
    return without('failed');
  }
}

/** Saves the days before today, also those that a watch filled in late. */
async function saveLastMonth(db: Db, today: string, readFrom: string): Promise<boolean> {
  const dates: string[] = [];
  for (let back = 1; back <= 30; back++) {
    const date = addDays(today, -back);
    if (date >= readFrom) dates.push(date);
  }
  return !(await readDays(db, dates, today, new Date())).failed;
}

export function StepsProvider({ children }: { children: ReactNode }) {
  const db = useSQLiteContext();
  const date = useToday();
  const [result, setResult] = useState<Result | null>(null);
  const [version, setVersion] = useState(0);
  const latest = useRef(0);
  const asking = useRef(false);
  const savedOn = useRef<string | null>(null);

  const refresh = useCallback((): Promise<void> => {
    const request = ++latest.current;
    return check(db, date).then((next) => {
      if (request !== latest.current) return;
      setResult(next);
      setVersion((old) => old + 1);
      if (next.status !== 'ready' || savedOn.current === date) return;
      savedOn.current = date;
      void saveLastMonth(db, date, next.readFrom ?? date).then((complete) => {
        if (!complete) savedOn.current = null;
      });
    });
  }, [db, date]);

  /** The question may still be open when a new day begins. */
  const newestRefresh = useRef(refresh);
  useEffect(() => {
    newestRefresh.current = refresh;
  }, [refresh]);

  useEffect(() => {
    void refresh();
    // Access may have changed in Android's settings.
    const subscription = AppState.addEventListener('change', (next) => {
      if (next !== 'active') return;
      // Back in the app, so the question is closed, even if Android lost its answer.
      asking.current = false;
      void refresh();
    });
    return () => subscription.remove();
  }, [refresh]);

  const allow = async () => {
    if (asking.current) return;
    asking.current = true;
    try {
      await setSetting(db, STEPS_OFF, false);
      const askedAt = Date.now();
      const allowed = await askStepAccess();
      const answeredItself = !allowed && Date.now() - askedAt < PERSON_NEEDS_MS;
      if (answeredItself) await setSetting(db, BLOCKED, true);
    } catch {
      // The check below finds out what is wrong.
    }
    asking.current = false;
    await newestRefresh.current();
  };

  // Yesterday's number must not show as today's.
  const current = result?.date === date ? result : null;
  const steps: Steps = {
    status: current?.status ?? 'checking',
    today: current?.today ?? null,
    readFrom: current?.readFrom ?? null,
    version,
    allow,
    refresh,
  };
  return <StepsContext.Provider value={steps}>{children}</StepsContext.Provider>;
}

export function useSteps(): Steps {
  const steps = useContext(StepsContext);
  if (!steps) throw new Error('useSteps must be used within a <StepsProvider>');
  return steps;
}
