import { t } from '@/i18n';

export const countSteps = (steps: number) =>
  t('{n} steps', { n: steps });

/** `share` is how full a bar is, from 0 to 1. */
export function describeSteps(
  steps: number,
  target: number | null,
): { taken: string; left: string | null; share: number | null } {
  if (target === null) return { taken: countSteps(steps), left: null, share: null };
  return {
    taken: t('{x} of {y}', { x: steps, y: countSteps(target) }),
    left: steps >= target ? t('Target reached') : t('{x} left', { x: target - steps }),
    share: Math.min(1, steps / target),
  };
}
