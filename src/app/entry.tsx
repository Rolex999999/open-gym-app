import { useLocalSearchParams } from 'expo-router';

import { EntryScreen } from '@/screens/EntryScreen';

export default function EntryRoute() {
  const { id, date } = useLocalSearchParams<{ id: string; date: string }>();
  return <EntryScreen id={Number(id)} date={date} />;
}
