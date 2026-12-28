import { useLocalSearchParams, useRouter } from 'expo-router';
import { View } from 'react-native';

import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { HelpText } from '@/components/FieldText';
import { LineChart } from '@/components/LineChart';
import { MuscleMap, sharesOf } from '@/components/MuscleMap';
import { Row } from '@/components/Row';
import { nameDay, readDate } from '@/diary/dates';
import { useGoBack } from '@/hooks/useGoBack';
import { useToday } from '@/hooks/useToday';
import { t } from '@/i18n';
import { useProfile } from '@/profile/ProfileProvider';
import { EQUIPMENT_NAMES, MUSCLE_NAMES, type Exercise } from '@/workouts/exercises';
import { describeSet, formatRecord, fromKg, nameOf, RECORD_NAMES } from '@/workouts/format';
import { bestOf, type RecordKind } from '@/workouts/records';
import { useWorkouts } from '@/workouts/WorkoutProvider';

import { BodyText, Heading, Screen } from '../Screen';

const DAY_MS = 86_400_000;
const NEWEST = 5;
const MOST_POINTS = 40;
/** What the line shows for each kind of exercise. */
const CHARTED: Record<Exercise['kind'], RecordKind> = {
  weightReps: 'weight',
  reps: 'reps',
  time: 'time',
  distanceTime: 'distance',
};

export function ExerciseScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const goBack = useGoBack();
  const today = useToday();
  const { units } = useProfile();
  const { byId, own, workouts } = useWorkouts();
  const exercise = byId.get(id);
  if (!exercise) return <Screen title={nameOf(exercise)} onBack={goBack}>{null}</Screen>;

  const done = workouts.filter((w) => w.exercises.some(({ exerciseId }) => exerciseId === id));
  const best = [...bestOf(exercise, done)];
  const kind = CHARTED[exercise.kind];
  const points = done
    .slice(0, MOST_POINTS)
    .reverse()
    .flatMap((w) => {
      const value = bestOf(exercise, [w]).get(kind);
      const day = Math.round(readDate(w.date).getTime() / DAY_MS);
      return value === undefined ? [] : [{ day, value, kg: kind === 'weight' ? fromKg(value, units) : value }];
    });
  const [first, last] = [points[0], points.at(-1)];

  return (
    <Screen title={exercise.name} onBack={goBack}>
      <Card>
        <MuscleMap shares={sharesOf(exercise)} height={220} />
        <Row label={t('Main muscle')} value={t(MUSCLE_NAMES[exercise.muscle])} />
        {exercise.also.length > 0 && (
          <Row label={t('Also trains')} value={exercise.also.map((m) => t(MUSCLE_NAMES[m])).join(', ')} />
        )}
        <Row label={t('Equipment')} value={t(EQUIPMENT_NAMES[exercise.equipment])} />
      </Card>
      {done.length === 0 ? (
        <BodyText>{t('Your records show here after your first workout with this exercise.')}</BodyText>
      ) : (
        <>
          {best.length > 0 && (
            <Card>
              <Heading>{t('Your records')}</Heading>
              {best.map(([name, value]) => (
                <Row key={name} label={t(RECORD_NAMES[name])} value={formatRecord({ kind: name, value }, units)} />
              ))}
            </Card>
          )}
          {points.length > 1 && last && first && (
            <Card>
              <Heading>{t(RECORD_NAMES[kind])}</Heading>
              <View
                accessible
                accessibilityLabel={t('From {x} to {y}', {
                  x: formatRecord({ kind, value: first.value }, units),
                  y: formatRecord({ kind, value: last.value }, units),
                })}>
                <LineChart points={points} />
              </View>
            </Card>
          )}
          <Heading>{t('Last workouts')}</Heading>
          {done.slice(0, NEWEST).map((w) => (
            <Card key={w.id}>
              <Heading>{nameDay(w.date, today)}</Heading>
              {w.exercises
                .filter(({ exerciseId }) => exerciseId === id)
                .flatMap(({ sets }) => sets)
                .map((set, i) => (
                  <HelpText key={i}>{describeSet(set, exercise.kind, units)}</HelpText>
                ))}
            </Card>
          ))}
        </>
      )}
      {own.some((e) => e.id === id) && (
        <Button
          title={t('Edit')}
          icon="create-outline"
          onPress={() => router.push({ pathname: '/workout/own-exercise', params: { id } })}
        />
      )}
    </Screen>
  );
}
