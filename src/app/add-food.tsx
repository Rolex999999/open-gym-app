import { useGoBack } from '@/hooks/useGoBack';
import { AddScreen } from '@/screens/AddScreen';
import { useAddParams } from '@/screens/useAddParams';

/** Adds to one meal of one day, opened from the diary. */
export default function AddFoodRoute() {
  return <AddScreen {...useAddParams()} onBack={useGoBack()} />;
}
