import { useSQLiteContext } from 'expo-sqlite';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

import type { Scan } from '@/ai/foodSchema';
import { asObject } from '@/ai/json';
import { isMeal, type Meal } from '@/diary/diaryStore';
import type { Food } from '@/foods/food';
import { isDateString } from '@/nutrition/profile';
import type { Db } from '@/storage/db';
import { getSetting, setSetting } from '@/storage/settings';

import { deletePhoto, deletePhotos, recoverPhoto, type Photo } from './photo';

/** `amount` is what the person typed, in the food's own unit. */
export type ScanItem = { id: number; food: Food; amount: string };

type About = { note: string; date?: string; meal?: Meal };
/** What must survive when Android closes the app while the camera is open, and since when. */
type Draft = About & { at: number };

type State = About & {
  photo: Photo | null;
  /** Null until the AI has answered. */
  items: ScanItem[] | null;
  leftOut: number;
  nextId: number;
};

/** The scan being worked on. Nothing of it is in the diary yet. */
export type ScanState = State & {
  /** Android closed the app while the camera was open, and the scan is back. */
  resumed: boolean;
  start(date?: string, meal?: Meal): void;
  setPhoto(photo: Photo | null): void;
  setNote(note: string): void;
  setResult(scan: Scan): void;
  addFood(food: Food, amount: number): void;
  setAmount(id: number, amount: string): void;
  remove(id: number): void;
  /** Forgets everything and deletes the photo files. */
  finish(): void;
  /** Runs this while remembering the note and the day. */
  keepDraft<T>(work: () => Promise<T>): Promise<T>;
};

const NEW: State = { note: '', photo: null, items: null, leftOut: 0, nextId: 0 };
const DRAFT = 'scanDraft';
/** After this, a scan is forgotten instead of brought back. */
const DRAFT_LASTS_MS = 60 * 60 * 1000;
const isDraft = (value: unknown): value is Draft | null => {
  if (value === null) return true;
  const { note, date, meal, at } = asObject(value);
  return (
    typeof at === 'number' &&
    typeof note === 'string' &&
    (date === undefined || isDateString(date)) &&
    (meal === undefined || (typeof meal === 'string' && isMeal(meal)))
  );
};

/** Hides tiny leftovers of the maths, such as 85.05000000000001. */
const showAmount = (amount: number) => String(Math.round(amount * 100) / 100);

async function resume(db: Db): Promise<Partial<State> | null> {
  const draft = await getSetting<Draft | null>(db, DRAFT, isDraft, null).catch(() => null);
  if (draft) await setSetting(db, DRAFT, null).catch(() => {});
  const recent = draft && Math.abs(Date.now() - draft.at) < DRAFT_LASTS_MS;
  const photo = recent ? await recoverPhoto().catch(() => null) : null;
  // Nobody can see photos from last time any more.
  if (!photo) await deletePhotos();
  if (!recent) return null;
  const { note, date, meal } = draft;
  return { note, date, meal, photo };
}

const ScanContext = createContext<ScanState | null>(null);

export function ScanProvider({ children }: { children: ReactNode }) {
  const db = useSQLiteContext();
  const [state, setState] = useState(NEW);
  const [resumed, setResumed] = useState(false);

  useEffect(() => {
    void resume(db).then((found) => {
      if (!found) return;
      setState({ ...NEW, ...found });
      setResumed(true);
    });
  }, [db]);

  const update = (change: (old: State) => Partial<State>) =>
    setState((old) => ({ ...old, ...change(old) }));
  const toItems = (foods: { food: Food; amount: number }[], from: number): ScanItem[] =>
    foods.map(({ food, amount }, i) => ({ id: from + i, food, amount: showAmount(amount) }));

  const finish = useCallback(() => {
    setState(NEW);
    void deletePhotos();
  }, []);

  const value: ScanState = {
    ...state,
    resumed,
    start: (date, meal) => {
      finish();
      setState({ ...NEW, date, meal });
    },
    setPhoto: (photo) => {
      if (state.photo) deletePhoto(state.photo.uri);
      update(() => ({ photo, items: null, leftOut: 0 }));
    },
    setNote: (note) => update(() => ({ note })),
    setResult: ({ foods, leftOut }) =>
      update(({ items, nextId }) => ({
        items: [
          ...toItems(
            foods.map((food) => ({ food, amount: food.per })),
            nextId,
          ),
          // Scanning again must not lose what the person added.
          ...(items ?? []).filter(({ food }) => food.source !== 'ai'),
        ],
        leftOut,
        nextId: nextId + foods.length,
      })),
    addFood: (food, amount) =>
      update(({ items, nextId }) => ({
        items: [...(items ?? []), ...toItems([{ food, amount }], nextId)],
        nextId: nextId + 1,
      })),
    setAmount: (id, amount) =>
      update(({ items }) => ({
        items: items && items.map((item) => (item.id === id ? { ...item, amount } : item)),
      })),
    remove: (id) =>
      update(({ items }) => ({ items: items && items.filter((item) => item.id !== id) })),
    finish,
    keepDraft: async (work) => {
      const { note, date, meal } = state;
      // Without this only the note would be lost, so a failure must not stop the camera.
      await setSetting(db, DRAFT, { note, date, meal, at: Date.now() }).catch(() => {});
      try {
        return await work();
      } finally {
        await setSetting(db, DRAFT, null).catch(() => {});
      }
    },
  };

  return <ScanContext.Provider value={value}>{children}</ScanContext.Provider>;
}

export function useScan(): ScanState {
  const scan = useContext(ScanContext);
  if (!scan) throw new Error('useScan must be used within a <ScanProvider>');
  return scan;
}
