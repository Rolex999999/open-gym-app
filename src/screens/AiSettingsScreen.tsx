import { useState } from 'react';
import { Linking } from 'react-native';

import { useAi } from '@/ai/AiProvider';
import { testKey } from '@/ai/client';
import { cleanKey } from '@/ai/keyStore';
import { isModelName, PROVIDER_IDS, PROVIDERS, type ProviderId } from '@/ai/providers';
import { useAiRequest } from '@/ai/useAiRequest';
import { Button } from '@/components/Button';
import { ChoiceGroup } from '@/components/ChoiceGroup';
import { DeleteButton } from '@/components/DeleteButton';
import { ErrorText, HelpText } from '@/components/FieldText';
import { TextField } from '@/components/TextField';
import { useGoBack } from '@/hooks/useGoBack';
import { SAVE_FAILED } from '@/hooks/useSave';
import { t } from '@/i18n';

import { AiAgreement } from './AiAgreement';
import { BodyText, Heading, Screen } from './Screen';

const COMPANIES = PROVIDER_IDS.map((id) => ({ value: id, label: PROVIDERS[id].name }));

const open = (url: string) => void Linking.openURL(url).catch(() => {});

export function AiSettingsScreen() {
  const ai = useAi();
  const [failed, setFailed] = useState(false);

  const choose = (id: ProviderId) => {
    setFailed(false);
    ai.choose(id).catch(() => setFailed(true));
  };

  return (
    <Screen title={t('AI settings')} onBack={useGoBack()}>
      <BodyText>
        {t('Photo scanning and chat use your own API key. ChatGPT Plus, Claude Pro and similar subscriptions do not include one.')}
      </BodyText>
      <BodyText>
        {t('Make a separate key for Photo Gym with a spending limit, if the company offers one. Each scan and each question can cost a little.')}
      </BodyText>
      {!ai.loading && (
        <>
          <ChoiceGroup
            label={t('AI company')}
            options={COMPANIES}
            selected={ai.provider ? [ai.provider] : []}
            onPress={choose}
          />
          {failed && <ErrorText>{t(SAVE_FAILED)}</ErrorText>}
          {/* A new company starts with empty fields. */}
          {ai.provider && <Company key={ai.provider} id={ai.provider} />}
        </>
      )}
    </Screen>
  );
}

function Company({ id }: { id: ProviderId }) {
  const ai = useAi();
  const [keysSaved, setKeysSaved] = useState(0);
  const { keyUrl, priceUrl } = PROVIDERS[id];
  return (
    <>
      <Button title={t('Get a key')} icon="open-outline" onPress={() => open(keyUrl)} />
      <Button title={t('See prices')} icon="open-outline" onPress={() => open(priceUrl)} />
      <KeyForm onSaved={() => setKeysSaved((count) => count + 1)} />
      <ModelForm id={id} />
      {ai.hasKey && (
        <>
          <Heading>{t('Test your key')}</Heading>
          {/* A new key or model starts a new test, so an old answer never stays. */}
          {ai.agreed ? <KeyTest key={`${keysSaved} ${ai.model}`} /> : <AiAgreement />}
        </>
      )}
    </>
  );
}

function KeyForm({ onSaved }: { onSaved: () => void }) {
  const ai = useAi();
  const [typed, setTyped] = useState('');
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);

  const change = async (work: () => Promise<void>) => {
    setSaving(true);
    setError(undefined);
    try {
      await work();
      setTyped('');
      onSaved();
    } catch {
      setError(t(SAVE_FAILED));
    }
    setSaving(false);
  };

  const save = () => {
    if (cleanKey(typed)) void change(() => ai.saveKey(typed));
    else setError(t('Check the key. It should have no spaces, line breaks or special quotes.'));
  };

  return (
    <>
      <Heading>{t('Your key')}</Heading>
      {ai.hasKey && <BodyText>{t('A key is saved on this phone.')}</BodyText>}
      {ai.keyUnreadable && (
        <ErrorText>{t('Your saved key can no longer be read. Enter it again.')}</ErrorText>
      )}
      <TextField
        label={ai.hasKey ? t('New API key') : t('API key')}
        help={t('Kept in this phone’s encrypted storage, and sent only to this company.')}
        value={typed}
        onChangeText={setTyped}
        error={error}
        secret
      />
      <Button title={t('Save key')} primary disabled={saving} onPress={save} />
      {ai.hasKey && (
        <DeleteButton
          title={t('Remove key')}
          question={t('Remove this key from the phone? It keeps working until you delete it on the company’s website.')}
          confirmTitle={t('Remove it')}
          disabled={saving}
          onDelete={() => void change(ai.removeKey)}
        />
      )}
    </>
  );
}

const OTHER = 'other';

function ModelForm({ id }: { id: ProviderId }) {
  const { model, setModel } = useAi();
  const { models } = PROVIDERS[id];
  const isListed = models.some((option) => option.id === model);
  const [typing, setTyping] = useState(!isListed);
  const [name, setName] = useState(isListed ? '' : model);
  const [error, setError] = useState<string>();

  const apply = (next: string) => {
    setError(undefined);
    setModel(next).catch(() => setError(t(SAVE_FAILED)));
  };
  const choose = (next: string) => {
    setTyping(next === OTHER);
    if (next !== OTHER) apply(next);
  };
  const applyTyped = () =>
    isModelName(name.trim()) ? apply(name) : setError(t('Check the name. It should have no spaces.'));

  return (
    <>
      <ChoiceGroup
        label={t('Model')}
        help={t('The first one is recommended.')}
        options={[
          ...models.map(({ id: value, label, note }) => ({
            value,
            label: note ? `${label}, ${t(note)}` : label,
          })),
          { value: OTHER, label: t('Another model') },
        ]}
        selected={[typing ? OTHER : model]}
        onPress={choose}
        error={typing ? undefined : error}
      />
      {typing && (
        <>
          <TextField
            label={t('Model name')}
            help={t('Exactly as the company writes it. It must be able to read photos.')}
            value={name}
            onChangeText={setName}
            error={error}
            code
          />
          <Button title={t('Use this model')} onPress={applyTyped} />
          <HelpText live>{t('Using {model}.', { model })}</HelpText>
        </>
      )}
    </>
  );
}

function KeyTest() {
  const { agreed } = useAi();
  const { ask, running } = useAiRequest({ allowed: agreed, stopOnLeave: true });
  const [result, setResult] = useState<{ error?: string } | null>(null);

  const test = async () => {
    setResult(null);
    const answer = await ask(testKey);
    if (answer) setResult(answer);
  };

  return (
    <>
      <HelpText>{t('Sends one tiny message without a photo.')}</HelpText>
      <Button title={t('Test key')} disabled={running} onPress={() => void test()} />
      {running && <HelpText live>{t('Testing…')}</HelpText>}
      {result?.error !== undefined && <ErrorText>{result.error}</ErrorText>}
      {result && result.error === undefined && <HelpText live>{t('It works.')}</HelpText>}
    </>
  );
}
