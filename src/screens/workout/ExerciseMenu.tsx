import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { ChoiceGroup } from '@/components/ChoiceGroup';
import { FieldLabel } from '@/components/FieldText';
import { IconButton } from '@/components/IconButton';
import { t } from '@/i18n';
import { formatClock } from '@/workouts/format';
import type { WorkoutExercise } from '@/workouts/workout';

const RESTS = [30, 60, 90, 120, 180, 300];
const NO_REST = { value: 'off', label: 'Off##rest timer' };

/** Moves one item. Gives the same list at its ends. */
export function moveItem<T>(list: readonly T[], from: number, by: -1 | 1): T[] {
  const to = from + by;
  if (to < 0 || to >= list.length) return [...list];
  const next = [...list];
  [next[from], next[to]] = [next[to], next[from]];
  return next;
}

type Props = {
  exercise: WorkoutExercise;
  onRest: (seconds: number | null) => void;
  onMove: (by: -1 | 1) => void;
  onRemove: () => void;
};

/** What can be changed about an exercise in a workout or routine. */
export function ExerciseMenu({ exercise, onRest, onMove, onRemove }: Props) {
  const [asking, setAsking] = useState(false);
  const ticked = exercise.sets.some(({ done }) => done);
  const rests = [
    NO_REST,
    // Times are the same in every language.
    ...RESTS.map((seconds) => ({ value: String(seconds), label: formatClock(seconds) })),
  ];
  return (
    <View style={styles.menu}>
      <ChoiceGroup
        label={t('Rest after each set')}
        options={rests}
        selected={[exercise.restSeconds === null ? 'off' : String(exercise.restSeconds)]}
        onPress={(value) => onRest(value === 'off' ? null : Number(value))}
      />
      {asking ? (
        <Card kind="tinted">
          <FieldLabel>{t('Remove this exercise and its ticked sets?')}</FieldLabel>
          <Button title={t('Remove exercise')} onPress={onRemove} />
          <Button title={t('Keep it')} onPress={() => setAsking(false)} />
        </Card>
      ) : (
        <View style={styles.row}>
          <IconButton label={t('Move up')} icon="arrow-up" onPress={() => onMove(-1)} />
          <IconButton label={t('Move down')} icon="arrow-down" onPress={() => onMove(1)} />
          <View style={styles.wide}>
            <Button title={t('Remove exercise')} icon="trash-outline" onPress={() => (ticked ? setAsking(true) : onRemove())} />
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  menu: { gap: 12, paddingVertical: 8 },
  row: { flexDirection: 'row', gap: 8 },
  wide: { flex: 1 },
});
