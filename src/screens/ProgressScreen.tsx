import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { HelpText } from '@/components/FieldText';
import { LineChart } from '@/components/LineChart';
import { ProgressBar } from '@/components/ProgressBar';
import { Row } from '@/components/Row';
import { Segments } from '@/components/Segments';
import { LARGEST_CHART_TEXT, WeekChart, type ChartDay } from '@/components/WeekChart';
import { addDays, formatDate, nameDay, readDate, shortDay } from '@/diary/dates';
import { useDays, useLoggedDates } from '@/diary/DiaryProvider';
import { addUpDay, averageDay, countStreak, dayState, weekOf } from '@/diary/week';
import { NUTRIENT_LABELS } from '@/foods/format';
import { useToday } from '@/hooks/useToday';
import { formatNumber, t } from '@/i18n';
import { formatDecimal, measure } from '@/i18n/measure';
import { describeProgress } from '@/nutrition/progress';
import { useProfile } from '@/profile/ProfileProvider';
import { chartSteps } from '@/steps/days';
import { countSteps } from '@/steps/describe';
import { useSteps } from '@/steps/StepsProvider';
import { useStepTarget } from '@/steps/useStepTarget';
import { useWeek } from '@/steps/useWeek';
import { FONT, RADIUS, useColors } from '@/theme/theme';
import {
  bmiGroup,
  bmiOf,
  changeOver,
  describeChange,
  formatWeight,
  goalShare,
  lowestGoal,
  since,
  thin,
} from '@/weight/weight';

import { MonthsCard } from './MonthsCard';
import { BodyText, Heading, Screen } from './Screen';
import { StepsHelp } from './StepsHelp';
import { WorkoutWeek } from './workout/WorkoutWeek';

export function ProgressScreen() {
  const today = useToday();
  const { profile, targets, weights } = useProfile();
  const stepTarget = useStepTarget();
  const adult = profile && targets?.nutrition ? profile : null;
  // People who should not get calorie targets see their numbers, but nothing to chase.
  const trackingOnly = targets !== null && targets.nutrition === null;

  return (
    <Screen title={t('Progress')}>
      {!trackingOnly && <Streak today={today} />}
      <CurrentWeight />
      {!trackingOnly && weights.length > 0 && (
        <>
          <WeightHistory today={today} />
          <WeightChanges today={today} />
        </>
      )}
      <Calories today={today} target={targets?.nutrition?.calories ?? null} />
      <Steps today={today} />
      <WorkoutWeek today={today} />
      <MonthsCard
        today={today}
        calorieTarget={targets?.nutrition?.calories ?? null}
        stepTarget={stepTarget}
      />
      {adult && <Bmi bmi={bmiOf(adult.weightKg, adult.heightCm)} />}
    </Screen>
  );
}

function Big({ children }: { children: string }) {
  const colors = useColors();
  return <Text style={[styles.big, { color: colors.ink }]}>{children}</Text>;
}

function Streak({ today }: { today: string }) {
  const colors = useColors();
  const logged = useLoggedDates();
  if (!logged) return null;
  return (
    <Card>
      <View style={styles.streak}>
        <Ionicons name="flame" size={40} color={colors.coral} />
        <Big>{t('{n}-day streak', { n: countStreak(logged, today) })}</Big>
      </View>
      <Row label={t('Days logged')} value={formatNumber(logged.size)} />
      <HelpText>
        {t('A streak is days in a row with food in your diary. On Today, a filled circle means you were within 10% of your calorie target.')}
      </HelpText>
    </Card>
  );
}

function CurrentWeight() {
  const router = useRouter();
  const colors = useColors();
  const today = useToday();
  const { units, weights, goal: saved, profile, targets } = useProfile();
  const newest = weights.at(-1);
  const canHaveGoal = profile !== null && targets?.nutrition != null;
  // A goal saved before the height changed may no longer be a healthy one.
  const goal =
    canHaveGoal && saved && saved.kg >= lowestGoal(profile.heightCm)
      ? saved
      : null;
  const share = newest && goal !== null ? goalShare(goal.startKg, newest.kg, goal.kg) : null;

  return (
    <Card>
      <Heading>{t('Your weight')}</Heading>
      {newest ? (
        <>
          <Big>{formatWeight(newest.kg, units)}</Big>
          <HelpText>{nameDay(newest.date, today)}</HelpText>
        </>
      ) : (
        <BodyText>{t('Log your weight to see how it changes.')}</BodyText>
      )}
      {newest && share !== null && goal !== null && (
        <>
          <ProgressBar share={share} color={colors.coral} background={colors.cardTinted} />
          <HelpText>{t('{x}% of the way to your goal', { x: Math.round(share * 100) })}</HelpText>
          <Row label={t('Start##weight')} value={formatWeight(goal.startKg, units)} />
          <Row label={t('Goal##weight')} value={formatWeight(goal.kg, units)} />
        </>
      )}
      <Button title={t('Log weight')} icon="add" primary onPress={() => router.push('/weight')} />
      {canHaveGoal && (
        <Button
          title={goal === null ? t('Set a goal weight') : t('Change goal')}
          onPress={() => router.push('/goal-weight')}
        />
      )}
    </Card>
  );
}

const PERIODS = [
  { value: 90, label: '90 days' },
  { value: 182, label: '6 months' },
  { value: 365, label: '1 year' },
  { value: 0, label: 'All' },
] as const;
const MOST_POINTS = 60;
/** Room for a word such as "Wednesday," in the smallest text. */
const LONGEST_DAY = 110;
const DAY_MS = 24 * 60 * 60 * 1000;

function WeightHistory({ today }: { today: string }) {
  const { units, weights } = useProfile();
  const { fontScale } = useWindowDimensions();
  const [period, setPeriod] = useState<number>(90);
  const shown = since(weights, period || null, today);
  const points = thin(
    shown.map(({ date, kg }) => ({ day: Math.round(readDate(date).getTime() / DAY_MS), kg })),
    MOST_POINTS,
  );
  const first = shown[0];
  const last = shown.at(-1);

  return (
    <Card>
      <Heading>{t('Weight over time')}</Heading>
      <Segments label={t('Period')} options={PERIODS} selected={period} onChange={setPeriod} />
      {shown.length < 2 || !last ? (
        <BodyText>{t('Log your weight on another day to see a line here.')}</BodyText>
      ) : (
        <View
          accessible
          accessibilityLabel={t('Weight went from {x} to {y}.', {
            x: formatWeight(first.kg, units),
            y: formatWeight(last.kg, units),
          })}>
          <LineChart points={points} />
          <View style={styles.ends}>
            {[first, last].map(({ date, kg }) => (
              <View key={date} style={[styles.end, { minWidth: LONGEST_DAY * fontScale }]}>
                <HelpText>{`${formatDate(date, today)}\n${formatWeight(kg, units)}`}</HelpText>
              </View>
            ))}
          </View>
        </View>
      )}
    </Card>
  );
}

const CHANGES = [3, 7, 14, 30, 90, null];

function WeightChanges({ today }: { today: string }) {
  const { units, weights } = useProfile();
  return (
    <Card>
      <Heading>{t('Weight changes')}</Heading>
      {CHANGES.map((days) => (
        <Row
          key={days}
          label={days === null ? t('All time') : t('{n} days', { n: days })}
          value={describeChange(changeOver(weights, days, today), units)}
        />
      ))}
    </Card>
  );
}

const WEEKS = [
  { value: 0, label: 'This week' },
  { value: 1, label: 'Last week' },
  { value: 2, label: '2 weeks ago' },
  { value: 3, label: '3 weeks ago' },
] as const;

function Calories({ today, target }: { today: string; target: number | null }) {
  const [weeksBack, setWeeksBack] = useState<number>(0);
  const week = weekOf(addDays(today, -7 * weeksBack));
  const days = useDays(week[0], week[6]);
  const average = days && averageDay(days, today);

  const bars: ChartDay[] = week.map((date) => {
    const day = days?.get(date);
    const value = day?.entries.length ? addUpDay(day).calories.value : null;
    return { date, value, ticked: dayState(value, target) === 'close' };
  });

  return (
    <Card>
      <Heading>{t('Average calories')}</Heading>
      <Segments label={t('Week')} options={WEEKS} selected={weeksBack} onChange={setWeeksBack} />
      {days &&
        (average ? (
          <>
            <Big>{t('{x} a day', {
              x: describeProgress(average.totals.calories, null, 'kcal').eaten,
            })}</Big>
            <HelpText>
              {t('Average of {n} finished days with food.', { n: average.days })}
            </HelpText>
          </>
        ) : (
          <BodyText>{t('No finished days with food in this week.')}</BodyText>
        ))}
      {days && (
        <Bars
          days={bars}
          target={target}
          inWords={(value) => measure(Math.round(value), 'kcal')}
          help={t('The line is your target. A tick means within 10% of it.')}
        />
      )}
      {average &&
        (['proteinG', 'carbsG', 'sugarsG', 'fatG'] as const).map((key) => (
          <Row
            key={key}
            label={t(NUTRIENT_LABELS[key])}
            value={describeProgress(average.totals[key], null, 'g').eaten}
          />
        ))}
    </Card>
  );
}

function Steps({ today }: { today: string }) {
  const router = useRouter();
  const target = useStepTarget();
  const { status } = useSteps();
  const { days } = useWeek(today);
  const hasSteps = days?.some(({ steps }) => steps !== null) ?? false;
  return (
    <Card>
      <Heading>{t('Steps, last 7 days')}</Heading>
      <StepsHelp />
      {days && hasSteps ? (
        <Bars
          days={chartSteps(days, target)}
          target={target}
          inWords={countSteps}
          help={t('The line and ticks show your target.')}
        />
      ) : (
        status === 'ready' && <BodyText>{t('No steps yet.')}</BodyText>
      )}
      <Button title={t('See all weeks')} icon="bar-chart" onPress={() => router.push('/steps')} />
    </Card>
  );
}

type BarsProps = {
  days: readonly ChartDay[];
  target: number | null;
  inWords: (value: number) => string;
  /** Explains the target line. */
  help: string;
};

/** A week of bars, with the same numbers in words for screen readers and large text. */
function Bars({ days, target, inWords, help }: BarsProps) {
  const { fontScale } = useWindowDimensions();
  const words = days.map(
    ({ date, value }) => `${shortDay(date)} ${value === null ? t('no data') : inWords(value)}`,
  );
  if (fontScale > LARGEST_CHART_TEXT) return <BodyText>{words.join('\n')}</BodyText>;
  return (
    <>
      <View accessible accessibilityLabel={words.join(', ')}>
        <WeekChart days={days} target={target} />
      </View>
      {target !== null && <HelpText>{help}</HelpText>}
    </>
  );
}

const BMI_SCALE = { from: 15, to: 35 };

function Bmi({ bmi: exact }: { bmi: number }) {
  // Rounded first, so the number and its group always agree.
  const bmi = Math.round(exact * 10) / 10;
  const colors = useColors();
  const { from, to } = BMI_SCALE;
  const place = Math.min(1, Math.max(0, (bmi - from) / (to - from)));
  return (
    <Card>
      <Heading>{t('Your BMI')}</Heading>
      <Big>{formatDecimal(bmi, true)}</Big>
      <BodyText>{t(bmiGroup(bmi))}</BodyText>
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={styles.scale}>
        <View style={[styles.scalePart, { flex: 18.5 - from, backgroundColor: colors.cardTinted }]} />
        <View style={[styles.scalePart, { flex: 25 - 18.5, backgroundColor: colors.coral }]} />
        <View style={[styles.scalePart, { flex: to - 25, backgroundColor: colors.cardTinted }]} />
        <View style={[styles.marker, { left: `${place * 100}%`, backgroundColor: colors.ink }]} />
      </View>
      <HelpText>{t('The colored part is the healthy range, from 18.5 to 25.')}</HelpText>
      <HelpText>{t('BMI is a rough guide. It does not know muscle, age or build.')}</HelpText>
    </Card>
  );
}

const styles = StyleSheet.create({
  big: { fontFamily: FONT.title, fontSize: 28 },
  streak: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12 },
  // In the order of the line above it.
  ends: { direction: 'ltr', flexDirection: 'row', flexWrap: 'wrap', gap: 16, paddingTop: 6 },
  end: { flex: 1 },
  scale: { flexDirection: 'row', gap: 2, height: 24, alignItems: 'center' },
  scalePart: { height: 10, borderRadius: RADIUS.full },
  marker: { position: 'absolute', width: 4, height: 24, marginLeft: -2, borderRadius: 2 },
});
