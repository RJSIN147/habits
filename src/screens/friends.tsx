import { router, useFocusEffect } from 'expo-router';
import { openAuthSessionAsync } from 'expo-web-browser';
import { useCallback, useState } from 'react';
import { StyleSheet } from 'react-native';

import { Ranking } from '@/components/ranking';
import { Button, Card, Field, Row, TabPage, Text } from '@/components/ui';
import { useAccount } from '@/hooks/use-account';
import { call, friendly, server, SIGN_IN_LINK, syncSessions, type Group, type Rank } from '@/utils/server';

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

export function Friends() {
  const { account, reload } = useAccount();
  return (
    <TabPage title="Friends">
      {account.status === 'loading' && <Text muted>Loading…</Text>}
      {account.status === 'error' && (
        <Card>
          <Text>{account.message}</Text>
          <Button label="Try again" onPress={reload} />
        </Card>
      )}
      {account.status === 'signedOut' && <SignIn />}
      {account.status === 'needsName' && <ChooseName onDone={reload} />}
      {account.status === 'ready' && <Community userId={account.userId} username={account.profile.username} />}
    </TabPage>
  );
}

function SignIn() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const open = async () => {
    setBusy(true);
    setError(null);
    try {
      const { data, error: problem } = await server.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: SIGN_IN_LINK, skipBrowserRedirect: true, queryParams: { prompt: 'select_account' } },
      });
      if (problem) throw problem;
      // Google returns to the sign-in screen, which finishes the job.
      await openAuthSessionAsync(data.url, SIGN_IN_LINK);
    } catch (e) {
      setError(friendly(message(e)));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card>
      <Text kind="heading">Do this with friends</Text>
      <Text muted>
        Compare weekly XP in private groups and on the leaderboard. Others see your username and XP. Your apps and
        screen time stay on this phone.
      </Text>
      {error && <Text accessibilityLiveRegion="polite">{error}</Text>}
      <Button label={busy ? 'Opening Google…' : 'Continue with Google'} disabled={busy} onPress={open} />
    </Card>
  );
}

function ChooseName({ onDone }: { onDone: () => void }) {
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  return (
    <Card>
      <Text kind="heading">Choose a username</Text>
      <Text muted>This is what other people see. Use 3 to 20 letters, numbers or underscores.</Text>
      <Field label="Username" value={name} onChangeText={setName} autoCapitalize="none" autoCorrect={false} maxLength={20} />
      {error && <Text accessibilityLiveRegion="polite">{error}</Text>}
      <Button
        label="Continue"
        disabled={name.trim().length < 3}
        onPress={() => call('set_username', { new_name: name }).then(onDone, (e) => setError(message(e)))}
      />
    </Card>
  );
}

function Community({ userId, username }: { userId: string; username: string }) {
  const [data, setData] = useState<{ ranks: Rank[]; groups: Group[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      await syncSessions(userId);
      const [ranks, groups] = await Promise.all([call<Rank[]>('weekly_leaderboard'), call<Group[]>('my_groups')]);
      setData({ ranks, groups });
      setError(null);
    } catch (e) {
      setError(message(e));
    }
  }, [userId]);
  useFocusEffect(useCallback(() => void load(), [load]));

  const enter = (name: 'create_group' | 'join_group', args: Record<string, string>) =>
    call<string>(name, args).then(
      (id) => {
        setText('');
        setFormError(null);
        router.push({ pathname: '/group/[id]', params: { id } });
      },
      (e) => setFormError(message(e))
    );

  return (
    <>
      {error && (
        <Card>
          <Text>{error}</Text>
          <Button label="Try again" onPress={load} />
        </Card>
      )}
      {!data && !error && <Text muted>Loading…</Text>}
      {data && (
        <Card>
          <Text kind="heading">Your groups</Text>
          {data.groups.map((g) => (
            <Row
              key={g.id}
              title={g.name}
              detail={g.members === 1 ? 'Just you so far' : `${g.members} people`}
              right={<Text style={styles.link}>Open</Text>}
              onPress={() => router.push({ pathname: '/group/[id]', params: { id: g.id } })}
            />
          ))}
          <Field label="Group name or invite code" value={text} onChangeText={setText} maxLength={30} />
          {formError && <Text accessibilityLiveRegion="polite">{formError}</Text>}
          <Button label="Join with this code" disabled={!text.trim()} onPress={() => enter('join_group', { code: text })} />
          <Button kind="quiet" label="Create a group with this name" disabled={!text.trim()} onPress={() => enter('create_group', { group_name: text })} />
        </Card>
      )}
      {data && (
        <Card>
          <Text kind="heading">This week, everyone</Text>
          {data.ranks.length === 0 ? (
            <Text muted>No one has finished a session yet this week. Yours could be the first.</Text>
          ) : (
            <Ranking rows={data.ranks} onChanged={load} />
          )}
          <Text kind="small" muted>Counts XP from finished sessions. Starts again every Monday.</Text>
        </Card>
      )}
      <Card>
        <Row title={username} detail="Username, privacy and account" right={<Text style={styles.link}>Manage</Text>} onPress={() => router.push('/account')} />
      </Card>
    </>
  );
}

const styles = StyleSheet.create({ link: { fontWeight: '600', textDecorationLine: 'underline' } });
