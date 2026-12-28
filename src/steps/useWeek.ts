import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';

import { useToday } from '@/hooks/useToday';
import type { Db } from '@/storage/db';

import { weekEnding, type StepDay } from './days';
import { readDays } from './readDays';
import { loadSteps } from './stepStore';
import { useSteps } from './StepsProvider';

/** `days` is null while loading. `failed` means some days show only what was saved before. */
type Week = { days: StepDay[] | null; failed: boolean };

async function loadWeek(
  db: Db,
  end: string,
  today: string,
  readFrom: string | null,
): Promise<Week> {
  const dates = weekEnding(end);
  const saved = await loadSteps(db, dates[0], end).catch(() => new Map<string, number>());
  const readable = dates.filter((date) => readFrom !== null && date >= readFrom);
  const { read, failed } = await readDays(db, readable, today, new Date());
  return {
    failed,
    days: dates.map((date) => ({ date, steps: read.get(date) ?? saved.get(date) ?? null })),
  };
}

/** The seven days up to `end`, read again after every check for new steps. */
export function useWeek(end: string): Week {
  const db = useSQLiteContext();
  const { status, readFrom, version } = useSteps();
  const today = useToday();
  const [loaded, setLoaded] = useState<(Week & { end: string }) | null>(null);

  useEffect(() => {
    if (status === 'checking') return;
    let current = true;
    void loadWeek(db, end, today, readFrom).then((week) => {
      if (current) setLoaded({ ...week, end });
    });
    return () => {
      current = false;
    };
  }, [db, end, today, status, readFrom, version]);

  return loaded?.end === end ? loaded : { days: null, failed: false };
}
