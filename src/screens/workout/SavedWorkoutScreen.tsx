import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { DeleteButton } from '@/components/DeleteButton';
import { ErrorText, HelpText } from '@/components/FieldText';
import { MuscleMap } from '@/components/MuscleMap';
import { Row } from '@/components/Row';
import { NumberField, TextField } from '@/components/TextField';
import { nameDay } from '@/diary/dates';
import { useGoBack } from '@/hooks/useGoBack';
import { SAVE_FAILED, useSave } from '@/hooks/useSave';
import { useToday } from '@/hooks/useToday';
import { formatNumber, t } from '@/i18n';
import { measure } from '@/i18n/measure';
import { parseWholeNumber } from '@/nutrition/units';
import { useProfile } from '@/profile/ProfileProvider';
import { FONT, useColors } from '@/theme/theme';
import { workoutCalories } from '@/workouts/calories';
import { describeSet, formatDuration, formatRecord, formatVolume, nameOf, RECORD_NAMES, titleOf } from '@/workouts/format';
import { findRecords } from '@/workouts/records';
import { countSets, LIMITS, muscleShares, volumeOf } from '@/workouts/workout';
import { useWorkouts } from '@/workouts/WorkoutProvider';
import type { SavedWorkout } from '@/workouts/workoutStore';

import { Heading, Screen } from '../Screen';

const MINUTE_MS = 60_000;
const MOST_MINUTES = 24 * 60;

/** A finished workout. `new` when it was finished just now. */
export function SavedWorkoutScreen() {
  const { id, new: isNew } = useLocalSearchParams<{ id: string; new?: string }>();
  const goBack = useGoBack();
  const { workouts } = useWorkouts();
  const workout = workouts.find((w) => w.id === Number(id));
  if (!workout) return <Screen title={t('Workout')} onBack={goBack}>{null}</Screen>;
  return <Saved workout={workout} isNew={isNew === '1'} />;
}

function Saved({ workout, isNew }: { workout: SavedWorkout; isNew: boolean }) {
  const colors = useColors();
  const goBack = useGoBack();
  const today = useToday();
  const { units, profile, targets } = useProfile();
  const { workouts, byId, routines, removeSaved, saveRoutine } = useWorkouts();
  const { save, saving, failed } = useSave();
  const [editing, setEditing] = useState(false);
  const [kept, setKept] = useState(false);
  const ms = workout.endedAt - workout.startedAt;
  const records = findRecords(
    workout,
    workouts.filter(({ startedAt }) => startedAt < workout.startedAt),
    byId,
  );
  const known = routines.some(({ name }) => name === workout.title);

  return (
    <Screen
      title={isNew ? t('Workout done') : titleOf(workout)}
      eyebrow={nameDay(workout.date, today)}
      onBack={goBack}>
      <Card>
        <MuscleMap shares={muscleShares(workout, byId)} height={200} />
        <Row label={t('Duration')} value={formatDuration(ms)} />
        <Row label={t('Volume')} value={formatVolume(volumeOf(workout), units)} />
        <Row label={t('Sets')} value={formatNumber(countSets(workout))} />
        {/* People without calorie targets should not count calories here either. */}
        {profile && targets?.nutrition && (
          <Row
            label={t('Calories burned (estimate)')}
            value={measure(Math.round(workoutCalories(profile.weightKg, ms)), 'kcal')}
          />
        )}
      </Card>
      {records.length > 0 && (
        <Card>
          <View style={styles.head}>
            <Ionicons name="trophy" size={24} color={colors.coral} />
            <Heading>{t('New records')}</Heading>
          </View>
          {records.map(({ exerciseId, kind, value }) => (
            <View key={`${exerciseId} ${kind}`}>
              <Row label={nameOf(byId.get(exerciseId))} value={formatRecord({ kind, value }, units)} />
              <HelpText>{t(RECORD_NAMES[kind])}</HelpText>
            </View>
          ))}
        </Card>
      )}
      {workout.exercises.map(({ exerciseId, sets }, i) => {
        const exercise = byId.get(exerciseId);
        return (
          <Card key={i}>
            <Heading>{nameOf(exercise)}</Heading>
            {sets.map((set, j) => (
              <Text key={j} style={[styles.set, { color: colors.ink }]}>
                {describeSet(set, exercise?.kind ?? 'weightReps', units)}
                {set.type === 'warmup' ? ` · ${t('Warm-up')}` : ''}
              </Text>
            ))}
          </Card>
        );
      })}
      {editing ? (
        <EditForm workout={workout} onDone={() => setEditing(false)} />
      ) : (
        <Button title={t('Change name or duration')} icon="create-outline" onPress={() => setEditing(true)} />
      )}
      {failed && <ErrorText>{t(SAVE_FAILED)}</ErrorText>}
      {kept ? (
        <HelpText live>{t('Saved as a routine.')}</HelpText>
      ) : (
        !known && (
          <Button
            title={t('Save as routine')}
            icon="bookmark-outline"
            onPress={() => {
              setKept(true);
              saveRoutine(null, { name: titleOf(workout), exercises: workout.exercises }).catch(() => setKept(false));
            }}
          />
        )
      )}
      {isNew ? (
        <Button title={t('Done')} primary onPress={goBack} />
      ) : (
        <DeleteButton
          question={t('Delete this workout?')}
          title={t('Delete workout')}
          confirmTitle={t('Delete workout')}
          disabled={saving}
          onDelete={() =>
            void save(async () => {
              await removeSaved(workout.id);
              goBack();
            })
          }
        />
      )}
    </Screen>
  );
}

function EditForm({ workout, onDone }: { workout: SavedWorkout; onDone: () => void }) {
  const { changeSaved } = useWorkouts();
  const { save, saving, failed } = useSave();
  const [title, setTitle] = useState(titleOf(workout));
  const [text, setText] = useState(String(Math.round((workout.endedAt - workout.startedAt) / MINUTE_MS)));
  const [showError, setShowError] = useState(false);
  const minutes = parseWholeNumber(text);
  const ok = minutes !== null && minutes <= MOST_MINUTES;
  return (
    <Card>
      <TextField label={t('Name')} value={title} onChangeText={setTitle} maxLength={LIMITS.text} />
      <NumberField
        label={t('Duration in minutes')}
        value={text}
        onChangeText={setText}
        error={showError && !ok ? t('Enter 0 to 1,440 minutes.') : undefined}
      />
      {failed && <ErrorText>{t(SAVE_FAILED)}</ErrorText>}
      <Button
        title={t('Save')}
        primary
        disabled={saving}
        onPress={() => {
          setShowError(true);
          if (!ok) return;
          void save(async () => {
            await changeSaved(workout.id, {
              title: title.trim(),
              endedAt: workout.startedAt + minutes * MINUTE_MS,
            });
            onDone();
          });
        }}
      />
      <Button title={t('Cancel')} disabled={saving} onPress={onDone} />
    </Card>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  set: { fontFamily: FONT.mono, fontSize: 15 },
});
