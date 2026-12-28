import { useRouter } from 'expo-router';

import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { t } from '@/i18n';
import { useSteps } from '@/steps/StepsProvider';
import { useStepTarget } from '@/steps/useStepTarget';

import { BodyText, Heading } from './Screen';
import { StepRing } from './StepRing';
import { StepsHelp } from './StepsHelp';

/** The steps of a day that is over. */
export function PastStepsCard({ steps, failed }: { steps: number | null; failed: boolean }) {
  const router = useRouter();
  const { status } = useSteps();
  const target = useStepTarget();
  return (
    <Card>
      <Heading>{t('Steps')}</Heading>
      {steps !== null ? (
        <StepRing steps={steps} target={target} over />
      ) : status === 'ready' ? (
        <BodyText>{failed ? t('Your steps could not be read.') : t('No data')}</BodyText>
      ) : (
        <StepsHelp />
      )}
      {(status === 'ready' || steps !== null) && (
        <Button title={t('See your week')} icon="bar-chart" onPress={() => router.push('/steps')} />
      )}
    </Card>
  );
}
