import { Pressable, StyleSheet, Text, View } from 'react-native';

import { t } from '@/i18n';
import { FONT, RADIUS, useColors } from '@/theme/theme';

type Props<T> = {
  /** Read aloud with each choice. */
  label: string;
  options: readonly { value: T; label: string }[];
  selected: T;
  onChange: (value: T) => void;
};

/** A few short choices side by side. */
export function Segments<T extends string | number>({ label, options, selected, onChange }: Props<T>) {
  const colors = useColors();
  return (
    <View accessibilityRole="radiogroup" style={[styles.group, { backgroundColor: colors.cardTinted }]}>
      {options.map((option) => {
        const checked = option.value === selected;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityLabel={t(option.label)}
            accessibilityHint={label}
            accessibilityState={{ checked }}
            onPress={() => onChange(option.value)}
            style={[styles.option, checked && { backgroundColor: colors.ink }]}>
            <Text style={[styles.text, { color: checked ? colors.canvas : colors.ink }]}>
              {t(option.label)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { flexDirection: 'row', flexWrap: 'wrap', padding: 4, borderRadius: RADIUS.lg },
  option: {
    flexGrow: 1,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
    borderRadius: RADIUS.md,
  },
  text: { fontFamily: FONT.semibold, fontSize: 13, textAlign: 'center' },
});
