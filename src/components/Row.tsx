import { StyleSheet, Text, View } from 'react-native';

import { FONT, useColors } from '@/theme/theme';

type Props = {
  label: string;
  value: string;
  /** Read aloud instead of the label and value. */
  spoken?: string;
};

/** A name and its value on one line, read aloud together. */
export function Row({ label, value, spoken = `${label} ${value}` }: Props) {
  const colors = useColors();
  return (
    <View accessible accessibilityLabel={spoken} style={styles.row}>
      <Text style={[styles.label, { color: colors.ink }]}>{label}</Text>
      <Text style={[styles.value, { color: colors.ink }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    // The two fonts have different heights.
    alignItems: 'baseline',
    justifyContent: 'space-between',
    columnGap: 16,
    paddingVertical: 4,
  },
  label: { fontFamily: FONT.medium, fontSize: 16 },
  value: { fontFamily: FONT.mono, fontSize: 16 },
});
