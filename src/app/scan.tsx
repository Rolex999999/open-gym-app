import { ScanScreen } from '@/screens/ScanScreen';
import { useAddParams } from '@/screens/useAddParams';

export default function ScanRoute() {
  return <ScanScreen {...useAddParams()} />;
}
