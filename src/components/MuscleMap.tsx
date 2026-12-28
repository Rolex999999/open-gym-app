import { Image, StyleSheet, View, type ImageSourcePropType } from 'react-native';

import { t } from '@/i18n';
import { RADIUS, useColors } from '@/theme/theme';
import { MUSCLE_NAMES, type Exercise, type Muscle } from '@/workouts/exercises';

 
type Side = { body: ImageSourcePropType; muscles: Partial<Record<Muscle, ImageSourcePropType>> };

/** Drawn by scripts/draw-muscles.py. White shapes that get their color here. */
const FRONT: Side = {
  body: require('../../assets/muscles/front-body.png'),
  muscles: {
    chest: require('../../assets/muscles/front-chest.png'),
    shoulders: require('../../assets/muscles/front-shoulders.png'),
    biceps: require('../../assets/muscles/front-biceps.png'),
    forearms: require('../../assets/muscles/front-forearms.png'),
    abs: require('../../assets/muscles/front-abs.png'),
    obliques: require('../../assets/muscles/front-obliques.png'),
    traps: require('../../assets/muscles/front-traps.png'),
    quads: require('../../assets/muscles/front-quads.png'),
    adductors: require('../../assets/muscles/front-adductors.png'),
    calves: require('../../assets/muscles/front-calves.png'),
  },
};
const BACK: Side = {
  body: require('../../assets/muscles/back-body.png'),
  muscles: {
    shoulders: require('../../assets/muscles/back-shoulders.png'),
    triceps: require('../../assets/muscles/back-triceps.png'),
    forearms: require('../../assets/muscles/back-forearms.png'),
    traps: require('../../assets/muscles/back-traps.png'),
    upperBack: require('../../assets/muscles/back-upperBack.png'),
    lats: require('../../assets/muscles/back-lats.png'),
    lowerBack: require('../../assets/muscles/back-lowerBack.png'),
    glutes: require('../../assets/muscles/back-glutes.png'),
    adductors: require('../../assets/muscles/back-adductors.png'),
    hamstrings: require('../../assets/muscles/back-hamstrings.png'),
    calves: require('../../assets/muscles/back-calves.png'),
  },
};
/** Width by height. */
const SHAPE = 160 / 420;

/** From 0 to 1 for each muscle. */
export type Shares = ReadonlyMap<Muscle, number>;

function Body({ side, shares, height }: { side: Side; shares: Shares; height: number }) {
  const colors = useColors();
  const size = { width: height * SHAPE, height };
  return (
    <View style={size}>
      <Image source={side.body} tintColor={colors.inkMuted} style={[styles.layer, size, styles.body]} />
      {(Object.keys(side.muscles) as Muscle[]).map((muscle) => {
        const share = shares.get(muscle);
        return share ? (
          <Image
            key={muscle}
            testID={`muscle-${muscle}`}
            source={side.muscles[muscle]}
            tintColor={colors.coral}
            // Even a little work must be seen.
            style={[styles.layer, size, { opacity: 0.3 + 0.7 * share }]}
          />
        ) : null;
      })}
    </View>
  );
}

const describe = (shares: Shares) =>
  [...shares]
    .sort(([, a], [, b]) => b - a)
    .map(([muscle]) => t(MUSCLE_NAMES[muscle]))
    .join(', ');

/** The body from the front and the back. */
export function MuscleMap({ shares, height }: { shares: Shares; height: number }) {
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={shares.size > 0 ? t('Muscles: {list}', { list: describe(shares) }) : t('No muscles yet')}
      style={[styles.both, { gap: height * 0.06 }]}>
      <Body side={FRONT} shares={shares} height={height} />
      <Body side={BACK} shares={shares} height={height} />
    </View>
  );
}

export const sharesOf = ({ muscle, also }: Pick<Exercise, 'muscle' | 'also'>): Shares =>
  new Map<Muscle, number>([...also.map((m) => [m, 0.35] as const), [muscle, 1]]);

/** How far down the body each muscle is, as a share of the height. */
const PLACE: Record<Muscle, number> = {
  chest: 0.23,
  shoulders: 0.21,
  biceps: 0.29,
  triceps: 0.29,
  forearms: 0.39,
  abs: 0.36,
  obliques: 0.36,
  traps: 0.2,
  lats: 0.31,
  upperBack: 0.23,
  lowerBack: 0.38,
  glutes: 0.5,
  quads: 0.6,
  hamstrings: 0.62,
  calves: 0.79,
  adductors: 0.58,
};

/** A small picture of an exercise: the body, close to the main muscle. Lists name it in words. */
export function MuscleBadge({ exercise, size = 52 }: { exercise: Exercise | undefined; size?: number }) {
  const colors = useColors();
  const height = size * 2.5;
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.badge, { width: size, height: size, backgroundColor: colors.cardTinted }]}>
      {exercise && (
        <View style={{ position: 'absolute', top: size / 2 - height * PLACE[exercise.muscle] }}>
          <Body
            side={FRONT.muscles[exercise.muscle] ? FRONT : BACK}
            shares={sharesOf(exercise)}
            height={height}
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  both: { flexDirection: 'row', justifyContent: 'center' },
  layer: { position: 'absolute' },
  body: { opacity: 0.45 },
  badge: { alignItems: 'center', overflow: 'hidden', borderRadius: RADIUS.md },
});
