import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { t } from '@/i18n';
import { FONT, RADIUS, useColors } from '@/theme/theme';

import { ErrorText, FieldLabel, HelpText } from './FieldText';

type Option<T> = { value: T; label: string };
type Props<T> = {
  label: string;
  options: readonly Option<T>[];
  selected: readonly T[];
  onPress: (value: T) => void;
  /** Lets people pick more than one. */
  multiple?: boolean;
  help?: string;
  error?: string;
};

export function ChoiceGroup<T extends string>({
  label,
  options,
  selected,
  onPress,
  multiple = false,
  help,
  error,
}: Props<T>) {
  const colors = useColors();
  return (
    <View style={styles.group}>
      <FieldLabel>{label}</FieldLabel>
      {help && <HelpText>{help}</HelpText>}
      <View
        accessibilityRole={multiple ? undefined : 'radiogroup'}
        style={[styles.options, { backgroundColor: colors.card, borderColor: colors.hairline }]}>
        {options.map((option) => {
          const checked = selected.includes(option.value);
          return (
            <Pressable
              key={option.value}
              accessibilityRole={multiple ? 'checkbox' : 'radio'}
              accessibilityLabel={t(option.label)}
              accessibilityHint={label}
              accessibilityState={{ checked }}
              onPress={() => onPress(option.value)}
              style={styles.option}>
              <Ionicons
                name={
                  multiple
                    ? checked
                      ? 'checkbox'
                      : 'square-outline'
                    : checked
                      ? 'radio-button-on'
                      : 'radio-button-off'
                }
                size={24}
                color={checked ? colors.coral : colors.inkMuted}
              />
              <Text style={[styles.optionText, { color: colors.ink }]}>{t(option.label)}</Text>
            </Pressable>
          );
        })}
      </View>
      {error && <ErrorText>{error}</ErrorText>}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: 4 },
  option: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 4 },
  options: { paddingHorizontal: 14, paddingVertical: 4, borderWidth: 1, borderRadius: RADIUS.lg },
  optionText: { flex: 1, fontFamily: FONT.medium, fontSize: 16 },
});
