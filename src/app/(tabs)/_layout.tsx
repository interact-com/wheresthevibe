import { router } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { useEffect } from 'react';
import type { ColorValue } from 'react-native';

import { Icon, type IconName } from '@/components/Icon';
import { takePendingRedirect } from '@/lib/pendingRedirect';
import { colors, fonts } from '@/theme';

const icon =
  (name: IconName) =>
  ({ color }: { color: ColorValue }) => <Icon name={name} color={typeof color === 'string' ? color : colors.muted} />;

export default function TabsLayout() {
  // The tabs mount right after sign-in: finish what a link opened while signed out (e.g. a door-team link).
  useEffect(() => {
    const path = takePendingRedirect();
    if (path) router.push(path as never);
  }, []);
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: { backgroundColor: colors.tabBar, borderTopColor: colors.divider },
        tabBarLabelStyle: { fontFamily: fonts.medium, fontSize: 11 },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Discover', tabBarIcon: icon('compass') }} />
      <Tabs.Screen name="tickets" options={{ title: 'Tickets', tabBarIcon: icon('ticket') }} />
      <Tabs.Screen name="host" options={{ title: 'Host', tabBarIcon: icon('plus') }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile', tabBarIcon: icon('user') }} />
    </Tabs>
  );
}
