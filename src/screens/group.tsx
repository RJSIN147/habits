import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, Share, StyleSheet } from 'react-native';

import { GroupPlay } from '@/components/group-play';
import { Ranking } from '@/components/ranking';
import { Dialog } from '@/components/dialog';
import { Button, Card, Text } from '@/components/ui';
import { Space } from '@/constants/theme';
import { call, type Group, type Rank } from '@/utils/server';

const failed = (e: unknown) => Dialog.alert('That did not work', e instanceof Error ? e.message : String(e));

export function GroupScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [data, setData] = useState<{ group: Group; ranks: Rank[] } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [groups, ranks] = await Promise.all([
        call<Group[]>('my_groups'),
        call<Rank[]>('group_leaderboard', { target: id }),
      ]);
      const group = groups.find((g) => g.id === id);
      if (!group) throw new Error('You are not in that group.');
      setData({ group, ranks });
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [id]);
  useFocusEffect(useCallback(() => void load(), [load]));

  if (!data) {
    return (
      <ScrollView contentContainerStyle={styles.page}>
        <Text muted>{error ?? 'Loading…'}</Text>
        {error && <Button label="Try again" onPress={load} />}
      </ScrollView>
    );
  }
  const { group, ranks } = data;
  const leave = () =>
    Dialog.alert(`Leave ${group.name}?`, group.is_owner ? 'If other people are in the group, one of them becomes the owner. If not, the group is deleted.' : undefined, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Leave', style: 'destructive', onPress: () => call('leave_group', { target: id }).then(() => router.back(), failed) },
    ]);
  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Text kind="title">{group.name}</Text>
      <Card>
        <Text muted>Invite code</Text>
        <Text selectable style={styles.code}>{group.invite_code}</Text>
        <Button
          label="Share invite"
          onPress={() => Share.share({ message: `Join "${group.name}" in Habits. Open the Friends tab and enter this code: ${group.invite_code}` }).catch(failed)}
        />
      </Card>
      <GroupPlay groupId={id} />
      <Card>
        <Text kind="heading">This week</Text>
        <Ranking
          rows={ranks}
          onChanged={load}
          onRemove={
            group.is_owner
              ? (row) => call('remove_member', { target: id, member: row.user_id }).then(load, failed)
              : undefined
          }
        />
      </Card>
      {!group.is_owner && (
        <Button
          kind="quiet"
          label="Report group name"
          onPress={() => call('report_group', { target: id }).then(() => Dialog.alert('Thanks, we got your report.'), failed)}
        />
      )}
      <Button kind="danger" label="Leave group" onPress={leave} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: Space.md, paddingBottom: 64, gap: Space.md },
  code: { fontSize: 28, lineHeight: 34, fontWeight: '700', letterSpacing: 2 },
});
