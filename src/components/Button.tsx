import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';

import { FONT, RADIUS, useColors } from '@/theme/theme';

import { forDirection } from './direction';

type Props = {
  title: string;
  /** Read aloud instead of the title, when the title alone is unclear. */
  label?: string;
  onPress: () => void;
  primary?: boolean;
  disabled?: boolean;
  icon?: ComponentProps<typeof Ionicons>['name'];
};

export function Button({ title, label = title, onPress, primary = false, disabled = false, icon }: Props) {
  const colors = useColors();
  const color = primary ? colors.canvas : colors.ink;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        { opacity: disabled ? 0.5 : pressed ? 0.7 : 1 },
        primary
          ? { backgroundColor: colors.ink, borderColor: colors.ink }
          : { backgroundColor: colors.card, borderColor: colors.inkMuted },
      ]}>
      {icon && <Ionicons name={forDirection(icon)} size={20} color={color} />}
      <Text style={[styles.text, { color }]}>{title}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderWidth: 1,
    borderRadius: RADIUS.full,
  },
  text: { flexShrink: 1, fontFamily: FONT.semibold, fontSize: 15, textAlign: 'center' },
});
