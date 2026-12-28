import Ionicons from '@expo/vector-icons/Ionicons';
import { useRef, useState, type ComponentRef, type Ref } from 'react';
import { AccessibilityInfo, Animated, Pressable, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';

import { Button } from '@/components/Button';
import { t } from '@/i18n';
import { latinDigits, type Units } from '@/nutrition/units';
import { FONT, RADIUS, useColors } from '@/theme/theme';
import type { Exercise } from '@/workouts/exercises';
import { describeSet, fieldName, readField, SET_TYPE_NAMES, showField, typedClock, type Field } from '@/workouts/format';
import { fieldsOf, LIMITS, SET_TYPES, type SetType, type WorkoutSet } from '@/workouts/workout';

const MARKS: Record<Exclude<SetType, 'normal'>, string> = {
  warmup: 'W##warm-up set',
  drop: 'D##drop set',
  failure: 'F##until failure',
};

type Props = {
  exercise: Exercise;
  set: WorkoutSet;
  /** Counts from 1, without warm-ups. */
  number: number;
  previous: WorkoutSet | null;
  units: Units;
  onChange: (change: Partial<WorkoutSet>) => void;
  /** False when there is nothing to count yet. */
  onTick: () => boolean;
  onRemove: () => void;
};

/** One set: its kind, last time, the numbers and a tick. */
export function SetRow({ exercise, set, number, previous, units, onChange, onTick, onRemove }: Props) {
  const colors = useColors();
  const { fontScale } = useWindowDimensions();
  const [open, setOpen] = useState(false);
  const [missing, setMissing] = useState(false);
  const [size] = useState(() => new Animated.Value(1));
  const inputs = useRef<(ComponentRef<typeof TextInput> | null)[]>([]);
  const fields = fieldsOf(exercise.kind);
  const mark = set.type === 'normal' ? String(number) : t(MARKS[set.type]);
  const before = previous && describeSet(previous, exercise.kind, units);
  const color = set.done ? colors.onCoralSoft : colors.ink;

  const tick = () => {
    const ok = onTick();
    setMissing(!ok);
    if (!ok) AccessibilityInfo.announceForAccessibility(t('Check the fields above.'));
    if (!ok || set.done) return;
    size.setValue(0.7);
    Animated.spring(size, { toValue: 1, friction: 4, tension: 160, useNativeDriver: true }).start();
  };

  return (
    <View style={[styles.set, set.done && { backgroundColor: colors.coralSoft }]}>
      <View style={[styles.row, fontScale > 1.3 && styles.wrap]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('Set {x}, {type}', { x: number, type: t(SET_TYPE_NAMES[set.type]) })}
          accessibilityState={{ expanded: open }}
          onPress={() => setOpen(!open)}
          style={styles.mark}>
          <Text style={[styles.markText, { color: set.type === 'normal' ? color : colors.coral }]}>{mark}</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={before ? t('Last time {set}. Use it.', { set: before }) : t('No last time')}
          disabled={!previous || set.done}
          onPress={() => {
            if (!previous) return;
            const { kg, reps, seconds, meters } = previous;
            onChange({ kg, reps, seconds, meters });
          }}
          style={styles.previous}>
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={[styles.small, { color: colors.inkMuted }]}>
            {before ?? '–'}
          </Text>
        </Pressable>
        {fields.map((field, i) => (
          <NumberCell
            key={field}
            ref={(input) => {
              inputs.current[i] = input;
            }}
            onNext={i < fields.length - 1 ? () => inputs.current[i + 1]?.focus() : null}
            field={field}
            label={t('{field}, set {x}', { field: fieldName(field, units), x: number })}
            value={set[field]}
            hint={previous?.[field] ?? null}
            units={units}
            wrong={missing && set[field] === null}
            onChange={(value) => {
              setMissing(false);
              onChange({ [field]: value });
            }}
          />
        ))}
        <Pressable
          accessibilityRole="checkbox"
          accessibilityLabel={t('Set {x} done', { x: number })}
          accessibilityState={{ checked: set.done }}
          onPress={tick}
          style={styles.tick}>
          <Animated.View
            style={[
              styles.check,
              { transform: [{ scale: size }] },
              set.done
                ? { backgroundColor: colors.coral, borderColor: colors.coral }
                : { backgroundColor: colors.card, borderColor: colors.inkMuted },
            ]}>
            <Ionicons name="checkmark" size={22} color={set.done ? colors.onCoral : colors.inkMuted} />
          </Animated.View>
        </Pressable>
      </View>
      {open && (
        <View style={styles.types}>
          {SET_TYPES.map((type) => (
            <Pressable
              key={type}
              accessibilityRole="radio"
              accessibilityLabel={t(SET_TYPE_NAMES[type])}
              accessibilityState={{ checked: set.type === type }}
              onPress={() => {
                onChange({ type });
                setOpen(false);
              }}
              style={[
                styles.chip,
                { borderColor: colors.inkMuted, backgroundColor: set.type === type ? colors.ink : colors.card },
              ]}>
              <Text style={[styles.chipText, { color: set.type === type ? colors.canvas : colors.ink }]}>
                {t(SET_TYPE_NAMES[type])}
              </Text>
            </Pressable>
          ))}
          <Button title={t('Remove set')} icon="trash-outline" onPress={onRemove} />
        </View>
      )}
    </View>
  );
}

const MOST: Record<Field, number> = {
  kg: LIMITS.kg,
  reps: LIMITS.reps,
  seconds: LIMITS.seconds,
  meters: LIMITS.meters,
};

type CellProps = {
  ref: Ref<ComponentRef<typeof TextInput>>;
  /** Null in the last field of a set, where the keyboard closes. */
  onNext: (() => void) | null;
  field: Field;
  label: string;
  value: number | null;
  /** From last time, shown lightly in an empty field. */
  hint: number | null;
  units: Units;
  wrong: boolean;
  onChange: (value: number | null) => void;
};

function NumberCell({ ref, onNext, field, label, value, hint, units, wrong, onChange }: CellProps) {
  const colors = useColors();
  const [typed, setTyped] = useState('');
  // What was typed stays as it is, such as "82.", until the number changes from outside.
  const isTyped = typed !== '' && readField(field, typed, units) === value;
  const shown = isTyped ? typed : showField(field, value, units);
  return (
    <TextInput
      ref={ref}
      accessibilityLabel={label}
      keyboardType={field === 'kg' || field === 'meters' ? 'decimal-pad' : 'number-pad'}
      value={shown}
      placeholder={showField(field, hint, units) || '0'}
      placeholderTextColor={colors.inkMuted}
      selectTextOnFocus
      returnKeyType={onNext ? 'next' : 'done'}
      submitBehavior={onNext ? 'submit' : 'blurAndSubmit'}
      onSubmitEditing={() => onNext?.()}
      onBlur={() => setTyped('')}
      maxFontSizeMultiplier={1.3}
      onChangeText={(text) => {
        const next = latinDigits(text);
        const number = readField(field, next, units);
        if (number === null && next.trim() !== '' && field !== 'seconds') return;
        if (number !== null && number > MOST[field]) return;
        setTyped(field === 'seconds' && number !== null ? typedClock(next) : next);
        onChange(number);
      }}
      style={[
        styles.cell,
        { color: colors.ink, backgroundColor: colors.card, borderColor: wrong ? colors.error : colors.hairline },
        wrong && styles.wrong,
      ]}
    />
  );
}

/** Shared with the names above the sets. On narrow phones the middle ones get smaller. */
export const COLUMNS = {
  mark: { width: 36 },
  previous: { flexGrow: 1, flexShrink: 1, flexBasis: 60, minWidth: 40 },
  field: { flexGrow: 0, flexShrink: 1, flexBasis: 68, minWidth: 50 },
  tick: { width: 48 },
} as const;

const styles = StyleSheet.create({
  set: { borderRadius: RADIUS.md, paddingVertical: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  wrap: { flexWrap: 'wrap' },
  mark: { ...COLUMNS.mark, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  markText: { fontFamily: FONT.bold, fontSize: 16 },
  previous: { ...COLUMNS.previous, minHeight: 48, justifyContent: 'center' },
  small: { fontFamily: FONT.medium, fontSize: 13 },
  cell: {
    ...COLUMNS.field,
    minHeight: 44,
    paddingHorizontal: 1,
    paddingVertical: 4,
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    textAlign: 'center',
    fontFamily: FONT.mono,
    fontSize: 16,
  },
  wrong: { borderWidth: 2 },
  tick: { ...COLUMNS.tick, height: 48, alignItems: 'center', justifyContent: 'center' },
  check: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderRadius: RADIUS.sm },
  types: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, padding: 8 },
  chip: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 14, borderWidth: 1, borderRadius: RADIUS.full },
  chipText: { fontFamily: FONT.semibold, fontSize: 14 },
});
