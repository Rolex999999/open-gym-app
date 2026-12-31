import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { Linking } from 'react-native';

import { APP_VERSION, RELEASES_URL } from '@/about';
import { Button } from '@/components/Button';
import { HelpText } from '@/components/FieldText';
import { useGoBack } from '@/hooks/useGoBack';
import { t } from '@/i18n';
import { getSchemaVersion } from '@/storage/migrations';

import { BodyText, Screen } from './Screen';

export function MoreScreen() {
  const router = useRouter();
  const db = useSQLiteContext();
  const [storage, setStorage] = useState('checking');

  useEffect(() => {
    getSchemaVersion(db).then(
      () => setStorage('ready'),
      () => setStorage(t('not working')),
    );
  }, [db]);

  return (
    <Screen title={t('More')} onBack={useGoBack()}>
      <Button title={t('Your profile')} onPress={() => router.push('/profile')} />
      <Button title={t('Daily targets')} onPress={() => router.push('/targets')} />
      <Button title={t('Your steps')} onPress={() => router.push('/steps')} />
      <Button title={t('AI settings')} onPress={() => router.push('/ai-settings')} />
      <Button
        title={t('Language')}
        icon="globe-outline"
        onPress={() => router.push('/language')}
      />
      <Button title={t('Backup and data')} onPress={() => router.push('/backup')} />
      <Button title={t('Credits and privacy')} onPress={() => router.push('/credits')} />
      <Button
        title={t('Check for updates')}
        onPress={() => void Linking.openURL(RELEASES_URL).catch(() => {})}
      />
      <HelpText>{t('New versions are on GitHub. Photo Gym never looks for them by itself.')}</HelpText>
      <BodyText>{t('Version {version}', { version: APP_VERSION })}</BodyText>
      <BodyText>{t('Storage: {state}', { state: t(storage) })}</BodyText>
    </Screen>
  );
}
