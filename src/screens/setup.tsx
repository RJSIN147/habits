import { router } from 'expo-router';
import { ScrollView, StyleSheet } from 'react-native';

import type { PermissionKind } from '../../modules/habits-blocker/src/HabitsBlocker.types';
import { blocker } from '../../modules/habits-blocker/src/HabitsBlockerModule';
import { Button, Card, Text } from '@/components/ui';
import { Space } from '@/constants/theme';
import { useBlocker } from '@/hooks/use-blocker';

const STEPS: { kind: PermissionKind; title: string; why: string; required?: boolean }[] = [
  {
    kind: 'usage',
    title: 'Usage access',
    why: 'Lets Habits see which app is open and add up your screen time. This stays on your phone.',
    required: true,
  },
  {
    kind: 'overlay',
    title: 'Appear on top',
    why: 'Lets Habits cover an app you have paused.',
    required: true,
  },
  {
    kind: 'alarms',
    title: 'Alarms and reminders',
    why: 'Starts your schedules on time. Without it they can be late.',
  },
  {
    kind: 'notifications',
    title: 'Notifications',
    why: 'Shows the time left while a session is running.',
  },
  {
    kind: 'battery',
    title: 'Unrestricted battery',
    why: 'Stops your phone from closing Habits mid-session. In App info, open Battery and choose Unrestricted.',
  },
];

export function Setup() {
  const { permissions, ready } = useBlocker();
  return (
    <ScrollView contentContainerStyle={styles.page}>
      {STEPS.map((step) => (
        <Card key={step.kind}>
          <Text kind="heading">{step.title}</Text>
          <Text muted>{step.why}</Text>
          {permissions[step.kind] ? (
            <Text style={styles.on}>✓ On</Text>
          ) : (
            <Button
              kind={step.required ? 'primary' : 'quiet'}
              label={step.required ? 'Turn on' : 'Turn on (recommended)'}
              onPress={() => blocker.openPermission(step.kind)}
            />
          )}
        </Card>
      ))}
      {ready && <Button label="Done" onPress={() => router.back()} />}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: Space.md, paddingBottom: 64, gap: Space.md },
  on: { fontWeight: '700' },
});
