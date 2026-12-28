import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { HelpText } from '@/components/FieldText';
import { Row } from '@/components/Row';
import { useNow } from '@/hooks/useNow';
import { t } from '@/i18n';
import { measure } from '@/i18n/measure';
import { currentAge } from '@/nutrition/profile';
import { restingCalories } from '@/nutrition/targets';
import { useProfile } from '@/profile/ProfileProvider';
import { rangeOf } from '@/steps/days';
import { FONT, RADIUS, useColors } from '@/theme/theme';
import { burnedOn, msBetween } from '@/workouts/calories';
import { useWorkouts } from '@/workouts/WorkoutProvider';

import { Heading } from './Screen';

const MINUTE_MS = 60_000;

/** Everything burned on a day, or today so far. It never changes the food target. */
export function BurnedCard({ date, steps }: { date: string; steps: number | null }) {
  const colors = useColors();
  const now = new Date(useNow(true, MINUTE_MS));
  const { profile, targets } = useProfile();
  const { workouts, running } = useWorkouts();
  const [open, setOpen] = useState(false);
  // People who should not get calorie targets should not chase burned calories either.
  if (!profile || !targets?.nutrition) return null;

  const range = rangeOf(date);
  const from = range.from.getTime();
  const midnight = range.to.getTime();
  const to = Math.min(midnight, now.getTime());
  const burned = burnedOn({
    restingPerDay: restingCalories(profile, currentAge(profile, now)),
    shareOfDay: Math.max(0, to - from) / (midnight - from),
    kg: profile.weightKg,
    heightCm: profile.heightCm,
    steps,
    workoutMs: [
      ...workouts.map(({ startedAt, endedAt }) => msBetween(from, to, startedAt, endedAt)),
      ...(running ? [msBetween(from, to, running.startedAt, to)] : []),
    ],
  });
  const parts = [
    { label: t('At rest'), value: burned.rest, color: colors.inkMuted },
    ...(burned.steps === null ? [] : [{ label: t('Steps'), value: burned.steps, color: colors.ink }]),
    { label: t('Workouts'), value: burned.workouts, color: colors.coral },
  ];

  return (
    <Card>
      <Heading>{t('Calories burned')}</Heading>
      <Text style={[styles.total, { color: colors.ink }]}>{measure(burned.total, 'kcal')}</Text>
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={[styles.bar, { backgroundColor: colors.cardTinted }]}>
        {parts
          .filter(({ value }) => value > 0)
          .map(({ label, value, color }) => (
            <View key={label} style={{ flex: value, backgroundColor: color }} />
          ))}
      </View>
      {parts.map(({ label, value, color }) => (
        <View key={label} style={styles.part}>
          <View style={[styles.dot, { backgroundColor: color }]} />
          <View style={styles.row}>
            <Row label={label} value={measure(value, 'kcal')} />
          </View>
        </View>
      ))}
      {open ? (
        <HelpText>
          {t('Estimates from your height, weight, age, steps and workout time. Real numbers can be quite different. Steps during a workout may count twice. Your food target stays the same, because it already includes how active you are.')}
        </HelpText>
      ) : (
        <Button title={t('How is this worked out?')} onPress={() => setOpen(true)} />
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  total: { fontFamily: FONT.title, fontSize: 34 },
  bar: { height: 14, flexDirection: 'row', gap: 2, overflow: 'hidden', borderRadius: RADIUS.full },
  part: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dot: { width: 10, height: 10, borderRadius: RADIUS.full },
  row: { flex: 1 },
});
