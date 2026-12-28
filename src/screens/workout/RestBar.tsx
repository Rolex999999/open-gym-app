import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { ProgressBar } from '@/components/ProgressBar';
import { useNow } from '@/hooks/useNow';
import { t } from '@/i18n';
import { FONT, RADIUS, useColors } from '@/theme/theme';
import { formatClock } from '@/workouts/format';
import { useWorkouts } from '@/workouts/WorkoutProvider';

const STEP = 15;
/** Keeps the sign before the number in right-to-left languages. */
const LTR = '\u200e';

export function RestBar() {
  const colors = useColors();
  const { bottom } = useSafeAreaInsets();
  const { rest, moveRest, endRest } = useWorkouts();
  const now = useNow(rest !== null, 250);
  if (!rest) return null;
  const left = Math.max(0, Math.min(rest.seconds, (rest.endsAt - now) / 1000));
  return (
    <View
      style={[
        styles.bar,
        { paddingBottom: bottom + 12, backgroundColor: colors.card, borderColor: colors.hairline },
      ]}>
      <ProgressBar share={left / rest.seconds} color={colors.coral} background={colors.cardTinted} />
      <View style={styles.row}>
        <Text
          accessibilityLabel={t('Rest {x}', { x: formatClock(Math.ceil(left)) })}
          maxFontSizeMultiplier={1.3}
          style={[styles.time, { color: colors.ink }]}>
          {formatClock(Math.ceil(left))}
        </Text>
        <Button title={`${LTR}−15`} label={t('15 seconds less')} onPress={() => moveRest(-STEP)} />
        <Button title={`${LTR}+15`} label={t('15 seconds more')} onPress={() => moveRest(STEP)} />
        <Button title={t('Skip##rest')} primary onPress={endRest} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 16,
    borderWidth: 1,
    borderTopLeftRadius: RADIUS.lg,
    borderTopRightRadius: RADIUS.lg,
  },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  time: { flexGrow: 1, fontFamily: FONT.title, fontSize: 30 },
});
