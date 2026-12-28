import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, Text, View } from 'react-native';

import { shortDay } from '@/diary/dates';
import { FONT, useColors } from '@/theme/theme';

/** `value` is null without data. */
export type ChartDay = { date: string; value: number | null; ticked: boolean };
type Props = {
  days: readonly ChartDay[];
  target: number | null;
  /** The name under a bar. */
  nameOf?: (date: string) => string;
  barId?: string;
};

/** Names under the bars no longer fit above this text size. */
export const LARGEST_CHART_TEXT = 1.3;

/** Only for the eyes: the page must say the same in words. */
export function WeekChart({ days, target, nameOf = shortDay, barId = 'week-bar' }: Props) {
  const colors = useColors();
  const highest = Math.max(target ?? 0, ...days.map(({ value }) => value ?? 0), 1);
  const percent = (value: number) => `${(value / highest) * 100}%` as const;

  return (
    <View
      testID="week-chart"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={styles.chart}>
      <View style={styles.reached}>
        {days.map(({ date, ticked }) => (
          <View key={date} style={styles.column}>
            {ticked && (
              <Ionicons name="checkmark" size={16} color={colors.ink} />
            )}
          </View>
        ))}
      </View>
      <View style={[styles.plot, { borderColor: colors.hairline }]}>
        {days.map(({ date, value }) => (
          <View key={date} style={styles.column}>
            <View
              testID={barId}
              style={[styles.bar, { height: percent(value ?? 0), backgroundColor: colors.coral }]}
            />
          </View>
        ))}
        {target !== null && (
          <View
            style={[styles.target, { bottom: percent(target), borderColor: colors.inkMuted }]}
          />
        )}
      </View>
      <View style={styles.names}>
        {days.map(({ date }) => (
          <Text key={date} numberOfLines={1} style={[styles.name, { color: colors.inkMuted }]}>
            {nameOf(date)}
          </Text>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // Time runs from left to right in every language.
  chart: { direction: 'ltr' },
  reached: { flexDirection: 'row', height: 20 },
  plot: { flexDirection: 'row', height: 160, borderBottomWidth: 1 },
  column: { flex: 1, alignItems: 'center', justifyContent: 'flex-end' },
  bar: { width: 20, borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  target: { position: 'absolute', left: 0, right: 0, borderTopWidth: 1 },
  names: { flexDirection: 'row', paddingTop: 6 },
  name: { flex: 1, textAlign: 'center', fontFamily: FONT.medium, fontSize: 12 },
});
