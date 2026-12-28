import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { DayPicker } from '@/components/DayPicker';
import { ErrorText, HelpText } from '@/components/FieldText';
import { ListItem } from '@/components/ListItem';
import { Row } from '@/components/Row';
import { nameDay } from '@/diary/dates';
import { useDay, useDiary } from '@/diary/DiaryProvider';
import { MEALS, type Entry, type Meal } from '@/diary/diaryStore';
import { MEAL_LABELS } from '@/diary/labels';
import { addUpDay } from '@/diary/week';
import { nutrientsFor } from '@/foods/food';
import { formatAmount, formatNutrient } from '@/foods/format';
import { SAVE_FAILED, useSave } from '@/hooks/useSave';
import { useToday } from '@/hooks/useToday';
import { t } from '@/i18n';
import { describeProgress } from '@/nutrition/progress';

import { DayNotes } from './DayNotes';
import { Heading, Screen } from './Screen';

export function DiaryScreen() {
  const today = useToday();
  const { shownDay, openDay } = useDiary();
  const date = shownDay ?? today;
  const day = useDay(date);

  return (
    <Screen title={t('Diary')}>
      <Heading>{nameDay(date, today)}</Heading>
      <DayPicker date={date} today={today} onChange={openDay} />
      {day && (
        <>
          <Card>
            <Row label={t('Total')} value={describeProgress(addUpDay(day).calories, null, 'kcal').eaten} />
            <DayNotes day={day} />
          </Card>
          {MEALS.map((meal) => (
            <MealSection
              key={`${date} ${meal} ${today}`}
              meal={meal}
              // Left out for today, so food added after midnight goes to the new day.
              date={date === today ? undefined : date}
              today={today}
              entries={day.entries.filter((entry) => entry.meal === meal)}
            />
          ))}
        </>
      )}
    </Screen>
  );
}

type MealProps = { meal: Meal; date?: string; today: string; entries: Entry[] };

function MealSection({ meal, date, today, entries }: MealProps) {
  const router = useRouter();
  const { add } = useDiary();
  const { save, saving, failed } = useSave();
  const [repeated, setRepeated] = useState(false);
  const name = t(MEAL_LABELS[meal].toLowerCase());

  const repeat = () =>
    save(async () => {
      await add(entries.map(({ food, amount }) => ({ date: today, meal, food, amount })));
      setRepeated(true);
    });

  return (
    <View style={styles.meal}>
      <Heading>{t(MEAL_LABELS[meal])}</Heading>
      {entries.map(({ id, date: day, food, amount }) => (
        <ListItem
          key={id}
          title={food.name}
          details={[
            formatAmount(amount, food.unit),
            formatNutrient('calories', nutrientsFor(food, amount).calories),
          ]}
          onPress={() => router.push({ pathname: '/entry', params: { id, date: day } })}
        />
      ))}
      <View style={styles.days}>
        <Button
          title={t('Add')}
          label={t('Add to {meal}', { meal: name })}
          icon="add"
          onPress={() => router.push({ pathname: '/add-food', params: { date, meal } })}
        />
        {date && entries.length > 0 && !repeated && (
          <Button
            title={t('Repeat today')}
            label={t('Repeat {meal} today', { meal: name })}
            icon="repeat"
            disabled={saving}
            onPress={() => void repeat()}
          />
        )}
      </View>
      {repeated && <HelpText>{t('Added to {meal} today.', { meal: name })}</HelpText>}
      {failed && <ErrorText>{t(SAVE_FAILED)}</ErrorText>}
    </View>
  );
}

const styles = StyleSheet.create({
  days: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  meal: { gap: 8 },
});
