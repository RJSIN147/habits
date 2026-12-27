import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { useServerSync } from '@/hooks/use-account';
import { useTheme } from '@/hooks/use-theme';

export default function RootLayout() {
  const theme = useTheme();
  useServerSync();
  return (
    <>
      <StatusBar style="auto" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: theme.background },
          headerTintColor: theme.text,
          headerShadowVisible: false,
          contentStyle: { backgroundColor: theme.background },
        }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="setup" options={{ title: 'Set up blocking' }} />
        <Stack.Screen name="apps" options={{ title: 'Choose apps' }} />
        <Stack.Screen name="group/[id]" options={{ title: 'Group' }} />
        <Stack.Screen name="account" options={{ title: 'Account' }} />
        <Stack.Screen name="sign-in" options={{ title: 'Sign in' }} />
        <Stack.Screen name="goal" options={{ title: 'Goal and reminders' }} />
        <Stack.Screen name="limit" options={{ title: 'App limit' }} />
        <Stack.Screen name="schedule/[id]" options={{ title: 'Schedule' }} />
      </Stack>
    </>
  );
}
