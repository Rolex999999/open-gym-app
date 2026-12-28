import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { toDateString } from '@/nutrition/profile';

function msUntilTomorrow(): number {
  const now = new Date();
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return tomorrow.getTime() - now.getTime();
}

/** The date as YYYY-MM-DD. Updates at midnight and whenever the app comes back. */
export function useToday(): string {
  const [today, setToday] = useState(() => toDateString(new Date()));

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const check = () => {
      setToday(toDateString(new Date()));
      clearTimeout(timer);
      timer = setTimeout(check, msUntilTomorrow());
    };
    timer = setTimeout(check, msUntilTomorrow());
    // Timers may stop while the app is in the background.
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active') check();
    });
    return () => {
      clearTimeout(timer);
      subscription.remove();
    };
  }, []);

  return today;
}
