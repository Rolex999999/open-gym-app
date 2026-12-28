import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text } from 'react-native';

import { useLoggedDates } from '@/diary/DiaryProvider';
import { countStreak } from '@/diary/week';
import { t } from '@/i18n';
import { FONT, RADIUS, useColors } from '@/theme/theme';

export function StreakButton({ today }: { today: string }) {
  const router = useRouter();
  const colors = useColors();
  const logged = useLoggedDates();
  if (!logged) return null;
  const streak = countStreak(logged, today);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('{n}-day streak', { n: streak })}
      onPress={() => router.navigate('/progress')}
      style={({ pressed }) => [
        styles.button,
        { opacity: pressed ? 0.6 : 1, backgroundColor: colors.coralSoft },
      ]}>
      <Ionicons name="flame" size={20} color={colors.onCoralSoft} />
      <Text style={[styles.text, { color: colors.onCoralSoft }]}>{streak}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minWidth: 48,
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 12,
    borderRadius: RADIUS.full,
  },
  text: { fontFamily: FONT.bold, fontSize: 16 },
});
