import { useRouter } from 'expo-router';
import { Linking } from 'react-native';

import { Button } from '@/components/Button';
import { useGoBack } from '@/hooks/useGoBack';
import { t } from '@/i18n';

import { BodyText, Heading, Screen } from './Screen';

const open = (url: string) => void Linking.openURL(url).catch(() => {});

export function CreditsScreen() {
  const router = useRouter();
  return (
    <Screen title={t('Credits and privacy')} onBack={useGoBack()}>
      <Heading>{t('Your data')}</Heading>
      <BodyText>
        {t('Your profile, diary and weights stay on this phone, unless you send a backup somewhere. Barcode numbers and packaged food searches go to Open Food Facts.')}
      </BodyText>
      <BodyText>
        {t('Steps are read from Health Connect, and daily totals are saved on this phone. They are not sent anywhere, except as a total for today in chat if you share your details.')}
      </BodyText>
      <BodyText>
        {t('Food photos and your notes about them go only to the AI company you choose, and only when you tap Find the food. Location data is removed first. The app deletes its copy after you save or leave. On Gemini’s free tier, Google may use what you send to improve its products.')}
      </BodyText>
      <BodyText>
        {t('Chat questions and the last few messages go only to the AI company you choose. Your goal, diet, allergies, targets and today’s food and step totals go along only if you turn on Share my details. The chat is stored on this phone until you clear it.')}
      </BodyText>
      <BodyText>
        {t('Your AI key is kept in Android’s encrypted storage and sent only to that company. A hacked or rooted phone could still expose it, so use a separate key with a spending limit.')}
      </BodyText>
      <BodyText>
        {t('Barcodes are read on this phone by Google ML Kit. Pictures stay on the phone, but Google may receive technical data, such as the phone model and how well the scanner works.')}
      </BodyText>
      <BodyText>
        {t('A backup is a file with everything except your AI key. It is not locked, so anyone who has it can read it. It goes only where you send or save it, such as Google Drive.')}
      </BodyText>
      <BodyText>
        {t('Backup and data also deletes everything Photo Gym keeps on this phone. It cannot reach backups you saved, steps in Health Connect, or what an AI company already received.')}
      </BodyText>
      <Button title={t('Backup and data')} onPress={() => router.push('/backup')} />
      <Heading>{t('Food data')}</Heading>
      <BodyText>
        {t('Packaged food data © Open Food Facts contributors, available under the Open Database License (ODbL).')}
      </BodyText>
      <Button title={t('Open Food Facts website')} onPress={() => open('https://world.openfoodfacts.org')} />
      <Button
        title={t('Open Database License')}
        onPress={() => open('https://opendatacommons.org/licenses/odbl/1-0/')}
      />
      <BodyText>
        {t('Basic food data: U.S. Department of Agriculture, Agricultural Research Service. FoodData Central. fdc.nal.usda.gov.')}
      </BodyText>
      <Heading>{t('Fonts')}</Heading>
      <BodyText>
        {t('Fraunces, Plus Jakarta Sans and JetBrains Mono, under the SIL Open Font License.')}
      </BodyText>
      <Button title={t('Licenses')} onPress={() => router.push('/licenses')} />
    </Screen>
  );
}
