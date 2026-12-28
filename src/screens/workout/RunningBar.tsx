import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text } from 'react-native';

import { forDirection } from '@/components/direction';
import { useNow } from '@/hooks/useNow';
import { t } from '@/i18n';
import { FONT, RADIUS, useColors } from '@/theme/theme';
import { formatClock, titleOf } from '@/workouts/format';
import { useWorkouts } from '@/workouts/WorkoutProvider';

/** Leads back to the running workout from every tab. */
export function RunningBar() {
  const colors = useColors();
  const router = useRouter();
  const { running, rest } = useWorkouts();
  const now = useNow(running !== null);
  if (!running) return null;
  const time = formatClock((now - running.startedAt) / 1000);
  const left = rest && rest.endsAt > now ? Math.ceil((rest.endsAt - now) / 1000) : null;
  const title = left === null ? titleOf(running) : t('Rest {x}', { x: formatClock(left) });
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('Open your workout')}
      accessibilityValue={{ text: title }}
      onPress={() => router.push('/workout/run')}
      style={({ pressed }) => [
        styles.bar,
        { opacity: pressed ? 0.8 : 1, backgroundColor: colors.coralSoft, borderColor: colors.coral },
      ]}>
      <Ionicons name="barbell" size={20} color={colors.onCoralSoft} />
      <Text numberOfLines={1} maxFontSizeMultiplier={1.4} style={[styles.title, { color: colors.onCoralSoft }]}>
        {title}
      </Text>
      <Text maxFontSizeMultiplier={1.4} style={[styles.time, { color: colors.onCoralSoft }]}>{time}</Text>
      <Ionicons name={forDirection('chevron-forward')} size={20} color={colors.onCoralSoft} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderRadius: RADIUS.full,
  },
  title: { flex: 1, fontFamily: FONT.semibold, fontSize: 15 },
  time: { fontFamily: FONT.mono, fontSize: 15 },
});
