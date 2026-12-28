import { useEffect, useEffectEvent } from 'react';
import { AppState, Vibration } from 'react-native';

import { useWorkouts } from './WorkoutProvider';

const BUZZ = [0, 300, 150, 300];

/** Ends the rest on every page. While the app is away, Android's notice does it. */
export function RestWatcher() {
  const { rest, endRest } = useWorkouts();
  const endsAt = rest?.endsAt ?? null;

  const check = useEffectEvent(() => {
    if (endsAt === null || Date.now() < endsAt || AppState.currentState !== 'active') return;
    // Long over means the person has already heard about it.
    if (Date.now() - endsAt < 2000) Vibration.vibrate(BUZZ);
    endRest();
  });

  useEffect(() => {
    if (endsAt === null) return;
    const timer = setTimeout(() => check(), Math.max(0, endsAt - Date.now()));
    const subscription = AppState.addEventListener('change', () => check());
    return () => {
      clearTimeout(timer);
      subscription.remove();
    };
  }, [endsAt]);

  return null;
}
