import { useRef, useState, type ComponentRef } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { useColors } from '@/theme/theme';

/** The width of one step. */
export const TICK = 10;
const PART = 10;
/** Parts drawn on each side of the value. Enough for a wide screen and a fast finger. */
const AROUND = 8;
/** What one swipe with a screen reader changes. */
const BIG_STEP = 5;

type Props = {
  label: string;
  /** All in steps, such as tenths of a kilogram. */
  min: number;
  max: number;
  value: number;
  /** The value in words. */
  describe: (value: number) => string;
  onChange: (value: number) => void;
};

/** A ruler that slides under a fixed mark. Always from left to right, also in Arabic and Urdu. */
export function Ruler({ label, min, max, value, describe, onChange }: Props) {
  const colors = useColors();
  const [width, setWidth] = useState(0);
  /** Never changes, because Android would pull the ruler back under the finger. */
  const [start] = useState({ x: (value - min) * TICK, y: 0 });
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  /** Until then, only Android moves the ruler, while it is laid out. */
  const touched = useRef(false);
  const parts = Math.ceil((max - min) / PART);
  const middle = Math.floor((value - min) / PART);
  const limit = (next: number) => Math.min(max, Math.max(min, next));
  const slideTo = (next: number) =>
    scroll.current?.scrollTo({ x: (next - min) * TICK, animated: false });

  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ text: describe(value) }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={({ nativeEvent }) => {
        const next = limit(value + (nativeEvent.actionName === 'increment' ? BIG_STEP : -BIG_STEP));
        onChange(next);
        slideTo(next);
      }}
      onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
      style={styles.ruler}>
      <ScrollView
        testID="ruler"
        ref={scroll}
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={TICK}
        decelerationRate="normal"
        scrollEventThrottle={16}
        contentOffset={start}
        // Right-to-left phones start at the other end.
        onContentSizeChange={() => {
          if (!touched.current) slideTo(value);
        }}
        onScrollBeginDrag={() => {
          touched.current = true;
        }}
        onScroll={({ nativeEvent }) => {
          if (!touched.current) return;
          const next = limit(min + Math.round(nativeEvent.contentOffset.x / TICK));
          if (next !== value) onChange(next);
        }}>
        <View style={[styles.line, { width: (max - min) * TICK + width }]}>
          {Array.from({ length: AROUND * 2 + 1 }, (_, i) => middle - AROUND + i)
            .filter((part) => part >= 0 && part <= parts)
            .map((part) => (
              <Part
                key={part}
                left={width / 2 + part * PART * TICK}
                // The last tick is the start of a part that is not there.
                ticks={part === parts ? 1 : PART}
              />
            ))}
        </View>
      </ScrollView>
      <View pointerEvents="none" style={[styles.mark, { backgroundColor: colors.coral }]} />
    </View>
  );
}

function Part({ left, ticks }: { left: number; ticks: number }) {
  const colors = useColors();
  return (
    <View testID="part" style={[styles.part, { left }]}>
      {Array.from({ length: ticks }, (_, i) => (
        <View key={i} style={styles.step}>
          <View
            style={[
              i === 0 ? styles.long : i === PART / 2 ? styles.middle : styles.short,
              { backgroundColor: i === 0 ? colors.ink : colors.inkMuted },
            ]}
          />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  ruler: { height: 96, direction: 'ltr' },
  line: { height: 72, direction: 'ltr' },
  part: { position: 'absolute', bottom: 0, flexDirection: 'row', alignItems: 'flex-end' },
  // The tick is at the start of its step, exactly at its value.
  step: { width: TICK, alignItems: 'flex-start', justifyContent: 'flex-end' },
  long: { width: 2, height: 56, marginLeft: -1 },
  middle: { width: 2, height: 42, marginLeft: -1 },
  short: { width: 1, height: 30 },
  mark: { position: 'absolute', bottom: 24, left: '50%', width: 4, height: 72, marginLeft: -2, borderRadius: 2 },
});
