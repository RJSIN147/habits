import { router } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Biscuit } from '@/components/biscuit';
import { Icon, type IconName } from '@/components/icon';
import { Button, Text, useBrightBar } from '@/components/ui';
import { Brights, INK, Radius, Space } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

const POINTS: { icon: IconName; color: string; text: string }[] = [
  { icon: 'pause', color: '#19C99A', text: 'Pick the apps that eat your day. I will pause them.' },
  { icon: 'bolt', color: '#FFCB2E', text: 'Finish sessions to earn XP, badges and streaks.' },
  { icon: 'lock', color: '#FF7A70', text: 'Your apps and screen time stay on this phone.' },
];

export function Welcome() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { fill, soft, ink } = Brights.sun;
  useBrightBar('sun');
  return (
    <View style={[styles.page, { backgroundColor: fill }]}>
      <ScrollView contentContainerStyle={[styles.scroll, { paddingTop: insets.top + Space.lg }]}>
        <View style={styles.top}>
          <View style={[styles.spot, { backgroundColor: soft }]} />
          <Text kind="title" color={ink} accessibilityRole="header" style={styles.center}>{"Hi, I'm Biscuit"}</Text>
          <Text color={ink} style={styles.line}>I help you put the phone down. Calmly.</Text>
          <Biscuit mood="ready" size={220} style={styles.biscuit} />
        </View>
        <View style={[styles.panel, { backgroundColor: theme.surface, paddingBottom: insets.bottom + Space.lg }]}>
          {POINTS.map((p) => (
            <View key={p.icon} style={styles.point}>
              <View style={[styles.icon, { backgroundColor: p.color }]}>
                <Icon name={p.icon} color={INK} />
              </View>
              <Text style={styles.text}>{p.text}</Text>
            </View>
          ))}
          <Button kind="go" label="Let's set up" onPress={() => router.replace('/setup')} />
          <Button kind="plain" label="Look around first" onPress={() => router.back()} />
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  scroll: { flexGrow: 1, justifyContent: 'space-between' },
  top: { flexGrow: 1, alignItems: 'center', paddingHorizontal: Space.lg, paddingBottom: Radius.lg, gap: Space.xs, overflow: 'hidden' },
  spot: { position: 'absolute', width: 440, height: 440, borderRadius: 220, top: 110 },
  center: { textAlign: 'center' },
  line: { textAlign: 'center', fontWeight: '500', fontSize: 18, lineHeight: 24 },
  biscuit: { marginTop: 'auto', paddingTop: Space.lg, marginBottom: -20 },
  panel: { marginTop: -Radius.lg, borderTopLeftRadius: Radius.lg, borderTopRightRadius: Radius.lg, padding: Space.lg, gap: Space.md },
  point: { flexDirection: 'row', alignItems: 'center', gap: Space.md },
  icon: { width: 48, height: 48, borderRadius: Radius.md, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, fontWeight: '500' },
});
