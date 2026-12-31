import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { HideSplash } from '@/components/HideSplash';
import { t } from '@/i18n';
import { FONT, useColors } from '@/theme/theme';

import { NewerDatabaseError } from './migrations';

export function StorageError({ error, onRetry }: { error: Error; onRetry: () => void }) {
  const colors = useColors();
  const isNewer = error instanceof NewerDatabaseError;

  return (
    <ScrollView
      style={{ backgroundColor: colors.canvas }}
      contentContainerStyle={styles.content}>
      <HideSplash />
      <Text style={[styles.message, { color: colors.ink }]}>
        {isNewer
          ? t('This data was made by a newer version of Photo Gym. Please update the app. Your data has not been changed.')
          : t('Photo Gym could not open its storage. Check that your phone has free space, then try again.')}
      </Text>
      {!isNewer && (
        <View style={styles.retry}>
          <Button title={t('Try again')} onPress={onRetry} />
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, justifyContent: 'center', gap: 24, padding: 24 },
  message: { fontFamily: FONT.body, fontSize: 16, textAlign: 'center' },
  retry: { alignItems: 'center' },
});
