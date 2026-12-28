import { useNavigation, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Image, Linking, StyleSheet } from 'react-native';

import { useAi } from '@/ai/AiProvider';
import { scanFood } from '@/ai/client';
import { useAiRequest } from '@/ai/useAiRequest';
import { Button } from '@/components/Button';
import { ErrorText, HelpText } from '@/components/FieldText';
import { TextField } from '@/components/TextField';
import { useGoBack } from '@/hooks/useGoBack';
import { t } from '@/i18n';
import { choosePhoto, deletePhoto, takePhoto } from '@/scan/photo';
import { useScan } from '@/scan/ScanProvider';
import { RADIUS } from '@/theme/theme';

import { AiAgreement } from './AiAgreement';
import { BodyText, Screen } from './Screen';

const MAX_NOTE = 300;

/** Takes or chooses a photo and asks the AI what is on it. */
export function PhotoScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const { loading, hasKey, agreed } = useAi();
  const { finish } = useScan();

  // Only when this page goes away for good, not while the review is on top of it.
  useEffect(() => {
    const unsubscribe = navigation.addListener('removed', finish);
    // The event comes just after this cleanup, so listening must go on a moment longer.
    return () => queueMicrotask(unsubscribe);
  }, [navigation, finish]);

  return (
    <Screen title={t('Scan food')} onBack={useGoBack()}>
      {loading ? null : !hasKey ? (
        <>
          <BodyText>
            {t('Photo scanning needs your own AI key. Search, barcodes and typing work without one.')}
          </BodyText>
          <Button title={t('Set up AI')} primary onPress={() => router.push('/ai-settings')} />
        </>
      ) : !agreed ? (
        <AiAgreement />
      ) : (
        <PhotoForm />
      )}
    </Screen>
  );
}

type Problem = 'camera' | 'gallery' | 'notAllowed' | 'blocked' | { message: string };

function PhotoForm() {
  const router = useRouter();
  const navigation = useNavigation();
  const { photo, note, items, setPhoto, setNote, setResult, keepDraft } = useScan();
  const { agreed } = useAi();
  const { ask, stop, running } = useAiRequest({ allowed: agreed, stopOnLeave: true });
  const [problem, setProblem] = useState<Problem | null>(null);
  const [opening, setOpening] = useState(false);
  const busy = useRef(false);

  const pick = async (from: 'camera' | 'gallery') => {
    if (busy.current) return; // The second half of a double tap.
    busy.current = true;
    setOpening(true);
    setProblem(null);
    try {
      const result = await keepDraft(from === 'camera' ? takePhoto : choosePhoto);
      if (result === 'notAllowed' || result === 'blocked') setProblem(result);
      else if (result !== 'cancelled') {
        if (navigation.isFocused()) setPhoto(result);
        else deletePhoto(result.uri); // They left while it was being made smaller.
      }
    } catch {
      setProblem(from);
    }
    busy.current = false;
    setOpening(false);
  };

  const find = async () => {
    if (!photo) return;
    setProblem(null);
    const answer = await ask((access) => scanFood({ ...access, jpeg: photo.jpeg, note }));
    if (!answer) return;
    if (answer.error !== undefined) return setProblem({ message: answer.error });
    const { foods, leftOut } = answer.value;
    if (foods.length === 0) {
      return setProblem({
        message: t('No food was found in this photo. Try again with more light, or closer.'),
      });
    }
    setResult({ foods, leftOut });
    router.push('/scan-review');
  };

  return (
    <>
      {photo && (
        <Image
          accessibilityLabel={t('Your food photo')}
          source={{ uri: photo.uri }}
          resizeMode="cover"
          style={styles.photo}
        />
      )}
      {running ? (
        <>
          <HelpText live>{t('Looking at your food… This can take up to a minute.')}</HelpText>
          <Button title={t('Cancel')} onPress={stop} />
        </>
      ) : (
        <>
          <Button
            title={t('Take a photo')}
            icon="camera-outline"
            primary={!photo}
            disabled={opening}
            onPress={() => void pick('camera')}
          />
          <Button
            title={t('Choose a photo')}
            icon="image-outline"
            disabled={opening}
            onPress={() => void pick('gallery')}
          />
          <TextField
            label={t('Anything the photo can’t show?')}
            help={t('Such as “2 spoons of ghee” or “no sugar”.')}
            value={note}
            onChangeText={setNote}
            maxLength={MAX_NOTE}
            multiline
          />
          {problem && <ProblemText problem={problem} onAllow={() => void pick('camera')} />}
          <Button
            title={t('Find the food')}
            icon="sparkles-outline"
            primary
            disabled={!photo || opening}
            onPress={() => void find()}
          />
          {items && (
            <Button
              title={t('Back to the last result')}
              disabled={opening}
              onPress={() => router.push('/scan-review')}
            />
          )}
          <Button
            title={t('AI settings')}
            disabled={opening}
            onPress={() => router.push('/ai-settings')}
          />
        </>
      )}
    </>
  );
}

function ProblemText({ problem, onAllow }: { problem: Problem; onAllow: () => void }) {
  switch (problem) {
    case 'camera':
      return <ErrorText>{t('The camera could not be used. You can choose a photo instead.')}</ErrorText>;
    case 'gallery':
      return <ErrorText>{t('This photo could not be opened. Try another one.')}</ErrorText>;
    case 'notAllowed':
    case 'blocked':
      return (
        <>
          <ErrorText>{t('The camera is not allowed. You can choose a photo instead.')}</ErrorText>
          {problem === 'notAllowed' ? (
            <Button title={t('Allow camera')} onPress={onAllow} />
          ) : (
            <Button title={t('Open settings')} onPress={() => void Linking.openSettings()} />
          )}
        </>
      );
    default:
      return <ErrorText>{problem.message}</ErrorText>;
  }
}

const styles = StyleSheet.create({
  photo: { width: '100%', height: 260, borderRadius: RADIUS.lg },
});
