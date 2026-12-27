import { useSyncExternalStore } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';

import { Biscuit, type Mood } from '@/components/biscuit';
import { Button, Text } from '@/components/ui';
import { Radius, Space } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type Choice = { text: string; style?: 'default' | 'cancel' | 'destructive'; onPress?: () => void };
type Ask = { title: string; message?: string; choices: Choice[]; mood: Mood };

let queue: Ask[] = [];
const listeners = new Set<() => void>();
const change = (next: Ask[]) => {
  queue = next;
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

/** Shows a message in the app's own style. Takes the same arguments as React Native's Alert. */
export const Dialog = {
  alert(title: string, message?: string, choices: Choice[] = [{ text: 'OK' }], mood: Mood = 'stop') {
    change([...queue, { title, message, choices, mood }]);
  },
};

/** Draws the dialogs. Rendered once, in the root layout. */
export function DialogHost() {
  const theme = useTheme();
  const ask = useSyncExternalStore(subscribe, () => queue[0]);
  const close = (choice?: Choice) => {
    change(queue.slice(1));
    choice?.onPress?.();
  };
  const dismiss = () => close(ask?.choices.find((c) => c.style === 'cancel'));
  // The safe choice stands out when the other one gives something up. Otherwise cancel is last and quiet.
  const risky = !!ask?.choices.some((c) => c.style === 'destructive');
  const choices = [...(ask?.choices ?? [])].sort(
    (a, b) => (risky ? -1 : 1) * (Number(a.style === 'cancel') - Number(b.style === 'cancel'))
  );
  return (
    <Modal visible={!!ask} transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={dismiss}>
      <View style={styles.back}>
        <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={dismiss} />
        {ask && (
          <View accessibilityViewIsModal style={styles.stack}>
            <Biscuit mood={ask.mood} size={124} style={styles.biscuit} />
            <View style={[styles.box, { backgroundColor: theme.surface }]}>
              <Text kind="heading" accessibilityRole="header" style={styles.center}>{ask.title}</Text>
              {ask.message ? <Text muted style={styles.center}>{ask.message}</Text> : null}
              <View style={styles.choices}>
                {choices.map((c) => (
                  <Button
                    key={c.text}
                    label={c.text}
                    kind={c.style === 'destructive' || (c.style === 'cancel' && !risky && choices.length > 1) ? 'plain' : 'primary'}
                    color={c.style === 'destructive' ? theme.danger : undefined}
                    onPress={() => close(c)}
                  />
                ))}
              </View>
            </View>
          </View>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  back: { flex: 1, backgroundColor: 'rgba(18, 13, 46, 0.72)', justifyContent: 'center', padding: Space.lg },
  stack: { width: '100%', maxWidth: 420, alignSelf: 'center' },
  biscuit: { alignSelf: 'center', marginBottom: -26, zIndex: 1 },
  box: { borderRadius: Radius.lg, padding: Space.lg, paddingTop: Space.xl + Space.sm, gap: Space.sm },
  center: { textAlign: 'center' },
  choices: { gap: Space.sm, marginTop: Space.md },
});
