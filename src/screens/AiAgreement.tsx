import { useState } from 'react';

import { useAi } from '@/ai/AiProvider';
import { PROVIDERS } from '@/ai/providers';
import { Button } from '@/components/Button';
import { ErrorText } from '@/components/FieldText';
import { SAVE_FAILED } from '@/hooks/useSave';
import { t } from '@/i18n';

import { BodyText } from './Screen';

/** Says what goes to the chosen company. Nothing is sent before the person agrees. */
export function AiAgreement() {
  const { provider, agree } = useAi();
  const [failed, setFailed] = useState(false);
  if (!provider) return null;
  return (
    <>
      <BodyText>
        {t(
          'Your photo and note go to {company}. Your profile, diary and steps are not sent. The company may keep them for a while under its own rules.',
          { company: t(PROVIDERS[provider].sentTo) },
        )}
      </BodyText>
      {provider === 'gemini' && (
        <BodyText>
          {t('On Gemini’s free tier, Google may use what you send to improve its products.')}
        </BodyText>
      )}
      {failed && <ErrorText>{t(SAVE_FAILED)}</ErrorText>}
      <Button title={t('I agree')} primary onPress={() => void agree().catch(() => setFailed(true))} />
    </>
  );
}
