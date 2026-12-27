import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';

import { blocker } from '../../modules/habits-blocker/src/HabitsBlockerModule';
import { Dialog } from '@/components/dialog';
import { Button, Card, Field, Row, Text, Toggle } from '@/components/ui';
import { Space } from '@/constants/theme';
import { useAccount, type Profile } from '@/hooks/use-account';
import { call, server } from '@/utils/server';

const failed = (e: unknown) => Dialog.alert('That did not work', e instanceof Error ? e.message : String(e));

export function AccountScreen() {
  const { account, reload } = useAccount();
  return (
    <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
      {account.status === 'ready' ? (
        <Manage key={account.profile.username} userId={account.userId} profile={account.profile} email={account.email} reload={reload} />
      ) : (
        <Text muted>{account.status === 'error' ? account.message : account.status === 'loading' ? 'Loading…' : 'You are signed out.'}</Text>
      )}
    </ScrollView>
  );
}

function Manage({ userId, profile, email, reload }: { userId: string; profile: Profile; email?: string; reload: () => void }) {
  const [name, setName] = useState(profile.username);
  const signOut = async () => {
    // Only this phone. It works offline too.
    const { error } = await server.auth.signOut({ scope: 'local' });
    if (error) failed(error);
    else router.back();
  };
  const remove = () =>
    Dialog.alert('Delete your account?', 'This removes your username, groups, sessions and XP for good. Screen time, your goal and your limits stay on this phone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete account', style: 'destructive', onPress: () => call('delete_account').then(() => blocker.deleteSessions(userId)).then(signOut).catch(failed) },
    ]);
  return (
    <>
      <Card>
        <Field label="Username" value={name} onChangeText={setName} autoCapitalize="none" autoCorrect={false} maxLength={20} />
        <Button
          label="Save username"
          disabled={name.trim() === profile.username || name.trim().length < 3}
          onPress={() => call('set_username', { new_name: name }).then(reload, failed)}
        />
      </Card>
      <Card>
        <Row
          title="Show me on the leaderboard"
          detail="Your groups can always see you."
          right={
            <Toggle
              accessibilityLabel="Show me on the leaderboard"
              value={profile.on_leaderboard}
              onValueChange={(visible) => call('set_leaderboard_visibility', { visible }).then(reload, failed)}
            />
          }
        />
      </Card>
      {email && <Text muted>{`Signed in as ${email}`}</Text>}
      <Button kind="quiet" label="Sign out" onPress={signOut} />
      <Button kind="danger" label="Delete account" onPress={remove} />
    </>
  );
}

const styles = StyleSheet.create({ page: { padding: Space.md, paddingBottom: 64, gap: Space.md } });
