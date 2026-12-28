import { useRouter } from 'expo-router';

import { ListItem } from '@/components/ListItem';
import { nameDay } from '@/diary/dates';
import { useToday } from '@/hooks/useToday';
import { t } from '@/i18n';
import { formatDuration, titleOf } from '@/workouts/format';
import { countSets } from '@/workouts/workout';
import type { SavedWorkout } from '@/workouts/workoutStore';

export function WorkoutItem({ workout }: { workout: SavedWorkout }) {
  const router = useRouter();
  const today = useToday();
  return (
    <ListItem
      title={titleOf(workout)}
      details={[
        nameDay(workout.date, today),
        formatDuration(workout.endedAt - workout.startedAt),
        t('{n} sets', { n: countSets(workout) }),
      ]}
      onPress={() => router.push({ pathname: '/workout/saved', params: { id: workout.id } })}
    />
  );
}
