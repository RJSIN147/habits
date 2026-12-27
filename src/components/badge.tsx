import { Pressable, StyleSheet, View } from 'react-native';

import { Dialog } from '@/components/dialog';
import { Icon, type IconName } from '@/components/icon';
import { Text } from '@/components/ui';
import { INK, Space } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { Milestone } from '@/utils/progress';

const LOOKS: Record<string, { icon: IconName; color: string; edge: string }> = {
  first: { icon: 'pause', color: '#FFCB2E', edge: '#D69A00' },
  locked: { icon: 'key', color: '#FF7A70', edge: '#C9443A' },
  early: { icon: 'wb_sunny', color: '#FF9F5A', edge: '#CC6A24' },
  'ten-hours': { icon: 'hourglass_top', color: '#48D8B2', edge: '#129A75' },
  week: { icon: 'local_fire_department', color: '#FF8A3D', edge: '#C75A14' },
  fifty: { icon: 'star', color: '#8FB4FF', edge: '#4F7AD6' },
  month: { icon: 'emoji_events', color: '#C9A5FF', edge: '#8D5FD6' },
};

/** A medal. Tapping it says how to earn it. */
export function Badge({ badge, ink }: { badge: Milestone; ink?: string }) {
  const theme = useTheme();
  const earned = badge.value >= badge.target;
  const { icon, color, edge } = LOOKS[badge.id] ?? LOOKS.fifty;
  const status = earned ? 'Earned' : `${badge.value} of ${badge.target}`;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${badge.title}. ${badge.detail}. ${status}`}
      onPress={() => Dialog.alert(badge.title, `${badge.detail}. ${earned ? 'You have this one!' : `${status} so far.`}`, undefined, earned ? 'done' : 'ready')}
      style={({ pressed }) => [styles.badge, { transform: [{ scale: pressed ? 0.94 : 1 }] }]}>
      <View style={[styles.edge, { backgroundColor: earned ? edge : theme.background }]}>
        <View style={[styles.medal, { backgroundColor: earned ? color : theme.surfaceStrong }]}>
          <Icon name={icon} color={earned ? INK : theme.textMuted} size={32} />
        </View>
      </View>
      <Text kind="small" color={ink} style={styles.title}>{badge.title}</Text>
      {!earned && <Text kind="small" muted style={styles.count}>{status}</Text>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  badge: { width: '33.33%', alignItems: 'center', paddingVertical: Space.sm, paddingHorizontal: 2 },
  edge: { borderRadius: 26, paddingBottom: 6, marginBottom: Space.sm },
  medal: { width: 72, height: 72, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  title: { fontWeight: '700', textAlign: 'center', lineHeight: 18 },
  count: { textAlign: 'center' },
});
