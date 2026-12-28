import type { ReactNode } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { HelpText } from '@/components/FieldText';
import { IconButton } from '@/components/IconButton';
import { ProgressBar } from '@/components/ProgressBar';
import { t } from '@/i18n';
import { FONT, useColors } from '@/theme/theme';

type Props = {
  title: string;
  help?: string;
  /** From 0 to 1. Left out on pages that are not part of the questions. */
  progress?: number;
  onBack?: () => void;
  next?: { title: string; disabled?: boolean; onPress: () => void };
  children: ReactNode;
};

/** One question: progress at the top, the answer in the middle, and a button that never moves. */
export function StartPage({ title, help, progress, onBack, next, children }: Props) {
  const colors = useColors();
  const { top, bottom } = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView
      behavior="padding"
      style={[styles.fill, { paddingTop: top, backgroundColor: colors.canvas }]}>
      <View style={styles.top}>
        {onBack && <IconButton label={t('Back')} icon="arrow-back" onPress={onBack} />}
        {progress !== undefined && (
          <View style={styles.progress}>
            <ProgressBar share={progress} color={colors.coral} background={colors.cardTinted} />
          </View>
        )}
      </View>
      <ScrollView
        key={title}
        testID="page"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}>
        <Text accessibilityRole="header" style={[styles.title, { color: colors.ink }]}>
          {title}
        </Text>
        {help && <HelpText>{help}</HelpText>}
        <View style={styles.answer}>{children}</View>
      </ScrollView>
      {next && (
        <View
          style={[styles.bottom, { paddingBottom: bottom + 12, borderColor: colors.hairline }]}>
          <Button title={next.title} primary disabled={next.disabled} onPress={next.onPress} />
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  top: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    paddingHorizontal: 20,
  },
  progress: { flex: 1 },
  content: { flexGrow: 1, gap: 10, paddingHorizontal: 20, paddingTop: 8, paddingBottom: 24 },
  title: { fontFamily: FONT.title, fontSize: 28 },
  answer: { flexGrow: 1, justifyContent: 'center', gap: 12, paddingTop: 16 },
  bottom: { paddingHorizontal: 20, paddingTop: 12, borderTopWidth: 1 },
});
