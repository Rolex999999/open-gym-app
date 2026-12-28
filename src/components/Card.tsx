import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { RADIUS, useColors } from '@/theme/theme';

type Props = { kind?: 'plain' | 'tinted' | 'coral'; children: ReactNode };

export function Card({ kind = 'plain', children }: Props) {
  const colors = useColors();
  return (
    <View
      style={[
        styles.card,
        kind === 'plain' && { backgroundColor: colors.card, borderColor: colors.hairline },
        kind === 'tinted' && { backgroundColor: colors.cardTinted, borderColor: colors.hairline },
        kind === 'coral' && [styles.coral, { backgroundColor: colors.coral, borderColor: colors.coral }],
      ]}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 16, gap: 8, borderWidth: 1, borderRadius: RADIUS.lg },
  coral: { padding: 24, gap: 12, borderRadius: RADIUS.xl },
});
