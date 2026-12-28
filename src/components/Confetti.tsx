import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, useWindowDimensions, View } from 'react-native';

import { useColors } from '@/theme/theme';

const PIECES = 44;
const DURATION_MS = 4200;
const GOLD = '#E0A526';

/** A number from 0 to 1 that looks random, but is the same on every drawing. */
const scatter = (i: number, salt: number) => {
  const x = Math.sin((i + 1) * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

/** Falls once over the whole page. Nothing when animations are turned off. */
export function Confetti() {
  const colors = useColors();
  const { width, height } = useWindowDimensions();
  const [fall] = useState(() => new Animated.Value(0));
  const [moving, setMoving] = useState(false);

  useEffect(() => {
    let current = true;
    const animation = Animated.timing(fall, {
      toValue: 1,
      duration: DURATION_MS,
      easing: Easing.linear,
      useNativeDriver: true,
    });
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => true)
      .then((still) => {
        if (!current || still) return;
        setMoving(true);
        animation.start(() => current && setMoving(false));
      })
      .catch(() => {});
    return () => {
      current = false;
      animation.stop();
    };
  }, [fall]);

  if (!moving) return null;
  const tones = [colors.coral, GOLD, colors.onCoralSoft, colors.inkMuted];

  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={StyleSheet.absoluteFill}>
      {Array.from({ length: PIECES }, (_, i) => {
        const start = scatter(i, 1) * 0.4;
        const when = {
          inputRange: [start, start + 0.45 + scatter(i, 2) * 0.15],
          extrapolate: 'clamp' as const,
        };
        const drift = (scatter(i, 5) - 0.5) * 140;
        const turn = `${Math.round((scatter(i, 6) - 0.5) * 1400)}deg`;
        const size = 7 + scatter(i, 3) * 6;
        return (
          <Animated.View
            key={i}
            style={[
              styles.piece,
              {
                left: scatter(i, 4) * width,
                width: size,
                height: i % 3 === 0 ? size : size * 1.7,
                borderRadius: i % 3 === 0 ? size : 2,
                backgroundColor: tones[i % tones.length],
                transform: [
                  { translateY: fall.interpolate({ ...when, outputRange: [-40, height + 40] }) },
                  { translateX: fall.interpolate({ ...when, outputRange: [0, drift] }) },
                  { rotate: fall.interpolate({ ...when, outputRange: ['0deg', turn] }) },
                ],
              },
            ]}
          />
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  piece: { position: 'absolute', top: 0 },
});
