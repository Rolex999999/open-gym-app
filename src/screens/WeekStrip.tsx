import { Pressable, StyleSheet, Text, View } from 'react-native';

import { IconButton } from '@/components/IconButton';
import { addDays, formatDate, nameWeek, shortDay, weeksBefore } from '@/diary/dates';
import { useDays } from '@/diary/DiaryProvider';
import { addUpDay, dayState, type DayState } from '@/diary/week';
import { t } from '@/i18n';
import { weekEnding } from '@/steps/days';
import { FONT, RADIUS, useColors } from '@/theme/theme';

const IN_WORDS: Record<DayState, string> = {
  empty: 'Nothing logged',
  logged: 'Food logged',
  close: 'Close to your calorie target',
};

type Props = {
  /** The day the page shows. */
  date: string;
  today: string;
  target: number | null;
  onChange: (date: string) => void;
};

/** Seven days, the last seven at first, with a circle for each. A tap shows that day. */
export function WeekStrip({ date: shown, today, target, onChange }: Props) {
  const colors = useColors();
  const weeksBack = weeksBefore(shown, today);
  const week = weekEnding(addDays(today, -7 * weeksBack));
  const days = useDays(week[0], week[6]);

  return (
    <View style={styles.strip}>
      <View style={styles.weeks}>
        <IconButton
          label={t('Previous week')}
          icon="chevron-back"
          onPress={() => onChange(addDays(shown, -7))}
        />
        <Text style={[styles.weekName, { color: colors.ink }]}>{nameWeek(weeksBack)}</Text>
        <IconButton
          label={t('Next week')}
          icon="chevron-forward"
          disabled={weeksBack === 0}
          onPress={() => onChange(addDays(shown, 7))}
        />
      </View>
      <View style={styles.week}>
      {week.map((date) => {
        const day = days?.get(date);
        const state = dayState(day?.entries.length ? addUpDay(day).calories.value : null, target);
        const close = state === 'close';
        return (
          <Pressable
            key={date}
            accessibilityRole="button"
            accessibilityLabel={`${formatDate(date, today)}, ${t(IN_WORDS[state])}`}
            accessibilityState={{ selected: date === shown }}
            onPress={() => onChange(date)}
            style={[
              styles.day,
              date === shown && { backgroundColor: colors.card, borderColor: colors.hairline },
            ]}>
            <Text
              maxFontSizeMultiplier={1.2}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.7}
              style={[styles.name, { color: colors.inkMuted }]}>
              {shortDay(date)}
            </Text>
            <View
              testID="circle"
              style={[
                styles.circle,
                state === 'empty' && styles.dashed,
                { borderColor: close ? colors.coral : colors.inkMuted },
                close && { backgroundColor: colors.coral },
              ]}>
              <Text
                maxFontSizeMultiplier={1.2}
                style={[styles.number, { color: close ? colors.onCoral : colors.ink }]}>
                {Number(date.slice(8))}
              </Text>
            </View>
          </Pressable>
        );
      })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  strip: { gap: 8 },
  weeks: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  weekName: { flex: 1, textAlign: 'center', fontFamily: FONT.semibold, fontSize: 14 },
  week: { flexDirection: 'row' },
  day: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: 'transparent',
    borderRadius: RADIUS.md,
  },
  name: { fontFamily: FONT.medium, fontSize: 12 },
  circle: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    // Set here too, because Android keeps the dashes when a day fills in.
    borderStyle: 'solid',
    borderWidth: 2,
    borderRadius: RADIUS.full,
  },
  dashed: { borderStyle: 'dashed', borderWidth: 1 },
  number: { fontFamily: FONT.semibold, fontSize: 14 },
});
