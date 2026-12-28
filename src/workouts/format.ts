import { formatNumber, t } from '@/i18n';
import { formatDecimal, measure } from '@/i18n/measure';
import { KG_PER_LB, latinDigits, parseNumber, type Units } from '@/nutrition/units';

import type { Exercise, Kind } from './exercises';
import type { NewRecord, RecordKind } from './records';
import type { SetType, WorkoutSet } from './workout';

const METERS_PER_MILE = 1609.344;
const pad = (n: number) => String(n).padStart(2, '0');

/** Such as "1:05" or "1:02:05". */
export function formatClock(seconds: number): string {
  const whole = Math.max(0, Math.round(seconds));
  const [h, m, s] = [Math.floor(whole / 3600), Math.floor(whole / 60) % 60, whole % 60];
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

const timeDigits = (text: string) => latinDigits(text).replace(/\D/g, '').replace(/^0+/, '').slice(-6);

/** What was typed so far, such as "0:73" on the way to "7:30". */
export function typedClock(text: string): string {
  const all = timeDigits(text).padStart(6, '0');
  const [h, m, s] = [Number(all.slice(0, 2)), all.slice(2, 4), all.slice(4)];
  return h > 0 ? `${h}:${m}:${s}` : `${Number(m)}:${s}`;
}

/** Digits fill from the end, so 130 is 1:30. The number keyboard has no colon. */
export function parseClock(text: string): number | null {
  const digits = timeDigits(text);
  if (digits === '') return null;
  const all = digits.padStart(6, '0');
  return Number(all.slice(0, 2)) * 3600 + Number(all.slice(2, 4)) * 60 + Number(all.slice(4));
}

/** Such as "1 h 5 min". */
export function formatDuration(ms: number): string {
  const minutes = Math.max(0, Math.round(ms / 60_000));
  const m = t('{x} min', { x: minutes % 60 });
  return minutes < 60 ? m : t('{h} h {minutes}', { h: Math.floor(minutes / 60), minutes: m });
}

/** Exact enough that 2.5 lb stays 2.5 lb. */
export const toKg = (value: number, units: Units) => (units === 'imperial' ? value * KG_PER_LB : value);
export const fromKg = (kg: number, units: Units) => (units === 'imperial' ? kg / KG_PER_LB : kg);
/** Two decimals, for plates of 1.25 kg. */
const round = (value: number) => Math.round(value * 100) / 100;

export const formatLoad = (kg: number, units: Units): string =>
  measure(formatNumber(round(fromKg(kg, units)), { maximumFractionDigits: 2 }), units === 'imperial' ? 'lb' : 'kg');
export const formatVolume = (kg: number, units: Units): string =>
  measure(Math.round(fromKg(kg, units)), units === 'imperial' ? 'lb' : 'kg');

const toDistance = (meters: number, units: Units) =>
  meters / (units === 'imperial' ? METERS_PER_MILE : 1000);
export const formatDistance = (meters: number, units: Units): string => {
  const x = formatNumber(round(toDistance(meters, units)), { maximumFractionDigits: 2 });
  return units === 'imperial' ? t('{x} mi', { x }) : t('{x} km', { x });
};

export type Field = 'kg' | 'reps' | 'seconds' | 'meters';

/** What stands in a field, always with a point and without a unit. */
export function showField(field: Field, value: number | null, units: Units): string {
  if (value === null) return '';
  if (field === 'seconds') return formatClock(value);
  if (field === 'kg') return String(round(fromKg(value, units)));
  return String(field === 'meters' ? round(toDistance(value, units)) : value);
}

export function readField(field: Field, text: string, units: Units): number | null {
  if (field === 'seconds') return parseClock(text);
  const typed = parseNumber(text);
  if (typed === null) return null;
  if (field === 'reps') return Math.round(typed);
  if (field === 'kg') return toKg(typed, units);
  return typed * (units === 'imperial' ? METERS_PER_MILE : 1000);
}

export function fieldName(field: Field, units: Units): string {
  if (field === 'kg') return units === 'imperial' ? t('lb##column') : t('kg##column');
  if (field === 'meters') return units === 'imperial' ? t('mi##column') : t('km##column');
  return field === 'reps' ? t('Reps') : t('Time');
}

export function describeSet(set: WorkoutSet, kind: Kind, units: Units): string {
  const reps = t('{n} reps', { n: set.reps ?? 0 });
  if (kind === 'weightReps') {
    return set.kg ? `${formatLoad(set.kg, units)} × ${formatNumber(set.reps ?? 0)}` : reps;
  }
  if (kind === 'reps') return reps;
  const time = set.seconds === null ? null : formatClock(set.seconds);
  const distance = set.meters === null ? null : formatDistance(set.meters, units);
  return [kind === 'time' ? null : distance, time].filter((part) => part !== null).join(' · ');
}

export const SET_TYPE_NAMES: Record<SetType, string> = {
  normal: 'Normal set',
  warmup: 'Warm-up',
  drop: 'Drop set',
  failure: 'Until failure',
};

export const RECORD_NAMES: Record<RecordKind, string> = {
  weight: 'Heaviest weight',
  oneRepMax: 'Best one-rep max (estimate)',
  setVolume: 'Best set',
  reps: 'Most reps',
  time: 'Longest time',
  distance: 'Longest distance',
};

export function formatRecord({ kind, value }: Pick<NewRecord, 'kind' | 'value'>, units: Units): string {
  if (kind === 'reps') return t('{n} reps', { n: value });
  if (kind === 'time') return formatClock(value);
  if (kind === 'distance') return formatDistance(value, units);
  if (kind === 'oneRepMax') {
    return measure(formatDecimal(fromKg(value, units)), units === 'imperial' ? 'lb' : 'kg');
  }
  return kind === 'weight' ? formatLoad(value, units) : formatVolume(value, units);
}

/** Workouts of deleted or unknown exercises still open. */
export const nameOf = (exercise: Exercise | undefined): string => exercise?.name ?? t('Unknown exercise');

export const namesOf = (
  exercises: readonly { exerciseId: string }[],
  byId: ReadonlyMap<string, Exercise>,
): string => exercises.map(({ exerciseId }) => nameOf(byId.get(exerciseId))).join(', ');

/** Named by the person, or after the time of day. */
export function titleOf({ title, startedAt }: { title: string; startedAt: number }): string {
  if (title.trim()) return title;
  const hour = new Date(startedAt).getHours();
  if (hour >= 5 && hour < 12) return t('Morning workout');
  return hour >= 12 && hour < 18 ? t('Afternoon workout') : t('Evening workout');
}
