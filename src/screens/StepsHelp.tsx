import { useState } from 'react';

import { Button } from '@/components/Button';
import { ErrorText, HelpText } from '@/components/FieldText';
import { t } from '@/i18n';
import { openHealthConnectInStore, openStepSettings } from '@/steps/healthConnect';
import { useSteps } from '@/steps/StepsProvider';

import { BodyText } from './Screen';

/** Says why there are no steps and what helps. Shows nothing when steps can be read. */
export function StepsHelp() {
  const { status, allow, refresh } = useSteps();
  const [storeFailed, setStoreFailed] = useState(false);
  switch (status) {
    case 'notAllowed':
      return (
        <>
          <BodyText>
            {t('Photo Gym can show your steps from Health Connect, Android’s health store. They stay on this phone.')}
          </BodyText>
          <Button title={t('Count my steps')} icon="footsteps" primary onPress={() => void allow()} />
        </>
      );
    case 'blocked':
      return (
        <>
          <BodyText>{t('Step access is off. You can allow it in Health Connect.')}</BodyText>
          <Button title={t('Open Health Connect')} onPress={openStepSettings} />
          <HelpText>{t('If it does not open, look for Health Connect in your phone’s settings.')}</HelpText>
        </>
      );
    case 'needsUpdate':
      return (
        <>
          <BodyText>{t('Steps need Health Connect. Install or update it first.')}</BodyText>
          <Button
            title={t('Open Play Store')}
            onPress={() => void openHealthConnectInStore().catch(() => setStoreFailed(true))}
          />
          {storeFailed && (
            <ErrorText>
              {t('The Play Store could not be opened. Look for Health Connect there yourself.')}
            </ErrorText>
          )}
        </>
      );
    case 'unsupported':
      return (
        <BodyText>{t('This phone does not support Health Connect, so steps cannot be shown.')}</BodyText>
      );
    case 'failed':
      return (
        <>
          <BodyText>{t('Your steps could not be read.')}</BodyText>
          <Button title={t('Try again')} onPress={() => void refresh()} />
        </>
      );
    default:
      return null;
  }
}
