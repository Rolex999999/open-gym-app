import { FlatList, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { IconButton } from '@/components/IconButton';
import { nameMonth } from '@/diary/dates';
import { useGoBack } from '@/hooks/useGoBack';
import { useToday } from '@/hooks/useToday';
import { t } from '@/i18n';
import { useColors } from '@/theme/theme';
import { useWorkouts } from '@/workouts/WorkoutProvider';

import { BodyText, Heading } from '../Screen';
import { WorkoutItem } from './WorkoutItem';

export function WorkoutHistoryScreen() {
  const colors = useColors();
  const goBack = useGoBack();
  const today = useToday();
  const { top, bottom } = useSafeAreaInsets();
  const { workouts } = useWorkouts();
  return (
    <View style={[styles.page, { paddingTop: top, backgroundColor: colors.canvas }]}>
      <View style={styles.top}>
        <IconButton label={t('Back')} icon="chevron-back" onPress={goBack} />
        <Heading>{t('All workouts')}</Heading>
      </View>
      <FlatList
        data={workouts}
        keyExtractor={({ id }) => String(id)}
        contentContainerStyle={[styles.list, { paddingBottom: bottom + 24 }]}
        ListEmptyComponent={<BodyText>{t('No workouts yet.')}</BodyText>}
        renderItem={({ item, index }) => {
          const month = item.date.slice(0, 7);
          return (
            <View style={styles.item}>
              {workouts[index - 1]?.date.slice(0, 7) !== month && <Heading>{nameMonth(item.date, today)}</Heading>}
              <WorkoutItem workout={item} />
            </View>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 10 },
  list: { gap: 8, paddingHorizontal: 16 },
  item: { gap: 8 },
});
