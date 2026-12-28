import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { RADIUS } from '@/theme/theme';

type Props = {
  /** How full the ring is, from 0 to 1. */
  share: number;
  size: number;
  width: number;
  color: string;
  track: string;
  /** Shown in the middle. */
  children?: ReactNode;
};

/** Only for the eyes: text next to it must say the same. */
export function Ring({ share, size, width, color, track, children }: Props) {
  const degrees = share * 360;
  const circle = { width: size, height: size, borderWidth: width, borderRadius: size / 2 };
  // Two colored sides of a round border make half a ring, starting at -45°. Each half of the
  // view shows only its own side, so turning a half ring in both fills any share.
  const arc = (end: number) => [
    styles.arc,
    circle,
    { borderTopColor: color, borderRightColor: color, transform: [{ rotate: `${end - 135}deg` }] },
  ];
  return (
    <View
      testID="bar"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.ring, { width: size, height: size }]}>
      <View style={[styles.layer, circle, { borderColor: track }]} />
      {degrees > 0 && (
        <View style={[styles.half, { left: size / 2, width: size / 2, height: size }]}>
          <View style={[arc(Math.min(degrees, 180)), { left: -size / 2 }]} />
        </View>
      )}
      {degrees > 180 && (
        // One more than half, or a thin line shows where the halves meet at the bottom.
        <View style={[styles.half, { left: 0, width: size / 2 + 1, height: size }]}>
          <View style={[arc(degrees), { left: 0 }]} />
        </View>
      )}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  // Fills clockwise everywhere.
  ring: { direction: 'ltr', alignItems: 'center', justifyContent: 'center', borderRadius: RADIUS.full },
  layer: { position: 'absolute' },
  half: { position: 'absolute', top: 0, overflow: 'hidden' },
  arc: { position: 'absolute', top: 0, borderColor: 'transparent' },
});
