import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Confetti } from '@/components/Confetti';
import { Row } from '@/components/Row';
import { t } from '@/i18n';
import { useProfile } from '@/profile/ProfileProvider';
import { FONT, RADIUS, useColors } from '@/theme/theme';
import { formatWeight, shouldCelebrate, type WeightGoal } from '@/weight/weight';

import { BodyText } from './Screen';

/** Appears over any page as soon as the newest weight reaches the goal. */
export function GoalCelebration() {
  const { profile, targets, weights, goal, saveCelebrated } = useProfile();
  // Closes also when the phone cannot save. Then it comes back the next time the app opens.
  const [closed, setClosed] = useState<WeightGoal | null>(null);
  if (!profile || !targets?.nutrition || !goal || goal === closed) return null;
  if (!shouldCelebrate(goal, weights, profile.heightCm)) return null;
  return (
    <Celebration
      goal={goal}
      kg={profile.weightKg}
      steady={targets.notes.includes('goalReached')}
      onClose={() => {
        setClosed(goal);
        saveCelebrated().catch(() => {});
      }}
    />
  );
}

type Props = { goal: WeightGoal; kg: number; steady: boolean; onClose: () => void };

function Celebration({ goal, kg, steady, onClose }: Props) {
  const router = useRouter();
  const colors = useColors();
  const { units } = useProfile();
  const { top, bottom } = useSafeAreaInsets();
  return (
    <Modal
      visible
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}>
      <View style={[styles.page, { backgroundColor: colors.canvas }]}>
        <ScrollView
          contentContainerStyle={[
            styles.content,
            { paddingTop: top + 24, paddingBottom: bottom + 24 },
          ]}>
          <Trophy />
          <Text accessibilityRole="header" style={[styles.title, { color: colors.ink }]}>
            {t('You reached your goal weight!')}
          </Text>
          <Card>
            <Row label={t('Start##weight')} value={formatWeight(goal.startKg, units)} />
            <Row label={t('Today')} value={formatWeight(kg, units)} />
            {steady && <BodyText>{t('Your calorie target now keeps your weight steady.')}</BodyText>}
          </Card>
          <Button title={t('Done')} primary onPress={onClose} />
          <Button
            title={t('Change goal')}
            onPress={() => {
              onClose();
              router.push('/goal-weight');
            }}
          />
        </ScrollView>
        <Confetti />
      </View>
    </Modal>
  );
}

/** Pops in, or is simply there when animations are turned off. */
function Trophy() {
  const colors = useColors();
  const [size] = useState(() => new Animated.Value(1));
  useEffect(() => {
    let current = true;
    const pop = Animated.spring(size, { toValue: 1, friction: 4, tension: 60, useNativeDriver: true });
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => true)
      .then((still) => {
        if (!current || still) return;
        size.setValue(0.3);
        pop.start();
      })
      .catch(() => {});
    return () => {
      current = false;
      pop.stop();
    };
  }, [size]);
  return (
    <Animated.View
      style={[styles.trophy, { backgroundColor: colors.coral, transform: [{ scale: size }] }]}>
      <Ionicons name="trophy" size={72} color={colors.onCoral} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  content: { flexGrow: 1, justifyContent: 'center', gap: 20, paddingHorizontal: 20 },
  trophy: {
    width: 144,
    height: 144,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RADIUS.full,
  },
  title: { fontFamily: FONT.title, fontSize: 32, textAlign: 'center' },
});
