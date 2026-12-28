import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useColors } from '@/theme/theme';
import type { Point } from '@/weight/weight';

const HEIGHT = 140;
const DOT = 8;
const LINE = 2;

/** Only for the eyes: the page must say the same in words. Needs two points or more. */
export function LineChart({ points }: { points: readonly Point[] }) {
  const colors = useColors();
  const [width, setWidth] = useState(0);

  const values = points.map(({ kg }) => kg);
  const lowest = Math.min(...values);
  // At least 1 kg from bottom to top, so tiny changes do not look like big ones.
  const range = Math.max(Math.max(...values) - lowest, 1);
  const first = points[0].day;
  const days = Math.max(points[points.length - 1].day - first, 1);
  const toY = (kg: number) => DOT / 2 + (1 - (kg - lowest) / range) * (HEIGHT - DOT);
  const spots = points.map(({ day, kg }) => ({
    x: DOT / 2 + ((day - first) / days) * (width - DOT),
    y: toY(kg),
  }));

  return (
    <View
      testID="line-chart"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      style={[styles.plot, { borderColor: colors.hairline }]}>
      {width > 0 &&
        spots.slice(1).map((to, i) => {
          const from = spots[i];
          const length = Math.hypot(to.x - from.x, to.y - from.y);
          return (
            <View
              key={i}
              style={[
                styles.line,
                {
                  width: length,
                  // Lines turn around their middle.
                  left: (from.x + to.x - length) / 2,
                  top: (from.y + to.y - LINE) / 2,
                  backgroundColor: colors.coral,
                  transform: [{ rotate: `${Math.atan2(to.y - from.y, to.x - from.x)}rad` }],
                },
              ]}
            />
          );
        })}
      {width > 0 &&
        // Many dots would hide the line, so then only the newest gets one.
        spots.slice(spots.length > 20 ? -1 : 0).map(({ x, y }, i) => (
          <View
            key={i}
            style={[styles.dot, { left: x - DOT / 2, top: y - DOT / 2, backgroundColor: colors.coral }]}
          />
        ))}
    </View>
  );
}

const styles = StyleSheet.create({
  // Time runs from left to right in every language.
  plot: { direction: 'ltr', height: HEIGHT, borderBottomWidth: 1 },
  line: { position: 'absolute', height: LINE },
  dot: { position: 'absolute', width: DOT, height: DOT, borderRadius: DOT / 2 },
});
