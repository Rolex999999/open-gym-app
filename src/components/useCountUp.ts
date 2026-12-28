import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

const DURATION_MS = 1000;
const FRAME_MS = 32;

/** Counts from the number shown before to the new one. At once when animations are turned off. */
export function useCountUp(value: number): number {
  const [shown, setShown] = useState(0);
  const from = useRef(0);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let current = true;
    const show = (next: number) => {
      from.current = next;
      setShown(next);
    };
    const start = from.current;
    const count = (elapsed: number) => {
      const done = Math.min(1, elapsed / DURATION_MS);
      // Fast at first, slow at the end.
      show(Math.round(start + (value - start) * (1 - (1 - done) ** 3)));
      if (done < 1) timer = setTimeout(() => count(elapsed + FRAME_MS), FRAME_MS);
    };
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => true)
      .then((still) => {
        if (!current) return;
        if (still) show(value);
        else count(0);
      })
      .catch(() => {});
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [value]);

  return shown;
}
