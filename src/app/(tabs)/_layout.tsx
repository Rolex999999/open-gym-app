import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router/js-tabs';
import type { ComponentProps } from 'react';

import { ADD_TAB, PillTabBar } from '@/components/PillTabBar';
import { t } from '@/i18n';
import { RunningBar } from '@/screens/workout/RunningBar';

type IconName = ComponentProps<typeof Ionicons>['name'];

const tab = (title: string, icon: IconName) => ({
  title,
  tabBarIcon: ({ color, size }: { color: unknown; size: number }) => (
    <Ionicons name={icon} color={color as string} size={size} />
  ),
});

export default function TabLayout() {
  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={(props) => <PillTabBar {...props} above={<RunningBar />} />}>
      <Tabs.Screen name="index" options={tab(t('Today'), 'today')} />
      <Tabs.Screen name="diary" options={tab(t('Diary'), 'book')} />
      <Tabs.Screen name="workout" options={tab(t('Workout##tab'), 'barbell')} />
      <Tabs.Screen name="progress" options={tab(t('Progress'), 'bar-chart')} />
      <Tabs.Screen name="chat" options={tab(t('Chat'), 'chatbubble')} />
      {/* The bar shows this one as a round button at the end. */}
      <Tabs.Screen name={ADD_TAB} options={tab(t('Add'), 'add')} />
    </Tabs>
  );
}
