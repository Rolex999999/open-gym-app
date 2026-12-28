import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { DeleteButton } from '@/components/DeleteButton';
import { ErrorText } from '@/components/FieldText';
import { IconButton } from '@/components/IconButton';
import { MuscleBadge } from '@/components/MuscleMap';
import { TextField } from '@/components/TextField';
import { useGoBack } from '@/hooks/useGoBack';
import { useKeys } from '@/hooks/useKeys';
import { SAVE_FAILED, useSave } from '@/hooks/useSave';
import { t } from '@/i18n';
import { nameOf } from '@/workouts/format';
import { LIMITS, newSet, type WorkoutExercise } from '@/workouts/workout';
import { useWorkouts, type Draft } from '@/workouts/WorkoutProvider';

import { BodyText, Heading, Screen } from '../Screen';
import { ExerciseMenu, moveItem } from './ExerciseMenu';

export function RoutineScreen() {
  const goBack = useGoBack();
  const { draft } = useWorkouts();
  if (!draft) return <Screen title={t('Routine')} onBack={goBack}>{null}</Screen>;
  return <RoutineForm draft={draft} />;
}

function RoutineForm({ draft }: { draft: Draft }) {
  const router = useRouter();
  const goBack = useGoBack();
  const { byId, setDraft, saveRoutine, removeRoutine } = useWorkouts();
  const { save, saving, failed } = useSave();
  const [showErrors, setShowErrors] = useState(false);
  const { id, name, exercises } = draft;
  const { keys, changeKeys } = useKeys(exercises.length);
  const put = (next: WorkoutExercise[]) => setDraft({ ...draft, exercises: next });

  return (
    <Screen title={id === null ? t('New routine') : t('Edit routine')} onBack={goBack}>
      <TextField
        label={t('Name')}
        value={name}
        onChangeText={(text) => setDraft({ ...draft, name: text })}
        maxLength={60}
        error={showErrors && !name.trim() ? t('Enter a name.') : undefined}
      />
      {exercises.map((exercise, index) => (
        <RoutineExercise
          key={keys[index]}
          exercise={exercise}
          name={nameOf(byId.get(exercise.exerciseId))}
          badge={<MuscleBadge exercise={byId.get(exercise.exerciseId)} size={44} />}
          onChange={(next) => put(exercises.map((e, i) => (i === index ? { ...e, ...next } : e)))}
          onMove={(by) => {
            changeKeys((old) => moveItem(old, index, by));
            put(moveItem(exercises, index, by));
          }}
          onRemove={() => {
            changeKeys((old) => old.filter((_, i) => i !== index));
            put(exercises.filter((_, i) => i !== index));
          }}
        />
      ))}
      <Button
        title={t('Add exercise')}
        icon="add"
        onPress={() => router.push({ pathname: '/workout/pick', params: { to: 'routine' } })}
      />
      {showErrors && exercises.length === 0 && <ErrorText>{t('Add at least one exercise.')}</ErrorText>}
      {failed && <ErrorText>{t(SAVE_FAILED)}</ErrorText>}
      <Button
        title={t('Save')}
        primary
        disabled={saving}
        onPress={() => {
          setShowErrors(true);
          if (!name.trim() || exercises.length === 0) return;
          void save(async () => {
            await saveRoutine(id, { name: name.trim(), exercises });
            goBack();
          });
        }}
      />
      {id !== null && (
        <DeleteButton
          question={t('Delete this routine? Your past workouts stay.')}
          title={t('Delete routine')}
          confirmTitle={t('Delete routine')}
          disabled={saving}
          onDelete={() =>
            void save(async () => {
              await removeRoutine(id);
              goBack();
            })
          }
        />
      )}
    </Screen>
  );
}

type Props = {
  exercise: WorkoutExercise;
  name: string;
  badge: React.ReactNode;
  onChange: (next: Partial<WorkoutExercise>) => void;
  onMove: (by: -1 | 1) => void;
  onRemove: () => void;
};

function RoutineExercise({ exercise, name, badge, onChange, onMove, onRemove }: Props) {
  const [open, setOpen] = useState(false);
  const { sets } = exercise;
  return (
    <Card>
      <View style={styles.row}>
        {badge}
        <View style={styles.name}>
          <Heading>{name}</Heading>
        </View>
        <IconButton
          label={t('Change {exercise}', { exercise: name })}
          icon={open ? 'close' : 'ellipsis-horizontal'}
          onPress={() => setOpen(!open)}
        />
      </View>
      <View style={styles.row}>
        <IconButton
          label={t('One set less')}
          icon="remove"
          onPress={() => sets.length > 1 && onChange({ sets: sets.slice(0, -1) })}
        />
        <BodyText>{t('{n} sets', { n: sets.length })}</BodyText>
        <IconButton
          label={t('One set more')}
          icon="add"
          onPress={() => sets.length < LIMITS.sets && onChange({ sets: [...sets, newSet()] })}
        />
      </View>
      {open && (
        <ExerciseMenu
          exercise={exercise}
          onRest={(restSeconds) => onChange({ restSeconds })}
          onMove={onMove}
          onRemove={onRemove}
        />
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  name: { flex: 1 },
});
