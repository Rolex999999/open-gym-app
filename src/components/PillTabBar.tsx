import { BottomTabBarHeightCallbackContext, type BottomTabBarProps } from 'expo-router/js-tabs';
import { useContext, useEffect, useState, type ReactNode } from 'react';
import { Keyboard, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { FONT, RADIUS, useColors } from '@/theme/theme';

/** This tab is a round button beside the others. */
export const ADD_TAB = 'add';
/** In dp. Most phones are at least 360 wide. */
const NARROW = 360;

/** Floats over the page. Screens leave room for it through the tab bar height it reports. */
type Props = BottomTabBarProps & {
  /** Floats over the bar, such as something that is running. */
  above?: ReactNode;
};

export function PillTabBar({ state, descriptors, emitter, navigateToTab, insets, above }: Props) {
  const colors = useColors();
  const { width } = useWindowDimensions();
  const reportHeight = useContext(BottomTabBarHeightCallbackContext);
  const [typing, setTyping] = useState(false);

  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setTyping(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setTyping(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  // "Progress" must fit on a narrow phone.
  const largest = width < NARROW ? 1 : 1.2;

  if (typing) return null;

  const tabs = state.routes.map((route, index) => {
    const { options } = descriptors[route.key];
    const selected = state.index === index;
    const isAdd = route.name === ADD_TAB;
    const color = selected || isAdd ? colors.onCoral : colors.onNavBar;

    const open = () => {
      const event = emitter.emit({
        type: 'tabPress',
        target: route.key,
        canPreventDefault: true,
      });
      if (!selected && !event.defaultPrevented) navigateToTab(route.key);
    };

    return {
      isAdd,
      button: (
        <Pressable
          key={route.key}
          accessibilityRole="tab"
          accessibilityLabel={options.title}
          accessibilityState={{ selected }}
          onPress={open}
          style={[
            isAdd ? styles.add : styles.tab,
            (selected || isAdd) && { backgroundColor: colors.coral },
          ]}>
          {options.tabBarIcon?.({ focused: selected, color, size: isAdd ? 32 : 22 })}
          {!isAdd && (
            <Text maxFontSizeMultiplier={largest} numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.7}
              style={[styles.label, { color }]}>
              {options.title}
            </Text>
          )}
        </Pressable>
      ),
    };
  });

  return (
    <View
      testID="tab-bar"
      pointerEvents="box-none"
      onLayout={(event) => reportHeight?.(event.nativeEvent.layout.height)}
      style={[styles.area, { paddingBottom: insets.bottom + 12 }]}>
      {above}
      <View style={styles.row}>
      <View
        accessibilityRole="tablist"
        style={[styles.bar, { backgroundColor: colors.navBar, borderColor: colors.hairline }]}>
        {tabs.filter(({ isAdd }) => !isAdd).map(({ button }) => button)}
      </View>
      {tabs.filter(({ isAdd }) => isAdd).map(({ button }) => button)}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  area: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    gap: 8,
    paddingHorizontal: 12,
    paddingTop: 8,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  add: {
    width: 62,
    height: 62,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RADIUS.full,
  },
  bar: { flex: 1, flexDirection: 'row', gap: 0, padding: 5, borderWidth: 1, borderRadius: RADIUS.full },
  tab: {
    flex: 1,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    borderRadius: RADIUS.full,
  },
  label: { fontFamily: FONT.semibold, fontSize: 11 },
});
