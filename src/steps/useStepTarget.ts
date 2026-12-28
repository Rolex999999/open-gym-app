import { useProfile } from '@/profile/ProfileProvider';

/** Null when the person has not set up a profile. */
export const useStepTarget = (): number | null => useProfile().targets?.steps ?? null;
