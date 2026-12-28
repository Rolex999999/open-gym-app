import { useRouter } from 'expo-router';
import { useEffect } from 'react';

import { useScan } from './ScanProvider';

/** Goes back to the photo page after Android closed the app while the camera was open. */
export function ResumeScan() {
  const router = useRouter();
  const { resumed } = useScan();
  useEffect(() => {
    if (resumed) router.push('/photo');
  }, [resumed, router]);
  return null;
}
