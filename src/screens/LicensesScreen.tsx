import { useLocalSearchParams, useRouter } from 'expo-router';

import { ListItem } from '@/components/ListItem';
import { useGoBack } from '@/hooks/useGoBack';
import { t } from '@/i18n';
import licenses from '@/licenses/licenses.json';

import { BodyText, Screen } from './Screen';

const texts: Record<string, string> = licenses.texts;

/** Parts with exactly the same license text share one row. */
const GROUPS = Object.keys(texts).map((id) => {
  const parts = licenses.parts.filter(({ text }) => text === id);
  return {
    id,
    license: parts[0].license,
    names: parts.map(({ name, version }) => `${name} ${version}`),
  };
});
const NAMES_SHOWN = 3;

export function LicensesScreen() {
  const goBack = useGoBack();
  const router = useRouter();
  const { id: openId } = useLocalSearchParams<{ id?: string }>();
  const open = GROUPS.find(({ id }) => id === openId);
  if (open) {
    return (
      <Screen title={open.license} onBack={goBack}>
        <BodyText>{open.names.join('\n')}</BodyText>
        <BodyText>{texts[open.id]}</BodyText>
      </Screen>
    );
  }
  return (
    <Screen title={t('Licenses')} onBack={goBack}>
      <BodyText>
        {t('Photo Gym uses free parts made by other people. Tap one to read its license.')}
      </BodyText>
      {GROUPS.map(({ id, license, names }) => (
        <ListItem
          key={id}
          title={names.slice(0, NAMES_SHOWN).join(', ') + (names.length > NAMES_SHOWN ? '…' : '')}
          details={[license]}
          onPress={() => router.push({ pathname: '/licenses', params: { id } })}
        />
      ))}
    </Screen>
  );
}
