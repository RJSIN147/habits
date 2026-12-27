import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSyncExternalStore } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { Celebration } from '@/components/celebration';
import { DialogHost } from '@/components/dialog';
import { FONT } from '@/constants/theme';
import { statusBarStyle, subscribeStatusBar } from '@/utils/status-bar';
import { useServerSync } from '@/hooks/use-account';
import { useTheme } from '@/hooks/use-theme';

export default function RootLayout() {
  const theme = useTheme();
  const bar = useSyncExternalStore(subscribeStatusBar, statusBarStyle);
  useServerSync();
  return (
    <GestureHandlerRootView>
      <StatusBar style={bar} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: theme.background },
          headerTintColor: theme.text,
          headerTitleStyle: { fontFamily: FONT, fontWeight: '700' },
          headerShadowVisible: false,
          contentStyle: { backgroundColor: theme.background },
        }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="welcome" options={{ headerShown: false, animation: 'fade' }} />
        <Stack.Screen name="settings" options={{ title: 'Settings' }} />
        <Stack.Screen name="setup" options={{ title: 'Set up blocking' }} />
        <Stack.Screen name="apps" options={{ title: 'Choose apps' }} />
        <Stack.Screen name="group/[id]" options={{ title: 'Group' }} />
        <Stack.Screen name="account" options={{ title: 'Account' }} />
        <Stack.Screen name="sign-in" options={{ title: 'Sign in' }} />
        <Stack.Screen name="goal" options={{ title: 'Goal and reminders' }} />
        <Stack.Screen name="limit" options={{ title: 'App limit' }} />
        <Stack.Screen name="schedule/[id]" options={{ title: 'Schedule' }} />
      </Stack>
      <Celebration />
      <DialogHost />
    </GestureHandlerRootView>
  );
}
