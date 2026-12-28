import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { useColorScheme } from 'react-native';

import { AiProvider } from '@/ai/AiProvider';
import { deleteSharedBackups } from '@/backup/backupFile';
import { HideSplash } from '@/components/HideSplash';
import { DiaryProvider } from '@/diary/DiaryProvider';
import { ProfileProvider, useProfile } from '@/profile/ProfileProvider';
import { ResumeScan } from '@/scan/ResumeScan';
import { ScanProvider } from '@/scan/ScanProvider';
import { GoalCelebration } from '@/screens/GoalCelebration';
import { StepsProvider } from '@/steps/StepsProvider';
import { StorageProvider } from '@/storage/StorageProvider';
import { useColors } from '@/theme/theme';
import { RestWatcher } from '@/workouts/RestWatcher';
import { WorkoutProvider } from '@/workouts/WorkoutProvider';

SplashScreen.preventAutoHideAsync().catch(() => {});

function Pages() {
  const { profile, setupSkipped } = useProfile();
  const needsSetup = !profile && !setupSkipped;

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={needsSetup}>
        <Stack.Screen name="setup" />
      </Stack.Protected>
      <Stack.Protected guard={!needsSetup} redirectTo="setup">
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="more" />
        <Stack.Screen name="profile" />
        <Stack.Screen name="questions" />
        <Stack.Screen name="language" />
        <Stack.Screen name="weight" />
        <Stack.Screen name="goal-weight" />
        <Stack.Screen name="targets" />
        <Stack.Screen name="add-food" />
        <Stack.Screen name="food" />
        <Stack.Screen name="entry" />
        <Stack.Screen name="own-food" />
        <Stack.Screen name="scan" />
        <Stack.Screen name="steps" />
        <Stack.Screen name="ai-settings" />
        <Stack.Screen name="photo" />
        <Stack.Screen name="scan-review" />
        <Stack.Screen name="workout/run" />
        <Stack.Screen name="workout/pick" />
        <Stack.Screen name="workout/exercise" />
        <Stack.Screen name="workout/own-exercise" />
        <Stack.Screen name="workout/saved" />
        <Stack.Screen name="workout/history" />
        <Stack.Screen name="workout/routine" />
      </Stack.Protected>
      {/* Android links here while asking for step access, whatever the setup state. */}
      <Stack.Screen name="credits" />
      <Stack.Screen name="licenses" />
      {/* For restoring a backup on a new phone. */}
      <Stack.Screen name="backup" />
    </Stack>
  );
}

export default function RootLayout() {
  useEffect(deleteSharedBackups, []);
  const base = useColorScheme() === 'dark' ? DarkTheme : DefaultTheme;
  const colors = useColors();
  // Used by the navigation library itself, such as behind pages while they slide in.
  const theme = {
    ...base,
    colors: { ...base.colors, primary: colors.coral, background: colors.canvas, card: colors.card, text: colors.ink, border: colors.hairline },
  };

  return (
    <ThemeProvider value={theme}>
      <StorageProvider>
        <ProfileProvider>
          <DiaryProvider>
            <StepsProvider>
              <AiProvider>
                <ScanProvider>
                  <WorkoutProvider>
                    <HideSplash />
                    <Pages />
                    <ResumeScan />
                    <RestWatcher />
                    <GoalCelebration />
                  </WorkoutProvider>
                </ScanProvider>
              </AiProvider>
            </StepsProvider>
          </DiaryProvider>
        </ProfileProvider>
      </StorageProvider>
      <StatusBar style="auto" />
    </ThemeProvider>
  );
}
