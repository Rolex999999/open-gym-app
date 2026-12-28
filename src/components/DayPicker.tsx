import { StyleSheet, View } from 'react-native';

import { addDays } from '@/diary/dates';
import { t } from '@/i18n';

import { Button } from './Button';

type Props = { date: string; today: string; onChange: (date: string) => void };

/** Moves one day at a time, never past today. */
export function DayPicker({ date, today, onChange }: Props) {
  return (
    <View style={styles.days}>
      <Button
        title={t('Previous')}
        label={t('Previous day')}
        icon="chevron-back"
        onPress={() => onChange(addDays(date, -1))}
      />
      <Button
        title={t('Next')}
        label={t('Next day')}
        icon="chevron-forward"
        disabled={date >= today}
        onPress={() => onChange(addDays(date, 1))}
      />
      {date !== today && <Button title={t('Back to today')} onPress={() => onChange(today)} />}
    </View>
  );
}

const styles = StyleSheet.create({
  days: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
