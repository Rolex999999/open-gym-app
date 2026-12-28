import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Keyboard, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, Vibration, View, KeyboardAvoidingView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { ErrorText } from '@/components/FieldText';
import { IconButton } from '@/components/IconButton';
import { MuscleBadge, MuscleMap } from '@/components/MuscleMap';
import { useGoBack } from '@/hooks/useGoBack';
import { useKeys } from '@/hooks/useKeys';
import { useNow } from '@/hooks/useNow';
import { SAVE_FAILED, useSave } from '@/hooks/useSave';
import { formatNumber, t } from '@/i18n';
import { useProfile } from '@/profile/ProfileProvider';
import { FONT, useColors } from '@/theme/theme';
import { fieldName, formatClock, formatRecord, formatVolume, nameOf, RECORD_NAMES } from '@/workouts/format';
import { findRecords } from '@/workouts/records';
import {
  countSets,
  fieldsOf,
  isDone,
  LIMITS,
  muscleShares,
  newSet,
  previousFor,
  previousSets,
  tickSet,
  volumeOf,
  type Workout,
  type WorkoutExercise,
} from '@/workouts/workout';
import { useWorkouts } from '@/workouts/WorkoutProvider';

import { BodyText, Heading } from '../Screen';
import { ExerciseMenu, moveItem } from './ExerciseMenu';
import { RestBar } from './RestBar';
import { COLUMNS, SetRow } from './SetRow';

const TICK_MS = 30;

export function RunningScreen() {
  const colors = useColors();
  const router = useRouter();
  const goBack = useGoBack();
  const { top } = useSafeAreaInsets();
  const { running, byId, workouts, change, discard, finish, saveFailed } = useWorkouts();
  const { save, saving, failed } = useSave();
  const [asking, setAsking] = useState<'finish' | 'discard' | 'nothing' | null>(null);

  const { keys, changeKeys } = useKeys(running?.exercises.length ?? 0);

  if (!running) {
    return (
      <View style={[styles.fill, { paddingTop: top, backgroundColor: colors.canvas }]}>
        <View style={styles.top}>
          <IconButton label={t('Back')} icon="chevron-down" onPress={goBack} />
        </View>
      </View>
    );
  }

  const allSets = running.exercises.flatMap(({ sets, exerciseId }) =>
    sets.map((set) => isDone(set, byId.get(exerciseId))),
  );
  const open = allSets.filter((done) => !done).length;

  const end = () =>
    void save(async () => {
      const id = await finish();
      if (id !== null) router.replace({ pathname: '/workout/saved', params: { id, new: '1' } });
    });
  const askToFinish = () => {
    Keyboard.dismiss();
    if (open === allSets.length) setAsking('nothing');
    else if (open > 0) setAsking('finish');
    else end();
  };
  const changeExercise = (index: number, next: Partial<WorkoutExercise>) =>
    change((old) => ({
      ...old,
      exercises: old.exercises.map((e, i) => (i === index ? { ...e, ...next } : e)),
    }));
  const records = findRecords(running, workouts, byId);

  return (
    <KeyboardAvoidingView behavior="padding" style={[styles.fill, { paddingTop: top, backgroundColor: colors.canvas }]}>
      <View style={styles.top}>
        <IconButton label={t('Back')} icon="chevron-down" onPress={goBack} />
        <View style={styles.fill} />
        <Button title={t('Finish')} primary disabled={saving} onPress={askToFinish} />
      </View>
      {asking && (
        <View accessibilityLiveRegion="polite" style={styles.question}>
          <Card kind="tinted">
            {asking === 'nothing' && <BodyText>{t('Tick at least one set before you finish.')}</BodyText>}
            {asking === 'finish' && (
              <>
                <BodyText>{t('{n} sets are not ticked and will be left out.', { n: open })}</BodyText>
                <Button title={t('Finish workout')} primary disabled={saving} onPress={end} />
              </>
            )}
            {asking === 'discard' && (
              <>
                <BodyText>{t('Throw away this workout? This cannot be undone.')}</BodyText>
                <Button
                  title={t('Discard workout')}
                  onPress={() => {
                    discard();
                    goBack();
                  }}
                />
              </>
            )}
            <Button title={t('Keep going')} onPress={() => setAsking(null)} />
          </Card>
        </View>
      )}
      {(failed || saveFailed) && (
        <View style={styles.question}>
          <ErrorText>{t(SAVE_FAILED)}</ErrorText>
        </View>
      )}
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        <Numbers workout={running} />
        {running.exercises.length === 0 && (
          <View style={styles.empty}>
            <Ionicons name="barbell-outline" size={56} color={colors.inkMuted} />
            <Heading>{t('Add your first exercise')}</Heading>
          </View>
        )}
        {running.exercises.map((exercise, index) => (
          <ExerciseCard
            key={keys[index]}
            exercise={exercise}
            records={records.filter(({ exerciseId }) => exerciseId === exercise.exerciseId)}
            onChange={(next) => changeExercise(index, next)}
            onMove={(by) => {
              changeKeys((old) => moveItem(old, index, by));
              change((old) => ({ ...old, exercises: moveItem(old.exercises, index, by) }));
            }}
            onRemove={() => {
              changeKeys((old) => old.filter((_, i) => i !== index));
              change((old) => ({ ...old, exercises: old.exercises.filter((_, i) => i !== index) }));
            }}
          />
        ))}
        <Button
          title={t('Add exercise')}
          icon="add"
          primary
          onPress={() => router.push({ pathname: '/workout/pick', params: { to: 'run' } })}
        />
        <Button title={t('Discard workout')} icon="trash-outline" onPress={() => setAsking('discard')} />
      </ScrollView>
      <RestBar />
    </KeyboardAvoidingView>
  );
}

function Numbers({ workout }: { workout: Workout }) {
  const { units } = useProfile();
  const { byId } = useWorkouts();
  const now = useNow();
  return (
    <Card>
      <View style={styles.numbers}>
        <Number label={t('Duration')} value={formatClock((now - workout.startedAt) / 1000)} />
        <Number label={t('Volume')} value={formatVolume(volumeOf(workout), units)} />
        <Number label={t('Sets')} value={formatNumber(countSets(workout))} />
        <MuscleMap shares={muscleShares(workout, byId)} height={76} />
      </View>
    </Card>
  );
}

function Number({ label, value }: { label: string; value: string }) {
  const colors = useColors();
  return (
    <View accessible accessibilityLabel={`${label} ${value}`} style={styles.number}>
      <Text style={[styles.label, { color: colors.inkMuted }]}>{label}</Text>
      <Text style={[styles.value, { color: colors.ink }]}>{value}</Text>
    </View>
  );
}

type CardProps = {
  exercise: WorkoutExercise;
  records: ReturnType<typeof findRecords>;
  onChange: (next: Partial<WorkoutExercise>) => void;
  onMove: (by: -1 | 1) => void;
  onRemove: () => void;
};

function ExerciseCard({ exercise, records, onChange, onMove, onRemove }: CardProps) {
  const colors = useColors();
  const router = useRouter();
  const { units } = useProfile();
  const { byId, workouts, startRest } = useWorkouts();
  const { fontScale } = useWindowDimensions();
  const [open, setOpen] = useState(false);
  const { keys, changeKeys } = useKeys(exercise.sets.length);
  const known = byId.get(exercise.exerciseId);
  const { sets, restSeconds, exerciseId } = exercise;
  const previous = previousSets(exerciseId, workouts);

  return (
    <Card>
      <View style={styles.head}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('About {exercise}', { exercise: nameOf(known) })}
          onPress={() => router.push({ pathname: '/workout/exercise', params: { id: exerciseId } })}
          style={styles.name}>
          <MuscleBadge exercise={known} size={44} />
          <Text style={[styles.title, { color: colors.ink }]}>{nameOf(known)}</Text>
        </Pressable>
        <IconButton
          label={t('Change {exercise}', { exercise: nameOf(known) })}
          icon={open ? 'close' : 'ellipsis-horizontal'}
          onPress={() => setOpen(!open)}
        />
      </View>
      {open && (
        <ExerciseMenu
          exercise={exercise}
          onRest={(seconds) => onChange({ restSeconds: seconds })}
          onMove={onMove}
          onRemove={onRemove}
        />
      )}
      {known && (
        <>
          {fontScale <= 1.3 && (
            <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.columns}>
              <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={[styles.column, styles.markColumn, { color: colors.inkMuted }]}>{t('Set')}</Text>
              <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={[styles.column, styles.wide, { color: colors.inkMuted }]}>{t('Last time')}</Text>
              {fieldsOf(known.kind).map((field) => (
                <Text key={field} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={[styles.column, styles.fieldColumn, { color: colors.inkMuted }]}>
                  {fieldName(field, units)}
                </Text>
              ))}
              <View style={styles.tickColumn} />
            </View>
          )}
          {sets.map((set, i) => {
            const before = previousFor(sets, i, previous);
            const put = (next: Partial<typeof set>) =>
              onChange({ sets: sets.map((s, j) => (j === i ? { ...s, ...next } : s)) });
            return (
              <SetRow
                key={keys[i]}
                exercise={known}
                set={set}
                number={sets.slice(0, i + 1).filter(({ type }) => (type === 'warmup') === (set.type === 'warmup')).length}
                previous={before}
                units={units}
                onChange={put}
                onTick={() => {
                  if (set.done) {
                    put({ done: false });
                    return true;
                  }
                  const ticked = tickSet(set, before, known.kind);
                  if (!ticked) return false;
                  put(ticked);
                  Vibration.vibrate(TICK_MS);
                  if (restSeconds !== null) startRest(restSeconds, exerciseId);
                  return true;
                }}
                onRemove={() => {
                  changeKeys((old) => old.filter((_, j) => j !== i));
                  onChange({ sets: sets.filter((_, j) => j !== i) });
                }}
              />
            );
          })}
          {records.map(({ kind, value }) => (
            <View key={kind} accessibilityLiveRegion="polite" style={styles.record}>
              <Ionicons name="trophy" size={18} color={colors.coral} />
              <Text style={[styles.recordText, { color: colors.ink }]}>
                {t('{record}: {value}', { record: t(RECORD_NAMES[kind]), value: formatRecord({ kind, value }, units) })}
              </Text>
            </View>
          ))}
          {sets.length < LIMITS.sets && (
            <Button
              title={t('Add set')}
              icon="add"
              onPress={() => {
                // The next set usually has the same numbers.
                const last = sets.at(-1);
                onChange({
                  sets: [...sets, last && last.type !== 'warmup' ? { ...last, done: false } : newSet()],
                });
              }}
            />
          )}
        </>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 10 },
  question: { paddingHorizontal: 16, paddingBottom: 12 },
  content: { gap: 16, paddingHorizontal: 16, paddingBottom: 40 },
  empty: { alignItems: 'center', gap: 12, paddingVertical: 32 },
  numbers: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12 },
  number: { flexGrow: 1, gap: 2 },
  label: { fontFamily: FONT.medium, fontSize: 13 },
  value: { fontFamily: FONT.mono, fontSize: 17 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { flex: 1, minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { flex: 1, fontFamily: FONT.bold, fontSize: 17 },
  columns: { flexDirection: 'row', gap: 4 },
  column: { fontFamily: FONT.medium, fontSize: 12, textAlign: 'center' },
  markColumn: COLUMNS.mark,
  wide: { ...COLUMNS.previous, textAlign: 'auto' },
  fieldColumn: COLUMNS.field,
  tickColumn: COLUMNS.tick,
  record: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  recordText: { flex: 1, fontFamily: FONT.semibold, fontSize: 14 },
});
