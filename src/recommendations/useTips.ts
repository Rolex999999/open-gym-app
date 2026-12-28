import { addDays } from '@/diary/dates';
import { useDay, useDays } from '@/diary/DiaryProvider';
import { addUpDay, addUpKnown } from '@/diary/week';
import { useHour } from '@/hooks/useHour';
import { useToday } from '@/hooks/useToday';
import { useProfile } from '@/profile/ProfileProvider';
import { useSteps } from '@/steps/StepsProvider';

import { getTips, type Tip } from './tips';

/** Empty while today is loading. */
export function useTips(): Tip[] {
  const date = useToday();
  const hour = useHour();
  const day = useDay(date);
  const week = useDays(addDays(date, -7), addDays(date, -1), { optional: true });
  const { profile, targets } = useProfile();
  const { today: steps } = useSteps();
  if (!day) return [];

  const { calories, proteinG } = addUpKnown(day);
  return getTips({
    date,
    hour,
    profile,
    targets,
    entries: day.entries.length + day.unreadable,
    calories,
    proteinG,
    steps,
    week: [...(week ?? [])].map(([past, logged]) => {
      const totals = addUpDay(logged);
      return {
        date: past,
        calories: totals.calories,
        proteinG: totals.proteinG,
        unreadable: logged.unreadable,
      };
    }),
  });
}
