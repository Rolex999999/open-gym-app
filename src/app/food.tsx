import { FoodScreen } from '@/screens/FoodScreen';
import { useAddParams } from '@/screens/useAddParams';

export default function FoodRoute() {
  return <FoodScreen {...useAddParams()} />;
}
