import { useNavigation, useRouter } from 'expo-router';

/** Goes back once. Does nothing if the person has already left the screen, such as during a save. */
export function useGoBack(): () => void {
  const router = useRouter();
  const navigation = useNavigation();
  return () => {
    if (!navigation.isFocused()) return;
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };
}
