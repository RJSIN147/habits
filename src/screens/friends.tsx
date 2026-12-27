import { router, useFocusEffect } from 'expo-router';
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
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (work: () => Promise<{ error: { message: string } | null }>, then?: () => void) => {
    setBusy(true);
    setError(null);
    try {
      const result = await work();
      if (result.error) setError(friendly(result.error.message));
      else then?.();
    } catch (e) {
      setError(friendly(message(e)));
    } finally {
      setBusy(false);
    }
  };
  const address = email.trim();
  const send = () =>
    run(
      () => server.auth.signInWithOtp({ email: address, options: { emailRedirectTo: SIGN_IN_LINK } }),
      () => setSentTo(address)
    );

  if (sentTo) {
    return (
      <Card>
        <Text kind="heading">Check your email</Text>
        <Text muted>{`We sent a message to ${sentTo}. Enter the code from it, or open its link on this phone.`}</Text>
        <Field label="Code" value={code} onChangeText={setCode} keyboardType="number-pad" autoComplete="one-time-code" maxLength={10} />
        {error && <Text accessibilityLiveRegion="polite">{error}</Text>}
        <Button
          label="Sign in"
          disabled={busy || code.trim().length < 6}
          onPress={() => run(() => server.auth.verifyOtp({ email: sentTo, token: code.trim(), type: 'email' }))}
        />
        <Button kind="quiet" label="Use a different email" onPress={() => { setSentTo(null); setCode(''); setError(null); }} />
      </Card>
    );
  }
  return (
    <Card>
      <Text kind="heading">Do this with friends</Text>
      <Text muted>
        Compare weekly XP in private groups and on the leaderboard. Others see your username and XP. Your apps and
        screen time stay on this phone.
      </Text>
      <Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
      {error && <Text accessibilityLiveRegion="polite">{error}</Text>}
      <Button label={busy ? 'Sending…' : 'Email me a code'} disabled={busy || !/^\S+@\S+\.\S+$/.test(address)} onPress={send} />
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
