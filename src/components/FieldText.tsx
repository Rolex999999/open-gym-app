import type { ReactNode } from 'react';
import { StyleSheet, Text } from 'react-native';

import { FONT, useColors } from '@/theme/theme';

export function FieldLabel({ children }: { children: ReactNode }) {
  const colors = useColors();
  return <Text style={[styles.label, { color: colors.ink }]}>{children}</Text>;
}

/** `live` text is read aloud when it appears. */
export function HelpText({ children, live = false }: { children: ReactNode; live?: boolean }) {
  const colors = useColors();
  return (
    <Text
      accessibilityLiveRegion={live ? 'polite' : 'none'}
      style={[styles.small, { color: colors.inkMuted }]}>
      {children}
    </Text>
  );
}

/** Read aloud when it appears. */
export function ErrorText({ children }: { children: ReactNode }) {
  const colors = useColors();
  return (
    <Text accessibilityLiveRegion="polite" style={[styles.error, { color: colors.error }]}>
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({
  label: { fontFamily: FONT.bold, fontSize: 16 },
  small: { fontFamily: FONT.body, fontSize: 14 },
  error: { fontFamily: FONT.semibold, fontSize: 14 },
});
