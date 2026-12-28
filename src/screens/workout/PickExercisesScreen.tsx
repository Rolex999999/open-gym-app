import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { FlatList, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { HelpText } from '@/components/FieldText';
import { IconButton } from '@/components/IconButton';
import { MuscleBadge } from '@/components/MuscleMap';
import { TextField } from '@/components/TextField';
import { useGoBack } from '@/hooks/useGoBack';
import { t } from '@/i18n';
import { FONT, RADIUS, useColors } from '@/theme/theme';
import {
  EQUIPMENT,
  EQUIPMENT_NAMES,
  MUSCLE_NAMES,
  MUSCLES,
  searchExercises,
  type Equipment,
  type Exercise,
  type Muscle,
} from '@/workouts/exercises';
import { newExercise, useWorkouts } from '@/workouts/WorkoutProvider';

/** Used before, newest first, then all others by name. */
export function sortByUse(
  exercises: readonly Exercise[],
  workouts: readonly { exercises: readonly { exerciseId: string }[] }[],
): Exercise[] {
  const used = [...new Set(workouts.flatMap((w) => w.exercises.map(({ exerciseId }) => exerciseId)))];
  const place = new Map(used.map((id, i) => [id, i]));
  return [...exercises].sort(
    (a, b) =>
      (place.get(a.id) ?? Infinity) - (place.get(b.id) ?? Infinity) || a.name.localeCompare(b.name, 'en') || 0,
  );
}

export function PickExercisesScreen() {
  const colors = useColors();
  const router = useRouter();
  const goBack = useGoBack();
  const { top, bottom } = useSafeAreaInsets();
  /** `look` only shows them. */
  const { to } = useLocalSearchParams<{ to: 'run' | 'routine' | 'look' }>();
  const { exercises, workouts, addExercises, draft, setDraft } = useWorkouts();
  const [query, setQuery] = useState('');
  const [muscle, setMuscle] = useState<Muscle | null>(null);
  const [equipment, setEquipment] = useState<Equipment | null>(null);
  const [picked, setPicked] = useState<string[]>([]);

  const picking = to !== 'look';
  const found = searchExercises(sortByUse(exercises, workouts), { query, muscle, equipment });
  const about = (id: string) => router.push({ pathname: '/workout/exercise', params: { id } });
  const add = () => {
    if (to === 'run') addExercises(picked);
    else if (draft) setDraft({ ...draft, exercises: [...draft.exercises, ...picked.map(newExercise)] });
    goBack();
  };

  return (
    <KeyboardAvoidingView behavior="padding" style={[styles.fill, { paddingTop: top, backgroundColor: colors.canvas }]}>
      <View style={styles.top}>
        <IconButton label={t('Back')} icon="chevron-back" onPress={goBack} />
        <Text accessibilityRole="header" style={[styles.title, { color: colors.ink }]}>
          {picking ? t('Add exercises') : t('Exercises')}
        </Text>
        <IconButton
          label={t('Create your own exercise')}
          icon="create-outline"
          onPress={() => router.push('/workout/own-exercise')}
        />
      </View>
      <View style={styles.search}>
        <TextField label={t('Search exercises')} value={query} onChangeText={setQuery} />
      </View>
      <Chips options={MUSCLES} names={MUSCLE_NAMES} selected={muscle} onChange={setMuscle} all={t('All muscles')} />
      <Chips
        options={EQUIPMENT}
        names={EQUIPMENT_NAMES}
        selected={equipment}
        onChange={setEquipment}
        all={t('All equipment')}
      />
      <FlatList
        data={found}
        keyExtractor={({ id }) => id}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        initialNumToRender={10}
        contentContainerStyle={[styles.list, { paddingBottom: bottom + 24 }]}
        ListEmptyComponent={<HelpText live>{t('Nothing found. Try fewer words, or create your own exercise.')}</HelpText>}
        renderItem={({ item }) => {
          const place = picked.indexOf(item.id);
          const chosen = place >= 0;
          return (
            <View
              style={[
                styles.item,
                chosen
                  ? { backgroundColor: colors.coralSoft, borderColor: colors.coral }
                  : { backgroundColor: colors.card, borderColor: colors.hairline },
              ]}>
              <Pressable
                accessibilityRole={picking ? 'checkbox' : 'button'}
                accessibilityLabel={`${item.name}, ${t(MUSCLE_NAMES[item.muscle])}`}
                accessibilityState={picking ? { checked: chosen } : undefined}
                onPress={() => {
                  if (!picking) about(item.id);
                  else setPicked(chosen ? picked.filter((id) => id !== item.id) : [...picked, item.id]);
                }}
                style={styles.main}>
                <MuscleBadge exercise={item} />
                <View style={styles.fill}>
                  <Text style={[styles.name, { color: chosen ? colors.onCoralSoft : colors.ink }]}>{item.name}</Text>
                  <Text style={[styles.muscle, { color: colors.inkMuted }]}>{t(MUSCLE_NAMES[item.muscle])}</Text>
                </View>
                {chosen && (
                  <View style={[styles.place, { backgroundColor: colors.coral }]}>
                    <Text maxFontSizeMultiplier={1.2} style={[styles.placeText, { color: colors.onCoral }]}>
                      {place + 1}
                    </Text>
                  </View>
                )}
              </Pressable>
              {picking && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('About {exercise}', { exercise: item.name })}
                  onPress={() => about(item.id)}
                  style={styles.info}>
                  <Ionicons name="information-circle-outline" size={24} color={colors.inkMuted} />
                </Pressable>
              )}
            </View>
          );
        }}
      />
      {picked.length > 0 && (
        <View style={[styles.add, { paddingBottom: bottom + 12, borderColor: colors.hairline }]}>
          <Button title={t('Add {n} exercises', { n: picked.length })} primary onPress={add} />
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

type ChipsProps<T extends string> = {
  options: readonly T[];
  names: Record<T, string>;
  selected: T | null;
  onChange: (value: T | null) => void;
  all: string;
};

function Chips<T extends string>({ options, names, selected, onChange, all }: ChipsProps<T>) {
  const colors = useColors();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      style={styles.chips}
      contentContainerStyle={styles.chipRow}>
      {[null, ...options].map((option) => {
        const checked = option === selected;
        const name = option === null ? all : t(names[option]);
        return (
          <Pressable
            key={option ?? 'all'}
            accessibilityRole="radio"
            accessibilityLabel={name}
            accessibilityState={{ checked }}
            onPress={() => onChange(checked ? null : option)}
            style={[
              styles.chip,
              checked
                ? { backgroundColor: colors.ink, borderColor: colors.ink }
                : { backgroundColor: colors.card, borderColor: colors.hairline },
            ]}>
            <Text style={[styles.chipText, { color: checked ? colors.canvas : colors.ink }]}>{name}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 10 },
  title: { flex: 1, fontFamily: FONT.title, fontSize: 24 },
  search: { paddingHorizontal: 16, paddingBottom: 8 },
  chips: { flexGrow: 0, flexShrink: 0 },
  chipRow: { gap: 8, paddingHorizontal: 16, paddingBottom: 8 },
  chip: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 16, borderWidth: 1, borderRadius: RADIUS.full },
  chipText: { fontFamily: FONT.semibold, fontSize: 14 },
  list: { gap: 8, paddingHorizontal: 16, paddingTop: 4 },
  item: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: RADIUS.lg },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 8 },
  name: { fontFamily: FONT.semibold, fontSize: 16 },
  muscle: { fontFamily: FONT.body, fontSize: 14 },
  place: { minWidth: 28, height: 28, alignItems: 'center', justifyContent: 'center', borderRadius: RADIUS.full },
  placeText: { fontFamily: FONT.bold, fontSize: 14 },
  info: { width: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  add: { paddingHorizontal: 16, paddingTop: 12, borderTopWidth: 1 },
});
