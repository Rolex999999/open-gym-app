import { CameraView, useCameraPermissions, type BarcodeType } from 'expo-camera';
import { useIsFocused, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AppState, Linking, StyleSheet, View } from 'react-native';

import { Button } from '@/components/Button';
import { ErrorText, HelpText } from '@/components/FieldText';
import { NumberField } from '@/components/TextField';
import { useDiary } from '@/diary/DiaryProvider';
import { readBarcode } from '@/foods/barcode';
import { useGoBack } from '@/hooks/useGoBack';
import { t } from '@/i18n';
import { RADIUS } from '@/theme/theme';

import { ProductProblem } from './ProductProblem';
import { BodyText, Screen } from './Screen';
import type { AddParams } from './useAddParams';
import { usePackagedFood } from './usePackagedFood';

const BARCODE_TYPES: BarcodeType[] = ['ean13', 'ean8', 'upc_a', 'upc_e'];

/** Opens a packaged food by its barcode, from the camera or typed. */
export function ScanScreen({ date, meal, to }: AddParams) {
  const router = useRouter();
  const goBack = useGoBack();
  const { pick } = useDiary();
  const [text, setText] = useState('');
  const [wrongNumber, setWrongNumber] = useState(false);
  /** The camera sees one barcode many times a second, so only the first counts. */
  const scanned = useRef(false);

  // Replaces this page, so Back from the food does not start the camera again.
  const { find, clear, loading, problem } = usePackagedFood((food) => {
    pick(food);
    router.replace({ pathname: '/food', params: { date, meal, to } });
  });

  const onScan = (data: string, type: string) => {
    const barcode = readBarcode(data, type);
    if (scanned.current || !barcode) return;
    scanned.current = true;
    void find(barcode);
  };

  const scanAgain = () => {
    scanned.current = false;
    clear();
  };

  const findTyped = () => {
    const barcode = readBarcode(text);
    setWrongNumber(!barcode);
    if (!barcode) return;
    scanned.current = true;
    void find(barcode);
  };

  return (
    <Screen title={t('Scan barcode')} onBack={goBack}>
      <HelpText>{t('Barcode numbers go to Open Food Facts.')}</HelpText>
      {loading ? (
        <HelpText live>{t('Looking…')}</HelpText>
      ) : problem ? (
        <>
          <ProductProblem
            problem={problem}
            onTypeIn={(start) =>
              router.replace({ pathname: '/own-food', params: { ...start, date, meal, to } })
            }
          />
          <Button title={t('Scan again')} icon="barcode-outline" onPress={scanAgain} />
        </>
      ) : (
        <Camera onScan={onScan} />
      )}
      <NumberField
        label={t('Barcode number')}
        value={text}
        onChangeText={setText}
        error={
          wrongNumber ? t('Check the number. It should have 8, 12 or 13 digits.') : undefined
        }
      />
      <Button title={t('Find product')} icon="search" disabled={loading} onPress={findTyped} />
    </Screen>
  );
}

function Camera({ onScan }: { onScan: (data: string, type: string) => void }) {
  const isFocused = useIsFocused();
  const [permission, request, refresh] = useCameraPermissions();
  const asked = useRef(false);
  const [failed, setFailed] = useState(false);

  const granted = permission?.granted ?? false;
  const canAsk = permission?.canAskAgain ?? false;

  useEffect(() => {
    if (granted || !canAsk || asked.current) return;
    asked.current = true;
    void request();
  }, [granted, canAsk, request]);

  // The person may have allowed the camera in the phone's settings.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active') void refresh();
    });
    return () => subscription.remove();
  }, [refresh]);

  if (failed) {
    return <ErrorText>{t('The camera could not start. You can type the number instead.')}</ErrorText>;
  }
  if (!permission || !isFocused) return null;
  if (!granted) {
    return (
      <>
        <BodyText>{t('The camera is not allowed. You can type the number instead.')}</BodyText>
        {canAsk ? (
          <Button title={t('Allow camera')} onPress={() => void request()} />
        ) : (
          <Button title={t('Open settings')} onPress={() => void Linking.openSettings()} />
        )}
      </>
    );
  }
  return (
    <>
      <View style={styles.frame}>
        <CameraView
          style={styles.camera}
          barcodeScannerSettings={{ barcodeTypes: BARCODE_TYPES }}
          onBarcodeScanned={({ data, type }) => onScan(data, type)}
          onMountError={() => setFailed(true)}
        />
      </View>
      <HelpText>{t('Hold the barcode in front of the camera.')}</HelpText>
    </>
  );
}

const styles = StyleSheet.create({
  frame: { height: 260, overflow: 'hidden', borderRadius: RADIUS.lg },
  camera: { flex: 1 },
});
