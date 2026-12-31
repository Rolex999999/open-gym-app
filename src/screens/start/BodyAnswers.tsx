import { useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { Button } from '@/components/Button';
import { ErrorText } from '@/components/FieldText';
import { Ruler } from '@/components/Ruler';
import { Segments } from '@/components/Segments';
import { NumberField } from '@/components/TextField';
import { Wheel } from '@/components/Wheel';
import { LARGEST_CHART_TEXT } from '@/components/WeekChart';
import { monthName } from '@/diary/dates';
import { t } from '@/i18n';
import { formatDecimal, measure } from '@/i18n/measure';
import { isDateString, isWithin, LIMITS } from '@/nutrition/profile';
import {
  cmToFeetInches,
  feetInchesToCm,
  KG_PER_LB,
  kgToLb,
  oneDecimal,
  parseNumber,
  readWeight,
  showWeight,
  type Units,
} from '@/nutrition/units';
import { FONT, useColors } from '@/theme/theme';

import { isRightAge } from './answers';

const range = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => from + i);

/** Wheels and rulers do not fit with large text, and some people prefer to type. */
function useTyping() {
  const { fontScale } = useWindowDimensions();
  const [typing, setTyping] = useState(false);
  const large = fontScale > LARGEST_CHART_TEXT;
  return { typing: typing || large, setTyping, canSwitch: !large };
}

function TypeSwitch({ typing, onPress }: { typing: boolean; onPress: () => void }) {
  return (
    <View style={styles.switch}>
      <Button
        title={typing ? t('Choose instead') : t('Type it instead')}
        icon={typing ? 'options-outline' : 'keypad-outline'}
        onPress={onPress}
      />
    </View>
  );
}

type BodyProps = {
  units: Units;
  onUnits: (units: Units) => void;
  value: number | null;
  /** Null while what is typed cannot be right. */
  onChange: (value: number | null) => void;
};

const HEIGHT_ERROR: Record<Units, string> = {
  metric: 'Enter a height from 100 to 250 cm.',
  imperial: 'Enter a height from 3 ft 4 in to 8 ft 2 in.',
};
const HEIGHT_UNITS = [
  { value: 'imperial', label: 'ft, in' },
  { value: 'metric', label: 'cm' },
] as const;
const inLimits = (cm: number) => (isWithin(cm, LIMITS.heightCm) ? cm : null);

export function HeightAnswer({ units, onUnits, value, onChange }: BodyProps) {
  const { typing, setTyping, canSwitch } = useTyping();
  return (
    <>
      <Segments label={t('Units')} options={HEIGHT_UNITS} selected={units} onChange={onUnits} />
      {typing ? (
        <TypedHeight key={units} units={units} value={value} onChange={onChange} />
      ) : (
        <HeightWheels units={units} value={value ?? 170} onChange={onChange} />
      )}
      {value === null && <ErrorText>{t(HEIGHT_ERROR[units])}</ErrorText>}
      {canSwitch && <TypeSwitch typing={typing} onPress={() => setTyping(!typing)} />}
    </>
  );
}

type AnswerProps = { units: Units; onChange: (value: number | null) => void };

function HeightWheels({ units, value, onChange }: AnswerProps & { value: number }) {
  if (units === 'metric') {
    return (
      <View style={styles.wheels}>
        <Wheel
          label={t('Height (cm)')}
          options={range(100, 250).map((cm) => ({ value: cm, label: measure(cm, 'cm') }))}
          value={Math.round(value)}
          onChange={onChange}
        />
      </View>
    );
  }
  const { feet, inches } = cmToFeetInches(value);
  // The ends of the wheels go a little further than people do.
  const change = (nextFeet: number, nextInches: number) => {
    const cm = feetInchesToCm(nextFeet, nextInches);
    onChange(Math.min(LIMITS.heightCm.max, Math.max(LIMITS.heightCm.min, cm)));
  };
  return (
    <View style={styles.wheels}>
      <Wheel
        label={t('Height (feet)')}
        options={range(3, 8).map((n) => ({ value: n, label: measure(n, 'ft') }))}
        value={feet}
        onChange={(next) => change(next, inches)}
      />
      <Wheel
        label={t('Height (inches)')}
        options={range(0, 11).map((n) => ({ value: n, label: measure(n, 'in') }))}
        value={inches}
        onChange={(next) => change(feet, next)}
      />
    </View>
  );
}

function TypedHeight({ units, value, onChange }: AnswerProps & { value: number | null }) {
  const start = value === null ? null : cmToFeetInches(value);
  const [cm, setCm] = useState(value === null ? '' : String(value));
  const [feet, setFeet] = useState(start ? String(start.feet) : '');
  const [inches, setInches] = useState(start ? String(start.inches) : '');
  if (units === 'metric') {
    return (
      <NumberField
        label={t('Height (cm)')}
        value={cm}
        onChangeText={(text) => {
          setCm(text);
          const typed = parseNumber(text);
          onChange(typed === null ? null : inLimits(oneDecimal(typed)));
        }}
      />
    );
  }
  const change = (feetText: string, inchesText: string) => {
    setFeet(feetText);
    setInches(inchesText);
    const f = parseNumber(feetText);
    const i = inchesText.trim() === '' ? 0 : parseNumber(inchesText);
    const right = f !== null && Number.isInteger(f) && i !== null && i < 12;
    onChange(right ? inLimits(feetInchesToCm(f, i)) : null);
  };
  return (
    <>
      <NumberField label={t('Height (feet)')} value={feet} onChangeText={(text) => change(text, inches)} />
      <NumberField label={t('Height (inches)')} value={inches} onChangeText={(text) => change(feet, text)} />
    </>
  );
}

const WEIGHT_UNITS = [
  { value: 'imperial', label: 'lb' },
  { value: 'metric', label: 'kg' },
] as const;

type WeightProps = BodyProps & {
  label?: string;
  /** In kg. */
  range?: { min: number; max: number };
};

export function WeightAnswer({
  units,
  onUnits,
  value,
  onChange,
  label = t('Your weight'),
  range: allowed = LIMITS.weightKg,
}: WeightProps) {
  const colors = useColors();
  const { typing, setTyping, canSwitch } = useTyping();
  const [text, setText] = useState(value === null ? '' : showWeight(value, units));
  const metric = units === 'metric';
  const kg = value ?? allowed.min;
  // Whole steps that are surely inside the limits.
  const [min, max] = metric
    ? [Math.ceil(allowed.min * 10 - 1e-6), Math.floor(allowed.max * 10 + 1e-6)]
    : [Math.ceil(allowed.min / KG_PER_LB), Math.floor(allowed.max / KG_PER_LB)];
  const describe = (ticks: number) =>
    metric ? measure(formatDecimal(ticks / 10, true), 'kg') : measure(ticks, 'lb');
  const ticks = metric ? Math.round(kg * 10) : kgToLb(kg);

  const changeUnits = (next: Units) => {
    onUnits(next);
    if (value !== null) setText(showWeight(value, next));
  };
  const fromRuler = (next: number) => {
    // Exact, so that pounds do not move when they are shown again.
    const nextKg = metric ? next / 10 : next * KG_PER_LB;
    onChange(nextKg);
    setText(showWeight(nextKg, units));
  };

  return (
    <>
      <Segments label={t('Units')} options={WEIGHT_UNITS} selected={units} onChange={changeUnits} />
      {typing ? (
        <NumberField
          label={metric ? t('Weight (kg)') : t('Weight (lb)')}
          value={text}
          onChangeText={(typed) => {
            setText(typed);
            const read = readWeight(typed, units);
            onChange(read !== null && isWithin(read, allowed) ? read : null);
          }}
        />
      ) : (
        <>
          <Text style={[styles.big, { color: colors.ink }]}>{describe(ticks)}</Text>
          <Ruler
            key={units}
            label={label}
            min={min}
            max={max}
            value={ticks}
            describe={describe}
            onChange={fromRuler}
          />
        </>
      )}
      {value === null && <ErrorText>
          {t('Enter a number from {min} to {max}.', { min: describe(min), max: describe(max) })}
        </ErrorText>}
      {canSwitch && <TypeSwitch typing={typing} onPress={() => setTyping(!typing)} />}
    </>
  );
}

const pad = (n: number) => String(n).padStart(2, '0');
const daysIn = (year: number, month: number) => new Date(year, month, 0).getDate();

type BirthProps = {
  value: string | null;
  today: string;
  onChange: (value: string | null) => void;
};

export function BirthAnswer({ value, today, onChange }: BirthProps) {
  const { typing, setTyping, canSwitch } = useTyping();
  const thisYear = Number(today.slice(0, 4));
  // Too young for Photo Gym, so everyone has to turn the year and nobody's date is there by chance.
  const start = value ?? `${thisYear - 12}-01-01`;
  const [year, month, day] = start.split('-').map(Number);
  /** What is typed, also when it is not a date. */
  const [typed, setTyped] = useState(() =>
    value ? { day: String(day), month: String(month), year: String(year) } : { day: '', month: '', year: '' },
  );
  const [touched, setTouched] = useState(false);
  /** Comes back after turning past a shorter month. */
  const [wantedDay, setWantedDay] = useState(day);

  const turn = (y: number, m: number, d = wantedDay) => {
    const next = `${y}-${pad(m)}-${pad(Math.min(d, daysIn(y, m)))}`;
    setWantedDay(d);
    setTouched(true);
    setTyped({ day: String(Number(next.slice(8))), month: String(m), year: String(y) });
    onChange(next);
  };
  const type = (change: Partial<typeof typed>) => {
    const next = { ...typed, ...change };
    setTyped(next);
    setTouched(true);
    const date = `${next.year.trim()}-${next.month.trim().padStart(2, '0')}-${next.day.trim().padStart(2, '0')}`;
    onChange(isDateString(date) ? date : null);
  };
  const complete = typed.day !== '' && typed.month !== '' && typed.year.length >= 4;
  const wrong = touched && complete && (value === null || !isRightAge(value, today));

  return (
    <>
      {typing ? (
        <>
          <NumberField label={t('Day')} value={typed.day} onChangeText={(text) => type({ day: text })} />
          <NumberField label={t('Month (1 to 12)')} value={typed.month} onChangeText={(text) => type({ month: text })} />
          <NumberField label={t('Year')} value={typed.year} onChangeText={(text) => type({ year: text })} />
        </>
      ) : (
        <View style={styles.wheels}>
          <Wheel
            label={t('Month')}
            options={range(1, 12).map((m) => ({ value: m, label: monthName(m) }))}
            value={month}
            onChange={(next) => turn(year, next)}
          />
          <Wheel
            label={t('Day')}
            options={range(1, daysIn(year, month)).map((d) => ({ value: d, label: String(d) }))}
            value={day}
            onChange={(next) => turn(year, month, next)}
          />
          <Wheel
            label={t('Year')}
            options={range(thisYear - 101, thisYear - 12).map((y) => ({ value: y, label: String(y) }))}
            value={year}
            onChange={(next) => turn(next, month)}
          />
        </View>
      )}
      {wrong && (
        <ErrorText>
          {value === null
            ? t('This is not a real date.')
            : t('Photo Gym is for people from 13 to 100 years old.')}
        </ErrorText>
      )}
      {canSwitch && <TypeSwitch typing={typing} onPress={() => setTyping(!typing)} />}
    </>
  );
}

const styles = StyleSheet.create({
  wheels: { flexDirection: 'row', justifyContent: 'center', gap: 10 },
  switch: { alignItems: 'center', paddingTop: 8 },
  big: { fontFamily: FONT.title, fontSize: 40, textAlign: 'center' },
});
