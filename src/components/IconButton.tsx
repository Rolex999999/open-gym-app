import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import { RADIUS, useColors } from '@/theme/theme';

import { forDirection } from './direction';

type Props = {
  /** Read aloud, since the icon has no text. */
  label: string;
  icon: ComponentProps<typeof Ionicons>['name'];
  disabled?: boolean;
  onPress: () => void;
};

export function IconButton({ label, icon, disabled = false, onPress }: Props) {
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        { opacity: disabled ? 0.4 : pressed ? 0.6 : 1, backgroundColor: colors.card, borderColor: colors.hairline },
      ]}>
      <Ionicons name={forDirection(icon)} size={22} color={colors.ink} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: RADIUS.full,
  },
});
