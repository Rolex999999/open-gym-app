import { useRouter } from 'expo-router';

import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { HelpText } from '@/components/FieldText';
import { t } from '@/i18n';
import { namesOf } from '@/workouts/format';
import { useWorkouts } from '@/workouts/WorkoutProvider';

import { BodyText, Heading, Screen } from '../Screen';
import { WorkoutItem } from './WorkoutItem';

const NEWEST = 3;

export function WorkoutScreen() {
  const router = useRouter();
  const { ready, running, routines, workouts, byId, start, setDraft } = useWorkouts();
  if (!ready) return <Screen title={t('Workout')}>{null}</Screen>;

  const begin = (from?: Parameters<typeof start>[0]) => {
    start(from);
    router.push('/workout/run');
  };
  const edit = (draft: Parameters<typeof setDraft>[0]) => {
    setDraft(draft);
    router.push('/workout/routine');
  };

  return (
    <Screen title={t('Workout')}>
      {running ? (
        <Button
          title={t('Continue your workout')}
          icon="play"
          primary
          onPress={() => router.push('/workout/run')}
        />
      ) : (
        <Button title={t('Start empty workout')} icon="add" primary onPress={() => begin()} />
      )}

      <Heading>{t('Routines')}</Heading>
      {routines.length === 0 && (
        <BodyText>{t('A routine is a list of exercises you can start with one tap.')}</BodyText>
      )}
      {routines.map((routine) => (
        <Card key={routine.id}>
          <Heading>{routine.name}</Heading>
          <HelpText>{namesOf(routine.exercises, byId)}</HelpText>
          <Button
            title={t('Start routine')}
            label={t('Start {routine}', { routine: routine.name })}
            icon="play"
            primary
            disabled={running !== null}
            onPress={() => begin({ title: routine.name, exercises: routine.exercises })}
          />
          <Button
            title={t('Edit')}
            label={t('Edit {food}', { food: routine.name })}
            onPress={() => edit(routine)}
          />
        </Card>
      ))}
      <Button
        title={t('New routine')}
        icon="add"
        onPress={() => edit({ id: null, name: '', exercises: [] })}
      />

      {workouts.length > 0 && (
        <>
          <Heading>{t('Last workouts')}</Heading>
          {workouts.slice(0, NEWEST).map((workout) => (
            <WorkoutItem key={workout.id} workout={workout} />
          ))}
          <Button
            title={t('All workouts')}
            icon="calendar-outline"
            onPress={() => router.push('/workout/history')}
          />
        </>
      )}
      <Button
        title={t('Exercises')}
        icon="barbell-outline"
        onPress={() => router.push({ pathname: '/workout/pick', params: { to: 'look' } })}
      />
    </Screen>
  );
}
