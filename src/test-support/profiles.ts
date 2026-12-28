import type { Profile } from '@/nutrition/profile';

/** A made-up person: 30, 80 kg, 180 cm, active most days, staying the same weight. */
export const man: Profile = {
  age: 30,
  ageRecordedOn: '2026-12-26',
  heightCm: 180,
  weightKg: 80,
  sex: 'male',
  activity: 'moderate',
  goal: 'maintain',
  needsProfessionalAdvice: false,
  diet: 'none',
  allergies: [],
};
