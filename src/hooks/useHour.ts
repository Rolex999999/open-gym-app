import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { AppState } from 'react-native';

/** The hour of the day, checked whenever the page or the app comes back. */
export function useHour(): number {
  const [hour, setHour] = useState(() => new Date().getHours());
  useFocusEffect(
    useCallback(() => {
      const check = () => setHour(new Date().getHours());
      check();
      const subscription = AppState.addEventListener('change', (next) => {
        if (next === 'active') check();
      });
      return () => subscription.remove();
    }, []),
  );
  return hour;
}
