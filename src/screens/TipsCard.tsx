import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, View } from 'react-native';

import { Card } from '@/components/Card';
import { t } from '@/i18n';
import { useTips } from '@/recommendations/useTips';
import { useColors } from '@/theme/theme';

import { BodyText, Heading } from './Screen';

/** Nothing when there is nothing useful to say. */
export function TipsCard() {
  const colors = useColors();
  const tips = useTips();
  if (tips.length === 0) return null;
  return (
    <Card kind="tinted">
      <Heading>{t('Tips')}</Heading>
      {tips.map(({ id, text }) => (
        <View key={id} style={styles.tip}>
          <Ionicons name="bulb-outline" size={20} color={colors.ink} />
          <View style={styles.text}>
            <BodyText>{text}</BodyText>
          </View>
        </View>
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  tip: { flexDirection: 'row', gap: 10 },
  text: { flex: 1 },
});
