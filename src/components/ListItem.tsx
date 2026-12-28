import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { FONT, RADIUS, useColors } from '@/theme/theme';

type Props = {
  title: string;
  /** Small text under the title. Empty parts are left out. */
  details?: (string | null)[];
  onPress: () => void;
  /** Shown at the end, such as a second button. */
  end?: ReactNode;
};

export function ListItem({ title, details = [], onPress, end }: Props) {
  const colors = useColors();
  const parts = details.filter((part) => part !== null);
  return (
    <View style={[styles.item, { backgroundColor: colors.card, borderColor: colors.hairline }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[title, ...parts].join(', ')}
        onPress={onPress}
        style={({ pressed }) => [styles.main, { opacity: pressed ? 0.6 : 1 }]}>
        <Text style={[styles.title, { color: colors.ink }]}>{title}</Text>
        {parts.length > 0 && (
          <Text style={[styles.details, { color: colors.inkMuted }]}>{parts.join(' · ')}</Text>
        )}
      </Pressable>
      {end}
    </View>
  );
}

const styles = StyleSheet.create({
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingRight: 8,
    borderWidth: 1,
    borderRadius: RADIUS.md,
  },
  main: { flex: 1, minHeight: 56, justifyContent: 'center', paddingHorizontal: 14, paddingVertical: 8 },
  title: { fontFamily: FONT.semibold, fontSize: 16 },
  details: { fontFamily: FONT.body, fontSize: 14 },
});
