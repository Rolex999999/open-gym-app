import { useRouter } from 'expo-router';

import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Row } from '@/components/Row';
import { WeekChart } from '@/components/WeekChart';
import { formatNumber, t } from '@/i18n';
import { useProfile } from '@/profile/ProfileProvider';
import { weekEnding } from '@/steps/days';
import { formatDuration, formatVolume } from '@/workouts/format';
import { volumeOf } from '@/workouts/workout';
import { useWorkouts } from '@/workouts/WorkoutProvider';

import { Heading } from '../Screen';

const MINUTE_MS = 60_000;

/** The last seven days of training. Nothing before the first workout. */
export function WorkoutWeek({ today }: { today: string }) {
  const router = useRouter();
  const { units } = useProfile();
  const { workouts } = useWorkouts();
  if (workouts.length === 0) return null;
  const dates = weekEnding(today);
  const week = workouts.filter(({ date }) => dates.includes(date));
  const time = (list: typeof week) => list.reduce((sum, w) => sum + w.endedAt - w.startedAt, 0);
  return (
    <Card>
      <Heading>{t('Workouts in the last 7 days')}</Heading>
      <WeekChart
        barId="workout-bar"
        target={null}
        days={dates.map((date) => ({
          date,
          value: time(week.filter((w) => w.date === date)) / MINUTE_MS || null,
          ticked: week.some((w) => w.date === date),
        }))}
      />
      <Row label={t('Workouts')} value={formatNumber(week.length)} />
      <Row label={t('Duration')} value={formatDuration(time(week))} />
      <Row
        label={t('Volume')}
        value={formatVolume(week.reduce((sum, w) => sum + volumeOf(w), 0), units)}
      />
      <Button title={t('All workouts')} icon="calendar-outline" onPress={() => router.push('/workout/history')} />
    </Card>
  );
}
