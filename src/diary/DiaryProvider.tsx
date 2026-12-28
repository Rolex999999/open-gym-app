import { useSQLiteContext } from 'expo-sqlite';
import { createContext, useContext, useEffect, useEffectEvent, useState, type ReactNode } from 'react';

import type { Food } from '@/foods/food';
import { toDateString } from '@/nutrition/profile';
import type { Db } from '@/storage/db';
import { StorageError } from '@/storage/StorageError';

import {
  addEntries,
  changeEntry,
  getDay,
  getDays,
  listLoggedDates,
  removeEntry,
  type Day,
  type Meal,
  type NewEntry,
} from './diaryStore';

/** Each function rejects, and changes nothing, when the phone cannot save. */
type Diary = {
  /** Goes up after every change. */
  version: number;
  /** The food chosen on one page, for the next page to show. */
  picked: Food | null;
  pick(food: Food): void;
  /** The day the Diary tab shows. Null means today, also after midnight. */
  shownDay: string | null;
  openDay(date: string): void;
  /** Adds all of the entries or none. */
  add(entries: readonly NewEntry[]): Promise<void>;
  change(id: number, to: { amount: number; meal: Meal }): Promise<void>;
  remove(id: number): Promise<void>;
};

type State = Diary & {
  reportError(error: Error): void;
};

const DiaryContext = createContext<State | null>(null);

export function DiaryProvider({ children }: { children: ReactNode }) {
  const db = useSQLiteContext();
  const [version, setVersion] = useState(0);
  const [picked, setPicked] = useState<Food | null>(null);
  const [shownDay, setShownDay] = useState<string | null>(null);
  const [error, setError] = useState<Error | null>(null);

  if (error) return <StorageError error={error} onRetry={() => setError(null)} />;

  const thenReload = async (work: Promise<void>) => {
    await work;
    setVersion((old) => old + 1);
  };

  const state: State = {
    version,
    picked,
    pick: setPicked,
    shownDay,
    openDay: (date) => setShownDay(date === toDateString(new Date()) ? null : date),
    reportError: setError,
    add: (entries) => thenReload(addEntries(db, entries)),
    change: (id, to) => thenReload(changeEntry(db, id, to)),
    remove: (id) => thenReload(removeEntry(db, id)),
  };

  return <DiaryContext.Provider value={state}>{children}</DiaryContext.Provider>;
}

function useDiaryState(): State {
  const state = useContext(DiaryContext);
  if (!state) throw new Error('The diary must be used within a <DiaryProvider>');
  return state;
}

export const useDiary = (): Diary => useDiaryState();

/** Reads again after every change to the diary. Null while loading something new. */
function useDiaryRead<T>(
  key: string,
  read: (db: Db) => Promise<T>,
  /** Stays null when it cannot be read, instead of replacing the app with an error page. */
  optional = false,
): T | null {
  const db = useSQLiteContext();
  const { version, reportError } = useDiaryState();
  const [loaded, setLoaded] = useState<{ key: string; value: T } | null>(null);
  const latest = useEffectEvent(read);

  useEffect(() => {
    let current = true;
    latest(db).then(
      (value) => current && setLoaded({ key, value }),
      (error: Error) => current && !optional && reportError(error),
    );
    return () => {
      current = false;
    };
  }, [db, key, version, optional, reportError]);

  return loaded?.key === key ? loaded.value : null;
}

export const useDay = (date: string): Day | null => useDiaryRead(date, (db) => getDay(db, date));

/** Days without entries are left out. */
export const useDays = (
  from: string,
  to: string,
  { optional = false } = {},
): Map<string, Day> | null =>
  useDiaryRead(`${from} ${to}`, (db) => getDays(db, from, to), optional);

/** Every day with food. */
export const useLoggedDates = (): Set<string> | null => useDiaryRead('dates', listLoggedDates);
