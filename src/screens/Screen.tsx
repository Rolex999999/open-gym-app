import { BottomTabBarHeightContext } from 'expo-router/js-tabs';
import { useContext, useEffect, useRef, type ComponentRef, type ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { t } from '@/i18n';
import { FONT, useColors } from '@/theme/theme';

type Props = {
  title: string;
  /** Small line above the title. */
  eyebrow?: string;
  onBack?: () => void;
  /** Small buttons beside the title. */
  actions?: ReactNode;
  /** The page moves to its end whenever this changes, such as for a new message. */
  endKey?: string | number;
  children: ReactNode;
};

/** Above this, the title and the buttons no longer fit beside each other. */
const LARGE_TEXT = 1.3;

/** Scrolling page with a title, clear of the status bar, the tab bar and the keyboard. */
export function Screen({ title, eyebrow, onBack, actions, endKey, children }: Props) {
  const colors = useColors();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const goToEnd = useRef(false);
  useEffect(() => {
    if (endKey !== undefined) goToEnd.current = true;
  }, [endKey]);
  const { fontScale } = useWindowDimensions();
  const { top, bottom } = useSafeAreaInsets();
  // Undefined on pages outside the tabs. The tab bar height already includes the bottom inset.
  const tabBar = useContext(BottomTabBarHeightContext);

  return (
    <KeyboardAvoidingView
      behavior="padding"
      style={[styles.fill, { paddingTop: top, backgroundColor: colors.canvas }]}>
      <ScrollView
        testID="page"
        ref={scroll}
        // Only now is the new content part of the page.
        onContentSizeChange={() => {
          if (goToEnd.current) scroll.current?.scrollToEnd({ animated: true });
          goToEnd.current = false;
        }}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.content, { paddingBottom: (tabBar ?? bottom) + 24 }]}>
        {onBack && (
          <View style={styles.back}>
            <Button title={t('Back')} icon="chevron-back" onPress={onBack} />
          </View>
        )}
        <View style={styles.top}>
          <View testID="page-names" style={[styles.names, fontScale > LARGE_TEXT && styles.wholeLine]}>
          {eyebrow && <Text style={[styles.eyebrow, { color: colors.coral }]}>{eyebrow}</Text>}
          <Text accessibilityRole="header" style={[styles.title, { color: colors.ink }]}>
            {title}
          </Text>
          </View>
          {actions}
        </View>
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

export function BodyText({ children }: { children: ReactNode }) {
  const colors = useColors();
  return <Text style={[styles.body, { color: colors.ink }]}>{children}</Text>;
}

export function Heading({ children }: { children: ReactNode }) {
  const colors = useColors();
  return (
    <Text accessibilityRole="header" style={[styles.heading, { color: colors.ink }]}>
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  top: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  names: { flexGrow: 1, flexShrink: 1 },
  wholeLine: { minWidth: '100%' },
  back: { alignItems: 'flex-start' },
  content: { gap: 20, paddingHorizontal: 20, paddingTop: 20 },
  eyebrow: { fontFamily: FONT.mono, fontSize: 12 },
  title: { fontFamily: FONT.title, fontSize: 30 },
  heading: { fontFamily: FONT.bold, fontSize: 17 },
  body: { fontFamily: FONT.body, fontSize: 16 },
});
