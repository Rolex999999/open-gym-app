import { useEffect, useState } from 'react';
import { View } from 'react-native';

type Permission = { granted: boolean; canAskAgain: boolean };
type Scan = (result: { data: string; type: string }) => void;

type Props = {
  onBarcodeScanned?: Scan;
  onMountError?: (event: { message: string }) => void;
  barcodeScannerSettings?: { barcodeTypes: string[] };
};

/** Stands in for the phone's camera. Tests set the answer and send barcodes. */
export const testCamera = {
  current: { granted: false, canAskAgain: true } as Permission,
  answer: { granted: true, canAskAgain: true } as Permission,
  requests: 0,
  onScan: undefined as Scan | undefined,
  onMountError: undefined as Props['onMountError'],
  barcodeTypes: undefined as string[] | undefined,
  reset() {
    testCamera.current = { granted: false, canAskAgain: true };
    testCamera.answer = { granted: true, canAskAgain: true };
    testCamera.requests = 0;
  },
};

export function CameraView({ onBarcodeScanned, onMountError, barcodeScannerSettings }: Props) {
  useEffect(() => {
    testCamera.onScan = onBarcodeScanned;
    testCamera.onMountError = onMountError;
    testCamera.barcodeTypes = barcodeScannerSettings?.barcodeTypes;
    return () => {
      testCamera.onScan = undefined;
    };
  });
  return <View testID="camera" />;
}

export function useCameraPermissions() {
  const [permission, setPermission] = useState<Permission | null>(null);
  const get = async () => {
    setPermission(testCamera.current);
    return testCamera.current;
  };
  const request = async () => {
    testCamera.requests++;
    testCamera.current = testCamera.answer;
    return get();
  };
  useEffect(() => {
    // The real one answers later, too.
    void Promise.resolve(testCamera.current).then(setPermission);
  }, []);
  return [permission, request, get] as const;
}
