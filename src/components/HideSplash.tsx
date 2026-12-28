import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';

/** Put this next to the first real content, so the splash never gives way to a blank screen. */
export function HideSplash() {
  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {});
  }, []);
  return null;
}
