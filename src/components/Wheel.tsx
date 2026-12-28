import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { FONT, RADIUS, useColors } from '@/theme/theme';

/** The height of one value. */
export const ITEM = 48;
/** Shown above and below the chosen value. */
const AROUND = 2;

type Props<T> = {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
};

/** A list that turns under a fixed window. Large text needs a text field instead. */
export function Wheel<T extends string | number>({ label, options, value, onChange }: Props<T>) {
  const colors = useColors();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const index = Math.max(0, options.findIndex((option) => option.value === value));

  /** Where the finger turned it to, so the wheel is not pulled back while it moves. */
  const turnedTo = useRef<number | null>(null);
  const [stops, setStops] = useState(0);

  // When the value changed another way, such as February having fewer days, and after each stop.
  useEffect(() => {
    if (turnedTo.current === index) return;
    scroll.current?.scrollTo({ y: index * ITEM, animated: false });
  }, [index, options.length, stops]);

  const pick = (at: number) => {
    if (at !== index && at >= 0 && at < options.length) onChange(options[at].value);
  };
  const turn = (event: { nativeEvent: { contentOffset: { y: number } } }) => {
    const at = Math.round(event.nativeEvent.contentOffset.y / ITEM);
    const next = Math.min(options.length - 1, Math.max(0, at));
    turnedTo.current = next;
    pick(next);
  };
  const stopAt = (event: { nativeEvent: { contentOffset: { y: number } } }) => {
    turn(event);
    // The value may have been limited, such as to the smallest height.
    turnedTo.current = null;
    setStops((old) => old + 1);
  };

  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ text: options[index]?.label }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={({ nativeEvent }) => {
        turnedTo.current = null;
        pick(index + (nativeEvent.actionName === 'increment' ? 1 : -1));
      }}
      style={styles.wheel}>
      <View
        style={[styles.window, { backgroundColor: colors.cardTinted, borderColor: colors.inkMuted }]}
      />
      <ScrollView
        testID="wheel"
        ref={scroll}
        nestedScrollEnabled
        showsVerticalScrollIndicator={false}
        snapToInterval={ITEM}
        decelerationRate="fast"
        contentOffset={{ x: 0, y: index * ITEM }}
        contentContainerStyle={styles.content}
        scrollEventThrottle={32}
        // Also while it turns, since someone may already tap Continue.
        onScroll={turn}
        onMomentumScrollEnd={stopAt}
        // Letting go without a push has no momentum.
        onScrollEndDrag={(event) => {
          if (!event.nativeEvent.velocity?.y) stopAt(event);
        }}>
        {options.map((option, i) => (
          <Pressable key={option.value} onPress={() => {
              turnedTo.current = null;
              pick(i);
            }} style={styles.item}>
            <Text
              maxFontSizeMultiplier={1.3}
              numberOfLines={1}
              style={[
                styles.text,
                { color: i === index ? colors.ink : colors.inkMuted },
                i === index && styles.chosen,
              ]}>
              {option.label}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wheel: { flex: 1, height: ITEM * (AROUND * 2 + 1) },
  window: {
    position: 'absolute',
    top: ITEM * AROUND,
    left: 0,
    right: 0,
    height: ITEM,
    borderWidth: 1,
    borderRadius: RADIUS.md,
  },
  content: { paddingVertical: ITEM * AROUND },
  item: { height: ITEM, alignItems: 'center', justifyContent: 'center' },
  text: { fontFamily: FONT.medium, fontSize: 16 },
  chosen: { fontFamily: FONT.bold, fontSize: 18 },
});
