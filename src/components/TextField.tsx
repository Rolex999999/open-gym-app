import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { latinDigits } from '@/nutrition/units';
import { FONT, RADIUS, useColors } from '@/theme/theme';

import { ErrorText, FieldLabel, HelpText } from './FieldText';

type Props = Pick<TextInputProps, 'keyboardType' | 'maxLength' | 'multiline'> & {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  help?: string;
  error?: string;
  /** For exact names and codes: the keyboard changes and suggests nothing. */
  code?: boolean;
  /** Hides the text, and keeps it out of autofill and the keyboard's memory. */
  secret?: boolean;
};

const EXACT: TextInputProps = {
  autoCapitalize: 'none',
  autoCorrect: false,
  autoComplete: 'off',
  importantForAutofill: 'no',
  spellCheck: false,
};

export function TextField({ label, help, error, code = false, secret = false, ...input }: Props) {
  const colors = useColors();
  return (
    <View style={styles.field}>
      <FieldLabel>{label}</FieldLabel>
      {help && <HelpText>{help}</HelpText>}
      <TextInput
        accessibilityLabel={label}
        accessibilityHint={error ?? help}
        style={[styles.input, { color: colors.ink, backgroundColor: colors.card, borderColor: colors.inkMuted }]}
        {...((code || secret) && EXACT)}
        secureTextEntry={secret}
        {...input}
      />
      {error && <ErrorText>{error}</ErrorText>}
    </View>
  );
}

export function NumberField({ onChangeText, ...props }: Omit<Props, 'keyboardType'>) {
  return (
    <TextField
      keyboardType="decimal-pad"
      onChangeText={(text) => onChangeText(latinDigits(text))}
      {...props}
    />
  );
}

const styles = StyleSheet.create({
  field: { gap: 4 },
  input: {
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    fontFamily: FONT.medium,
    fontSize: 16,
  },
});
