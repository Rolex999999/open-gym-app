import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback } from 'react';
import { Platform } from 'react-native';

import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { HelpText } from '@/components/FieldText';
import { t } from '@/i18n';
import { countSteps } from '@/steps/describe';
import { useSteps } from '@/steps/StepsProvider';
import { useStepTarget } from '@/steps/useStepTarget';

import { BodyText, Heading } from './Screen';
import { StepRing } from './StepRing';
import { StepsHelp } from './StepsHelp';

/** Android 14. From here Health Connect can count steps by itself, but not on every phone. */
const CAN_COUNT = 34;

const LOOK_AGAIN_MS = 30_000;

/** Today's steps, or help to get them. */
export function StepsCard() {
  const router = useRouter();
  const { status, today, refresh } = useSteps();
  const target = useStepTarget();

  useFocusEffect(
    useCallback(() => {
      void refresh();
      // Android saves steps in batches, so the counter goes up now and then.
      const timer = setInterval(() => void refresh(), LOOK_AGAIN_MS);
      return () => clearInterval(timer);
    }, [refresh]),
  );

  return (
    <Card>
      <Heading>{t('Steps')}</Heading>
      {today === null && target !== null && (
        <HelpText>{t('Your target: {steps}', { steps: countSteps(target) })}</HelpText>
      )}
      <StepsHelp />
      {status === 'ready' && (
        <>
          {today === null ? (
            <BodyText>
              {Number(Platform.Version) >= CAN_COUNT
                ? t('No steps yet today. New steps can take a while to show. If none appear after a walk, update Android or use an app that saves steps to Health Connect.')
                : t('No steps found. This phone needs another app that saves steps to Health Connect.')}
            </BodyText>
          ) : (
            <StepRing steps={today} target={target} />
          )}
          <Button title={t('See your week')} icon="bar-chart" onPress={() => router.push('/steps')} />
        </>
      )}
    </Card>
  );
}
