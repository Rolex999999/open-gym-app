import { toDateString } from '@/nutrition/profile';

import { readDate } from './dates';

/** The first and last day. */
export type Month = { first: string; last: string };

/** Whole calendar months up to the one this day is in, oldest first. */
export function lastMonths(today: string, count: number): Month[] {
  const now = readDate(today);
  return Array.from({ length: count }, (_, i) => {
    const month = now.getMonth() - (count - 1 - i);
    return {
      first: toDateString(new Date(now.getFullYear(), month, 1)),
      // Day 0 is the day before the 1st.
      last: toDateString(new Date(now.getFullYear(), month + 1, 0)),
    };
  });
}
