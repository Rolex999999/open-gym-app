import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { FONT, RADIUS, useColors } from '@/theme/theme';

type Props = {
  title: string;
  note?: string;
  icon?: ComponentProps<typeof Ionicons>['name'];
  chosen: boolean;
  /** One of several that can be chosen together. */
  multiple?: boolean;
  onPress: () => void;
};

/** One answer to a question, easy to hit with a thumb. */
export function ChoiceCard({ title, note, icon, chosen, multiple = false, onPress }: Props) {
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole={multiple ? 'checkbox' : 'radio'}
      accessibilityLabel={[title, note].filter(Boolean).join(', ')}
      accessibilityState={{ checked: chosen }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        {
          opacity: pressed ? 0.7 : 1,
          backgroundColor: colors.card,
          borderColor: chosen ? colors.coral : colors.hairline,
        },
      ]}>
      {icon && (
        <View style={[styles.icon, { backgroundColor: colors.cardTinted }]}>
          <Ionicons name={icon} size={22} color={colors.ink} />
        </View>
      )}
      <View style={styles.words}>
        <Text style={[styles.title, { color: colors.ink }]}>{title}</Text>
        {note && <Text style={[styles.note, { color: colors.inkMuted }]}>{note}</Text>}
      </View>
      <Ionicons
        name={
          multiple
            ? chosen
              ? 'checkbox'
              : 'square-outline'
            : chosen
              ? 'radio-button-on'
              : 'radio-button-off'
        }
        size={24}
        color={chosen ? colors.coral : colors.inkMuted}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderWidth: 2,
    borderRadius: RADIUS.lg,
  },
  icon: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RADIUS.full,
  },
  words: { flex: 1, gap: 2 },
  title: { fontFamily: FONT.semibold, fontSize: 16 },
  note: { fontFamily: FONT.body, fontSize: 14 },
});
