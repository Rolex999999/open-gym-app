import { useDiary } from '@/diary/DiaryProvider';
import { AddScreen } from '@/screens/AddScreen';

export default function AddRoute() {
  const { version } = useDiary();
  // The tab stays open in the background, so start a new search once a food was added.
  return <AddScreen key={version} />;
}
