import { useSQLiteContext } from 'expo-sqlite';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

import { useToday } from '@/hooks/useToday';
import { isProfile, toDateString, type Goal, type Profile } from '@/nutrition/profile';
import { getTargets, isTargetEdits, type TargetEdits, type Targets } from '@/nutrition/targets';
import { isUnits, type Units } from '@/nutrition/units';
import type { Db } from '@/storage/db';
import { getSetting, setSettings, START_ANSWERS } from '@/storage/settings';
import { StorageError } from '@/storage/StorageError';
import { isGoal, type Weight, type WeightGoal } from '@/weight/weight';
import { listWeights, removeWeight, saveWeight } from '@/weight/weightStore';

type Saved = {
  profile: Profile | null;
  units: Units;
  setupSkipped: boolean;
  edits: TargetEdits;
  /** Oldest first, one a day. The profile always has the newest one. */
  weights: Weight[];
  goal: WeightGoal | null;
};

export type ProfileState = Saved & {
  /** Null until there is a profile. */
  targets: Targets | null;
  /** The save functions reject, and change nothing, when the phone cannot save. */
  /** Without a goal weight, the old one stays as long as the direction does. */
  saveProfile(profile: Profile, units: Units, goalKg?: number | null): Promise<void>;
  saveEdits(edits: TargetEdits): Promise<void>;
  saveWeight(date: string, kg: number): Promise<void>;
  removeWeight(date: string): Promise<void>;
  /** Null removes the goal. */
  saveGoal(kg: number | null): Promise<void>;
  /** Remembers that reaching the goal was celebrated today. */
  saveCelebrated(): Promise<void>;
};

const ProfileContext = createContext<ProfileState | null>(null);

const isBoolean = (value: unknown): value is boolean => typeof value === 'boolean';

async function load(db: Db): Promise<Saved> {
  return {
    profile: await getSetting<Profile | null>(db, 'profile', isProfile, null),
    units: await getSetting<Units>(db, 'units', isUnits, 'metric'),
    setupSkipped: await getSetting(db, 'setupSkipped', isBoolean, false),
    edits: await getSetting<TargetEdits>(db, 'targetEdits', isTargetEdits, {}),
    weights: await listWeights(db),
    goal: await getSetting<WeightGoal | null>(db, 'goalWeight', isGoal, null),
  };
}

export function ProfileProvider({ children }: { children: ReactNode }) {
  const db = useSQLiteContext();
  const [saved, setSaved] = useState<Saved | null>(null);
  const [error, setError] = useState<Error | null>(null);
  // Ages move forward with the date. Noon keeps the day right in every time zone.
  const date = useToday();
  const today = new Date(`${date}T12:00:00`);

  useEffect(() => {
    if (saved || error) return;
    load(db).then(setSaved, setError);
  }, [db, saved, error]);

  if (error) return <StorageError error={error} onRetry={() => setError(null)} />;
  if (!saved) return null;

  const update = (change: Partial<Saved>) => setSaved((old) => old && { ...old, ...change });

  // The phone's clock may have been wrong when a weight was saved.
  const weights = saved.weights.filter((weight) => weight.date <= date);
  // The log decides, so the two can never differ, also not after a save that failed half way.
  const profile = saved.profile && {
    ...saved.profile,
    weightKg: weights.at(-1)?.kg ?? saved.profile.weightKg,
  };

  /** The same goal keeps its start, so progress is not lost. */
  const goalFor = (kg: number | null, now: number): WeightGoal | null =>
    kg === null ? null : kg === saved.goal?.kg ? saved.goal : { kg, startKg: now };

  const state: ProfileState = {
    ...saved,
    profile,
    weights,
    targets: profile && getTargets(profile, saved.edits, today, saved.goal?.kg ?? null),
    saveProfile: async (next, units, goalKg) => {
      const trackingOnly = getTargets(next, {}, new Date()).nutrition === null;
      // Forget old calorie edits, so they cannot come back unasked if the answers change later.
      const { steps } = saved.edits;
      const edits = !trackingOnly ? saved.edits : steps === undefined ? {} : { steps };
      const goal =
        goalKg !== undefined
          ? goalFor(goalKg, next.weightKg)
          : saved.profile && next.goal !== saved.profile.goal
            ? null
            : saved.goal;
      await setSettings(db, {
        profile: next,
        units,
        targetEdits: edits,
        goalWeight: goal,
        [START_ANSWERS]: null,
      });
      if (next.weightKg !== profile?.weightKg) {
        await saveWeight(db, toDateString(new Date()), next.weightKg);
      }
      update({ profile: next, units, edits, goal, weights: await listWeights(db) });
    },
    saveEdits: async (edits) => {
      await setSettings(db, { targetEdits: edits });
      update({ edits });
    },
    saveWeight: async (day, kg) => {
      await saveWeight(db, day, kg);
      update({ weights: await listWeights(db) });
    },
    removeWeight: async (day) => {
      await removeWeight(db, day);
      update({ weights: await listWeights(db) });
    },
    saveGoal: async (kg) => {
      if (kg === saved.goal?.kg) return;
      const now = weights.at(-1)?.kg ?? profile?.weightKg ?? kg;
      const goal = now === null ? null : goalFor(kg, now);
      const direction: Goal | null =
        kg === null || now === null || kg === now ? null : kg < now ? 'lose' : 'gain';
      const next = saved.profile && direction ? { ...saved.profile, goal: direction } : saved.profile;
      await setSettings(db, { goalWeight: goal, ...(next && { profile: next }) });
      update({ goal, profile: next });
    },
    saveCelebrated: async () => {
      if (!saved.goal) return;
      const goal = { ...saved.goal, celebratedOn: date };
      await setSettings(db, { goalWeight: goal });
      update({ goal });
    },
  };

  return <ProfileContext.Provider value={state}>{children}</ProfileContext.Provider>;
}

export function useProfile(): ProfileState {
  const state = useContext(ProfileContext);
  if (!state) throw new Error('useProfile must be used within a <ProfileProvider>');
  return state;
}
