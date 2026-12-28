import Ionicons from '@expo/vector-icons/Ionicons';
import { useNavigation, useRouter } from 'expo-router';
import { useEffect, useState, type ComponentProps } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { Button } from '@/components/Button';
import { IconButton } from '@/components/IconButton';
import { Card } from '@/components/Card';
import { ListItem } from '@/components/ListItem';
import { Ring } from '@/components/Ring';
import { Row } from '@/components/Row';
import { addDays, formatDate, nameDay, weeksBefore } from '@/diary/dates';
import { useDay, useDiary } from '@/diary/DiaryProvider';
import type { Entry } from '@/diary/diaryStore';
import { addUpDay } from '@/diary/week';
import { nutrientsFor, type Total } from '@/foods/food';
import { formatAmount, formatNutrient, NUTRIENT_LABELS } from '@/foods/format';
import { useHour } from '@/hooks/useHour';
import { useToday } from '@/hooks/useToday';
import { t } from '@/i18n';
import { measure } from '@/i18n/measure';
import { describeProgress } from '@/nutrition/progress';
import { useProfile } from '@/profile/ProfileProvider';
import { useSteps } from '@/steps/StepsProvider';
import { useWeek } from '@/steps/useWeek';
import { FONT, RADIUS, useColors } from '@/theme/theme';

import { BurnedCard } from './BurnedCard';
import { DayNotes } from './DayNotes';
import { PastStepsCard } from './PastStepsCard';
import { BodyText, Heading, Screen } from './Screen';
import { StepsCard } from './StepsCard';
import { StreakButton } from './StreakButton';
import { SetupPrompt, TargetNotes } from './TargetNotes';
import { TipsCard } from './TipsCard';
import { WeekStrip } from './WeekStrip';

type IconName = ComponentProps<typeof Ionicons>['name'];

const NUTRIENT_CARDS = [
  { key: 'proteinG', icon: 'barbell' },
  { key: 'carbsG', icon: 'leaf' },
  { key: 'fatG', icon: 'water' },
] as const;
const NEWEST_FOODS = 3;

function greet(hour: number): string {
  if (hour < 5) return t('Hello');
  if (hour < 12) return t('Good morning');
  return hour < 18 ? t('Good afternoon') : t('Good evening');
}

/** The day to show. A new day, and a tap on the Today tab, go back to today. */
function useShownDay(today: string) {
  const [chosen, setChosen] = useState({ date: today, today });
  const navigation = useNavigation();
  useEffect(
    () => navigation.addListener('tabPress' as never, () => setChosen({ date: '', today: '' })),
    [navigation],
  );
  return {
    date: chosen.today === today ? chosen.date : today,
    show: (date: string) => setChosen({ date: date > today ? today : date, today }),
  };
}

/** Today, or an earlier day chosen in the row of days. */
export function TodayScreen() {
  const router = useRouter();
  const today = useToday();
  const { date, show } = useShownDay(today);
  const past = date !== today;
  const day = useDay(date);
  const { today: steps } = useSteps();
  const { targets } = useProfile();
  const totals = addUpDay(day ?? { entries: [] });
  const nutrition = targets?.nutrition ?? null;
  const hour = useHour();
  // People who should not get calorie targets should not feel pushed to log every day either.
  const trackingOnly = targets !== null && nutrition === null;

  return (
    <Screen
      title={past ? nameDay(date, today) : greet(hour)}
      // The title of an older day is the date already.
      eyebrow={date < addDays(today, -1) ? undefined : formatDate(date, today)}
      actions={
        <>
          {!trackingOnly && <StreakButton today={today} />}
          <IconButton label={t('More')} icon="menu" onPress={() => router.push('/more')} />
        </>
      }>
      <WeekStrip
        date={date}
        today={today}
        target={nutrition?.calories ?? null}
        onChange={show}
      />
      {past && <Button title={t('Back to today')} onPress={() => show(today)} />}
      {day && (
        <>
          <CaloriesCard past={past} total={totals.calories} target={nutrition?.calories ?? null} />
          <View style={styles.cards}>
            {NUTRIENT_CARDS.map(({ key, icon }) => (
              <NutrientCard
                key={key}
                label={t(NUTRIENT_LABELS[key])}
                icon={icon}
                total={totals[key]}
                target={nutrition?.[key] ?? null}
                past={past}
              />
            ))}
          </View>
          {past ? (
            <PastMoves date={date} today={today} />
          ) : (
            <>
              <StepsCard />
              <BurnedCard date={today} steps={steps} />
            </>
          )}
          <Card>
            <Row label={t('Sugars')} value={describeProgress(totals.sugarsG, null, 'g').eaten} />
          </Card>
          <DayNotes day={day} />
          {!past && <TipsCard />}
          <Logged date={date} past={past} entries={day.entries} />
        </>
      )}
      {targets ? (
        <>
          <TargetNotes notes={targets.notes} />
          <Button title={t('Edit targets')} onPress={() => router.push('/targets')} />
        </>
      ) : (
        <SetupPrompt />
      )}
    </Screen>
  );
}

/** Steps and calories burned of a day that is over. */
function PastMoves({ date, today }: { date: string; today: string }) {
  // The same week as in the row of days, so another day of it shows at once.
  const { days, failed } = useWeek(addDays(today, -7 * weeksBefore(date, today)));
  if (!days) return null;
  const steps = days.find((day) => day.date === date)?.steps ?? null;
  return (
    <>
      <PastStepsCard steps={steps} failed={failed} />
      <BurnedCard date={date} steps={steps} />
    </>
  );
}

function Logged({ date, past, entries }: { date: string; past: boolean; entries: Entry[] }) {
  const router = useRouter();
  const { openDay } = useDiary();
  const none = entries.length === 0;
  return (
    <>
      <Heading>{!past ? t('Logged today') : none ? t('Nothing logged') : t('Food logged')}</Heading>
      {none && !past && (
        <Card kind="tinted">
          <BodyText>{t('Tap + to add your first food today.')}</BodyText>
        </Card>
      )}
      {entries
        .slice(-NEWEST_FOODS)
        .reverse()
        .map(({ id, food, amount }) => (
          <ListItem
            key={id}
            title={food.name}
            details={[
              formatAmount(amount, food.unit),
              formatNutrient('calories', nutrientsFor(food, amount).calories),
            ]}
            onPress={() => router.push({ pathname: '/entry', params: { id, date } })}
          />
        ))}
      {past && (
        <Button
          title={t('Diary')}
          icon="book"
          onPress={() => {
            openDay(date);
            router.navigate('/diary');
          }}
        />
      )}
    </>
  );
}

type ProgressProps = {
  total: Total;
  target: number | null;
  /** The day is over, so nothing is left to eat. */
  past: boolean;
};

function CaloriesCard({ total, target, past }: ProgressProps) {
  const colors = useColors();
  // The ring moves below the number before large text would break it apart.
  const { fontScale } = useWindowDimensions();
  const progress = describeProgress(total, target, 'kcal');
  const { share } = progress;
  const [big, small] = past
    ? [
        describeProgress(total, null, 'kcal').eaten,
        target === null ? null : t('of {x}', { x: measure(target, 'kcal') }),
      ]
    : [progress.left ?? progress.eaten, progress.left && progress.eaten];
  return (
    <Card kind="coral">
      <View style={styles.calories}>
        <View style={[styles.numbers, fontScale > 1.3 && styles.wide]}>
          <Text
            style={[styles.pill, { color: colors.onCoralSoft, backgroundColor: colors.coralSoft }]}>
            {past ? t('Calories') : t('Calories today')}
          </Text>
          <Text style={[styles.big, { color: colors.onCoral }]}>{big}</Text>
          {small && <Text style={[styles.mono, { color: colors.onCoral }]}>{small}</Text>}
        </View>
        {share !== null && (
          <Ring
            share={share}
            size={112}
            width={12}
            color={colors.onCoral}
            // The same color, mostly see-through.
            track={`${colors.onCoral}40`}>
            <Ionicons name="flame" size={36} color={colors.onCoral} />
          </Ring>
        )}
      </View>
    </Card>
  );
}

function NutrientCard({
  label,
  icon,
  total,
  target,
  past,
}: ProgressProps & { label: string; icon: IconName }) {
  const colors = useColors();
  // Three cards fit side by side until the text gets large.
  const { fontScale } = useWindowDimensions();
  const { eaten, left: toGo, share } = describeProgress(total, target, 'g');
  const left = past ? null : toGo;
  const small = [styles.small, { color: colors.inkMuted }];
  return (
    <View
      accessible
      accessibilityLabel={[label, eaten, left].filter(Boolean).join(', ')}
      style={[
        styles.card,
        fontScale > 1.3 && styles.wide,
        { backgroundColor: colors.card, borderColor: colors.hairline },
      ]}>
      {/* Long words, such as the Spanish one for carbs, get smaller instead of breaking. */}
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.7}
        style={[styles.name, { color: colors.ink }]}>
        {label}
      </Text>
      {total.atLeast && <Text style={small}>{t('At least')}</Text>}
      <Text style={[styles.number, { color: colors.ink }]}>
        {formatNutrient('proteinG', Math.round(total.value))}
      </Text>
      {target !== null && <Text style={small}>{t('of {x}', { x: measure(target, 'g') })}</Text>}
      {share !== null && (
        <View style={styles.ring}>
          <Ring
            share={share}
            size={64}
            width={7}
            color={colors.coral}
            track={colors.cardTinted}>
            <Ionicons name={icon} size={22} color={colors.coral} />
          </Ring>
        </View>
      )}
      {left && <Text style={small}>{left}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
    overflow: 'hidden',
    fontFamily: FONT.semibold,
    fontSize: 13,
  },
  big: { fontFamily: FONT.title, fontSize: 38 },
  mono: { fontFamily: FONT.mono, fontSize: 14 },
  calories: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 16 },
  numbers: { flex: 1, minWidth: 140, gap: 12 },
  ring: { alignItems: 'center', paddingVertical: 6 },
  cards: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  card: { flex: 1, minWidth: 96, gap: 4, padding: 12, borderWidth: 1, borderRadius: RADIUS.lg },
  wide: { flexBasis: '100%' },
  name: { fontFamily: FONT.semibold, fontSize: 14 },
  number: { fontFamily: FONT.title, fontSize: 24 },
  small: { fontFamily: FONT.body, fontSize: 13 },
});
