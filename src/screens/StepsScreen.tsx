import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { ErrorText, HelpText } from '@/components/FieldText';
import { Row } from '@/components/Row';
import { LARGEST_CHART_TEXT, WeekChart } from '@/components/WeekChart';
import { addDays, formatDate, nameWeek } from '@/diary/dates';
import { useGoBack } from '@/hooks/useGoBack';
import { useToday } from '@/hooks/useToday';
import { formatNumber, t } from '@/i18n';
import { averageSteps, chartSteps, type StepDay } from '@/steps/days';
import { countSteps } from '@/steps/describe';
import { useSteps } from '@/steps/StepsProvider';
import { useStepTarget } from '@/steps/useStepTarget';
import { useWeek } from '@/steps/useWeek';

import { Heading, Screen } from './Screen';
import { StepsHelp } from './StepsHelp';

const MAX_WEEKS_BACK = 12;

export function StepsScreen() {
  const today = useToday();
  const [weeksBack, setWeeksBack] = useState(0);
  const { status } = useSteps();
  const { days, failed } = useWeek(addDays(today, -7 * weeksBack));

  const hasSaved = days?.some(({ steps }) => steps !== null) ?? false;
  const showWeek = status === 'ready' || hasSaved || weeksBack > 0;

  return (
    <Screen title={t('Your steps')} onBack={useGoBack()}>
      <StepsHelp />
      {showWeek && (
        <>
          <Heading>{nameWeek(weeksBack)}</Heading>
          <View style={styles.weeks}>
            <Button
              title={t('Previous')}
              label={t('Previous week')}
              icon="chevron-back"
              disabled={weeksBack >= MAX_WEEKS_BACK}
              onPress={() => setWeeksBack(weeksBack + 1)}
            />
            <Button
              title={t('Next')}
              label={t('Next week')}
              icon="chevron-forward"
              disabled={weeksBack === 0}
              onPress={() => setWeeksBack(weeksBack - 1)}
            />
          </View>
          {failed && <ErrorText>{t('Some days could not be read.')}</ErrorText>}
          {days && <Week days={days} today={today} />}
        </>
      )}
    </Screen>
  );
}

function Week({ days, today }: { days: StepDay[]; today: string }) {
  const target = useStepTarget();
  // Names under the bars no longer fit with large text. The list has the same numbers.
  const { fontScale } = useWindowDimensions();
  const average = averageSteps(days, today);

  return (
    <>
      {fontScale <= LARGEST_CHART_TEXT && (
        <Card>
          <WeekChart days={chartSteps(days, target)} target={target} />
          {target !== null && <HelpText>{t('The line and ticks show your target.')}</HelpText>}
        </Card>
      )}
      <Card>
        {target !== null && <HelpText>{t('Target {x}', { x: target })}</HelpText>}
        {average !== null && <HelpText>{t('Average {x} a day', { x: average })}</HelpText>}
        {days.map(({ date, steps }) => {
          const reached = target !== null && steps !== null && steps >= target;
          const name = date === today ? t('Today') : formatDate(date, today);
          const count = steps === null ? t('No data') : countSteps(steps);
          return (
            <Row
              key={date}
              label={name}
              value={steps === null ? t('No data') : `${reached ? '✓ ' : ''}${formatNumber(steps)}`}
              spoken={`${name}: ${count}${reached ? `, ${t('target reached')}` : ''}`}
            />
          );
        })}
      </Card>
    </>
  );
}

const styles = StyleSheet.create({
  weeks: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
