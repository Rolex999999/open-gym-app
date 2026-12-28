import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { useWindowDimensions } from 'react-native';

import { Card } from '@/components/Card';
import { HelpText } from '@/components/FieldText';
import { Row } from '@/components/Row';
import { Segments } from '@/components/Segments';
import { LARGEST_CHART_TEXT, WeekChart } from '@/components/WeekChart';
import { nameMonth, shortMonth } from '@/diary/dates';
import { useDays } from '@/diary/DiaryProvider';
import { lastMonths, type Month } from '@/diary/months';
import { averageDay, dayState } from '@/diary/week';
import { t } from '@/i18n';
import { measure } from '@/i18n/measure';
import { averageSteps } from '@/steps/days';
import { countSteps } from '@/steps/describe';
import { loadSteps } from '@/steps/stepStore';
import { useSteps } from '@/steps/StepsProvider';

import { BodyText, Heading } from './Screen';

const MONTHS = 6;
const KINDS = [
  { value: 'calories', label: 'Calories' },
  { value: 'steps', label: 'Steps' },
] as const;

/** Of the finished days with data. */
type Average = { value: number; days: number; atLeast: boolean };
type MonthAverage = Month & { average: Average | null };

type Props = { today: string; calorieTarget: number | null; stepTarget: number | null };

export function MonthsCard({ today, calorieTarget, stepTarget }: Props) {
  const [kind, setKind] = useState<(typeof KINDS)[number]['value']>('calories');
  return (
    <Card>
      <Heading>{t('Month by month')}</Heading>
      <Segments label={t('What to show')} options={KINDS} selected={kind} onChange={setKind} />
      {kind === 'calories' ? (
        <Calories today={today} target={calorieTarget} />
      ) : (
        <Steps today={today} target={stepTarget} />
      )}
    </Card>
  );
}

function Calories({ today, target }: { today: string; target: number | null }) {
  const months = lastMonths(today, MONTHS);
  const days = useDays(months[0].first, today, { optional: true });
  if (!days) return null;
  return (
    <Months
      today={today}
      target={target}
      help={t('The line is your target. A tick means within 10% of it.')}
      isTicked={(value) => dayState(value, target) === 'close'}
      inWords={(value) => measure(Math.round(value), 'kcal')}
      months={months.map((month) => {
        const inMonth = [...days].filter(([date]) => date >= month.first && date <= month.last);
        const found = averageDay(new Map(inMonth), today);
        return {
          ...month,
          average: found && { days: found.days, ...found.totals.calories },
        };
      })}
    />
  );
}

function Steps({ today, target }: { today: string; target: number | null }) {
  const db = useSQLiteContext();
  const { version } = useSteps();
  const months = lastMonths(today, MONTHS);
  const { first } = months[0];
  const [saved, setSaved] = useState<Map<string, number> | null>(null);

  useEffect(() => {
    let current = true;
    loadSteps(db, first, today).then(
      (steps) => current && setSaved(steps),
      () => {},
    );
    return () => {
      current = false;
    };
  }, [db, first, today, version]);

  if (!saved) return null;
  return (
    <Months
      today={today}
      target={target}
      help={t('The line and ticks show your target.')}
      isTicked={(value) => target !== null && value >= target}
      inWords={countSteps}
      months={months.map((month) => {
        const days = [...saved]
          .filter(([date]) => date >= month.first && date <= month.last && date !== today)
          .map(([date, steps]) => ({ date, steps }));
        const value = averageSteps(days, today);
        return {
          ...month,
          average: value === null ? null : { value, days: days.length, atLeast: false },
        };
      })}
    />
  );
}

type MonthsProps = {
  months: readonly MonthAverage[];
  today: string;
  target: number | null;
  isTicked: (value: number) => boolean;
  inWords: (value: number) => string;
  /** Explains the target line. */
  help: string;
};

function Months({ months, today, target, isTicked, inWords, help }: MonthsProps) {
  const { fontScale } = useWindowDimensions();
  if (months.every(({ average }) => average === null)) {
    return <BodyText>{t('No finished days in the last six months.')}</BodyText>;
  }
  return (
    <>
      <HelpText>{t('Average of your finished days.')}</HelpText>
      {fontScale <= LARGEST_CHART_TEXT && (
        <>
          <WeekChart
            days={months.map(({ first, average }) => ({
              date: first,
              value: average?.value ?? null,
              ticked: average !== null && isTicked(average.value),
            }))}
            target={target}
            nameOf={shortMonth}
            barId="month-bar"
          />
          {target !== null && <HelpText>{help}</HelpText>}
        </>
      )}
      {months.toReversed().map(({ first, average }) => {
        const name = nameMonth(first, today);
        if (!average) {
          return <Row key={first} label={name} value={t('No data')} spoken={`${name}: ${t('no data')}`} />;
        }
        const words = inWords(average.value);
        const aDay = t('{x} a day', { x: words });
        const days = `${average.days} ${average.days === 1 ? 'day' : 'days'}`;
        return (
          <Row
            key={first}
            label={name}
            value={`${average.atLeast ? t('At least {x}', { x: words }) : words}, ${days}`}
            spoken={`${name}: ${average.atLeast ? t('at least {x}', { x: aDay }) : aDay}, ${days}`}
          />
        );
      })}
    </>
  );
}
