import { Pressable, StyleSheet, View } from 'react-native';

import { Dialog } from '@/components/dialog';
import { Text } from '@/components/ui';
import { Radius, Space } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { call, type Rank } from '@/utils/server';

const failed = (e: unknown) => Dialog.alert('That did not work', e instanceof Error ? e.message : String(e));

/** A weekly XP ranking. Tapping someone else offers to block or report them. */
export function Ranking({
  rows,
  onChanged,
  onRemove,
}: {
  rows: Rank[];
  onChanged: () => void;
  onRemove?: (row: Rank) => void;
}) {
  const theme = useTheme();
  const options = (row: Rank) =>
    Dialog.alert(row.username, onRemove ? 'Removing someone also changes the invite code.' : undefined, [
      {
        text: 'Block',
        onPress: () => call('block_user', { target: row.user_id }).then(onChanged, failed),
      },
      onRemove
        ? { text: 'Remove from group', style: 'destructive', onPress: () => onRemove(row) }
        : {
            text: 'Report username',
            onPress: () =>
              call('report_user', { target: row.user_id }).then(() => Dialog.alert('Thanks, we got your report.'), failed),
          },
      { text: 'Cancel', style: 'cancel' },
    ], 'ready');

  return (
    <View>
      {rows.map((row) => (
        <Pressable
          key={row.user_id}
          disabled={row.is_me}
          accessibilityRole={row.is_me ? undefined : 'button'}
          accessibilityLabel={`Place ${row.place}, ${row.username}${row.is_me ? ', you' : ''}, ${row.xp} XP`}
          onPress={() => options(row)}
          style={[styles.row, row.is_me && { backgroundColor: theme.surfaceStrong }]}>
          <Text muted style={styles.place}>{row.place}</Text>
          <Text style={styles.name} numberOfLines={1}>{row.is_me ? `${row.username} (you)` : row.username}</Text>
          <Text style={styles.xp}>{`${row.xp} XP`}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Space.sm, minHeight: 48, paddingHorizontal: Space.sm, borderRadius: Radius.md },
  place: { width: 32, fontVariant: ['tabular-nums'] },
  name: { flex: 1, fontWeight: '700' },
  xp: { fontVariant: ['tabular-nums'] },
});
