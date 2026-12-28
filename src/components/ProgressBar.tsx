import { StyleSheet, View } from 'react-native';

import { RADIUS } from '@/theme/theme';

type Props = { share: number; color: string; background: string };

/** Only for the eyes: text next to it must say the same. */
export function ProgressBar({ share, color, background }: Props) {
  return (
    <View
      testID="bar"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.bar, { backgroundColor: background }]}>
      <View style={[styles.filled, { width: `${share * 100}%`, backgroundColor: color }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { height: 8, overflow: 'hidden', borderRadius: RADIUS.full },
  filled: { height: '100%', borderRadius: RADIUS.full },
});
