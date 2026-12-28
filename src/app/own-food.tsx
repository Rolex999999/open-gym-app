import { useLocalSearchParams } from 'expo-router';

import { OwnFoodScreen } from '@/screens/OwnFoodScreen';
import { useAddParams } from '@/screens/useAddParams';

export default function OwnFoodRoute() {
  const { id, name, barcode, correct } = useLocalSearchParams<{
    id?: string;
    name?: string;
    barcode?: string;
    correct?: string;
  }>();
  return (
    <OwnFoodScreen
      id={id === undefined ? undefined : Number(id)}
      name={name}
      barcode={barcode}
      correct={correct !== undefined}
      {...useAddParams()}
    />
  );
}
