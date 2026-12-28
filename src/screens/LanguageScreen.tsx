import { useRouter } from 'expo-router';
import { useState } from 'react';

import { Button } from '@/components/Button';
import { ErrorText } from '@/components/FieldText';
import { useGoBack } from '@/hooks/useGoBack';
import { SAVE_FAILED, useSave } from '@/hooks/useSave';
import { t } from '@/i18n';
import { useLanguage } from '@/i18n/LanguageProvider';

import { Screen } from './Screen';
import { LanguageCards } from './start/LanguageCards';

export function LanguageScreen() {
  const router = useRouter();
  const { language, choose } = useLanguage();
  const { save, saving, failed } = useSave();
  const [wanted, setWanted] = useState(language);
  return (
    <Screen title={t('Language')} onBack={useGoBack()}>
      <LanguageCards chosen={wanted} onChoose={setWanted} />
      {failed && <ErrorText>{t(SAVE_FAILED)}</ErrorText>}
      <Button
        title={t('Save')}
        primary
        disabled={saving}
        onPress={() =>
          void save(async () => {
            // The app starts again in the new language, still on this page.
            await choose(wanted);
            router.dismissTo('/more');
          })
        }
      />
    </Screen>
  );
}
