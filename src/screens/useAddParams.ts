import { useLocalSearchParams } from 'expo-router';

import { isMeal, type Meal } from '@/diary/diaryStore';
import { isDateString } from '@/nutrition/profile';

export type AddParams = {
  date?: string;
  meal?: Meal;
  /** Adds to the photo scan being checked instead of the diary. */
  to?: 'scan';
};

/** Where a food is being added, when it was opened from the diary or a photo scan. */
export function useAddParams(): AddParams {
  const { date, meal, to } = useLocalSearchParams<{ date?: string; meal?: string; to?: string }>();
  return {
    date: isDateString(date) ? date : undefined,
    meal: meal !== undefined && isMeal(meal) ? meal : undefined,
    to: to === 'scan' ? to : undefined,
  };
}
