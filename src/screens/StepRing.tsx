import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { Ring } from '@/components/Ring';
import { useCountUp } from '@/components/useCountUp';
import { formatNumber, t } from '@/i18n';
import { describeSteps } from '@/steps/describe';
import { FONT, RADIUS, useColors } from '@/theme/theme';

const LARGEST = 264;
const WIDTH = 20;
/** Room for the page and card edges. */
const EDGES = 88;
/** Circles that get stronger towards the middle, like a glow. */
const GLOW = [0.92, 0.78, 0.64, 0.5];

type Props = {
  steps: number;
  target: number | null;
  /** The day is over, so nothing is left to walk. */
  over?: boolean;
};

/** The steps of a day as one big counter. */
export function StepRing({ steps, target, over = false }: Props) {
  const colors = useColors();
  const { width } = useWindowDimensions();
  const shown = useCountUp(steps);
  const { taken, left: toGo } = describeSteps(steps, target);
  const left = over && target !== null && steps < target ? null : toGo;
  const size = Math.min(LARGEST, width - EDGES);
  const inside = size - WIDTH * 2;
  const share = target === null ? 0 : Math.min(1, shown / target);

  return (
    <View
      accessible
      accessibilityLabel={left ? `${taken}, ${left}` : taken}
      style={styles.counter}>
      <Ring
        share={share}
        size={size}
        width={WIDTH}
        color={colors.coral}
        track={colors.cardTinted}>
        {GLOW.map((part) => (
          <View
            key={part}
            style={[
              styles.glow,
              { width: inside * part, height: inside * part, backgroundColor: colors.coral },
            ]}
          />
        ))}
        {target !== null && (
          <View style={[styles.turn, { transform: [{ rotate: `${share * 360}deg` }] }]}>
            <View style={[styles.knob, { backgroundColor: colors.card, borderColor: colors.coral }]} />
          </View>
        )}
        <Ionicons name="footsteps" size={26} color={colors.coral} />
        <Text
          maxFontSizeMultiplier={1.2}
          numberOfLines={1}
          adjustsFontSizeToFit
          style={[styles.number, { color: colors.ink, maxWidth: inside * 0.86 }]}>
          {formatNumber(shown)}
        </Text>
        {target !== null && (
          <Text maxFontSizeMultiplier={1.2} style={[styles.target, { color: colors.inkMuted }]}>
            {t('Target {x}', { x: target })}
          </Text>
        )}
      </Ring>
      {left && <Text style={[styles.left, { color: colors.ink }]}>{left}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  counter: { alignItems: 'center', gap: 12, paddingVertical: 8 },
  glow: { position: 'absolute', opacity: 0.07, borderRadius: RADIUS.full },
  // As large as the ring, so turning it moves the knob along the ring.
  turn: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center' },
  knob: { width: WIDTH, height: WIDTH, borderWidth: 4, borderRadius: RADIUS.full },
  number: { fontFamily: FONT.title, fontSize: 52 },
  target: { fontFamily: FONT.medium, fontSize: 15 },
  left: { fontFamily: FONT.semibold, fontSize: 16 },
});
