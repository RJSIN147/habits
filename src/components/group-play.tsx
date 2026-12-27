import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { blocker, getBlockerState } from '../../modules/habits-blocker/src/HabitsBlockerModule';
import { Dialog } from '@/components/dialog';
import { Button, Card, Chip, Meter, Row, Stepper, Text } from '@/components/ui';
import { Space } from '@/constants/theme';
import { useRemaining } from '@/hooks/use-blocker';
import { countdown, duration } from '@/utils/format';
import { getSelection } from '@/utils/selection';
import { call, rememberGroupSession } from '@/utils/server';

type Person = { userId: string; username: string; isMe: boolean };
type GroupSession = {
  id: string;
  leftMs: number;
  people: (Person & { status: 'in' | 'left' | 'finished'; cheers: number; cheered: boolean })[];
};
type Challenge = {
  id: string;
  minutes: number;
  leftMs: number;
  canDelete: boolean;
  people: (Person & { minutes: number })[];
};

const text = (e: unknown) => (e instanceof Error ? e.message : String(e));
const failed = (e: unknown) => Dialog.alert('That did not work', text(e));
const STATUS = { in: 'Focusing', left: 'Left early', finished: 'Finished' } as const;
const REFRESH_MS = 10_000;

/** What stops this phone from starting a session right now, if anything. */
function obstacle(): string | null {
  const { usage, overlay } = blocker.getPermissions();
  if (!usage || !overlay) return 'Finish setup on the Focus tab first.';
  if (getBlockerState().active) return 'Your current session has to end first.';
  const { mode, packages } = getSelection();
  return mode === 'chosen' && packages.length === 0 ? 'Choose apps to pause on the Focus tab first.' : null;
}

async function startHere(id: string, leftMs: number) {
  try {
    await blocker.startSession({
      name: 'Group session', ...getSelection(), beast: false, minutes: leftMs / 60_000, breakMinutes: 0,
    });
    rememberGroupSession(id, leftMs);
  } catch (e) {
    // Do not leave the group waiting for someone who never started.
    await call('leave_group_session', { target: id }).catch(() => {});
    throw e;
  }
}

/** Sessions and challenges for one group. Refreshes while the screen is open. */
export function GroupPlay({ groupId }: { groupId: string }) {
  const [data, setData] = useState<{ session: GroupSession | null; challenges: Challenge[]; readAt: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      const [session, challenges] = await Promise.all([
        call<GroupSession | null>('group_session', { target: groupId }),
        call<Challenge[]>('group_challenges', { target: groupId }),
      ]);
      setData({ session, challenges, readAt: performance.now() });
      setError(null);
    } catch (e) {
      setError(text(e));
    }
  }, [groupId]);
  useFocusEffect(
    useCallback(() => {
      load();
      const timer = setInterval(load, REFRESH_MS);
      return () => clearInterval(timer);
    }, [load])
  );
  if (!data) return error ? <Card><Text muted>{error}</Text></Card> : null;
  return (
    <>
      <Together groupId={groupId} session={data.session} readAt={data.readAt} reload={load} />
      <Challenges groupId={groupId} challenges={data.challenges} reload={load} />
    </>
  );
}

function Together({ groupId, session, readAt, reload }: {
  groupId: string; session: GroupSession | null; readAt: number; reload: () => Promise<void>;
}) {
  const [minutes, setMinutes] = useState(25);
  const [busy, setBusy] = useState(false);
  const left = useRemaining(session?.leftMs ?? 0, readAt);
  const running = session !== null && left > 0;
  const mine = session?.people.find((p) => p.isMe);

  const run = async (work: () => Promise<void>) => {
    const problem = obstacle();
    if (problem) return Dialog.alert('Not yet', problem);
    setBusy(true);
    try {
      await work();
    } catch (e) {
      failed(e);
    } finally {
      setBusy(false);
      reload();
    }
  };
  const start = () =>
    run(async () => startHere(await call<string>('start_group_session', { target: groupId, minutes }), minutes * 60_000));
  const join = () =>
    run(async () => startHere(session!.id, await call<number>('join_group_session', { target: session!.id })));

  return (
    <Card>
      <Text kind="heading">{running ? 'Focusing together' : 'Focus together'}</Text>
      {running && <Text style={styles.timer} accessibilityLabel={`${duration(left)} left`}>{countdown(left)}</Text>}
      {session?.people.map((p) => (
        <Row
          key={p.userId}
          title={p.isMe ? `${p.username} (you)` : p.username}
          detail={`${STATUS[p.status]}${p.cheers > 0 ? `, ${p.cheers} ${p.cheers === 1 ? 'cheer' : 'cheers'}` : ''}`}
          right={
            !p.isMe && p.status !== 'left' ? (
              <Chip
                label={p.cheered ? 'Cheered' : 'Cheer'}
                accessibilityLabel={p.cheered ? `You cheered for ${p.username}` : `Cheer for ${p.username}`}
                selected={p.cheered}
                onPress={() => {
                  if (!p.cheered) call('cheer', { target: session.id, person: p.userId }).then(reload, failed);
                }}
              />
            ) : undefined
          }
        />
      ))}
      {running ? (
        mine?.status !== 'in' && left > 60_000 && <Button label="Join in" disabled={busy} onPress={join} />
      ) : (
        <>
          <Text muted>Everyone pauses their own apps and finishes at the same time.</Text>
          <View style={styles.wrap}>
            {[15, 25, 45, 60].map((m) => (
              <Chip key={m} label={duration(m * 60_000)} selected={m === minutes} onPress={() => setMinutes(m)} />
            ))}
          </View>
          <Button label="Start a group session" disabled={busy} onPress={start} />
        </>
      )}
    </Card>
  );
}

function timeLeft(ms: number) {
  const days = Math.ceil(ms / 86_400_000);
  if (ms <= 0) return 'Ended';
  return ms > 86_400_000 ? `${days} days left` : `${duration(ms)} left`;
}

function Challenges({ groupId, challenges, reload }: { groupId: string; challenges: Challenge[]; reload: () => Promise<void> }) {
  const [adding, setAdding] = useState(false);
  const [hours, setHours] = useState(5);
  const [days, setDays] = useState(7);
  const create = () =>
    call('create_challenge', { target: groupId, minutes: hours * 60, days }).then(() => {
      setAdding(false);
      reload();
    }, failed);
  const remove = (c: Challenge) =>
    Dialog.alert('Remove this challenge?', 'It goes away for everyone in the group.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => call('delete_challenge', { target: c.id }).then(reload, failed) },
    ]);
  return (
    <Card>
      <Text kind="heading">Challenges</Text>
      {challenges.length === 0 && !adding && (
        <Text muted>Set a focus target for the group and see who reaches it.</Text>
      )}
      {challenges.map((c) => (
        <View key={c.id} style={styles.challenge}>
          <Row
            title={`Focus for ${duration(c.minutes * 60_000)}`}
            detail={timeLeft(c.leftMs)}
            right={c.canDelete ? <Chip label="Remove" selected={false} onPress={() => remove(c)} /> : undefined}
          />
          {c.people.map((p) => (
            <View key={p.userId} style={styles.person}>
              <View style={styles.line}>
                <Text kind="small" style={styles.fill} numberOfLines={1}>{p.isMe ? `${p.username} (you)` : p.username}</Text>
                <Text kind="small" muted>{p.minutes >= c.minutes ? 'Reached it' : duration(p.minutes * 60_000)}</Text>
              </View>
              <Meter value={p.minutes / c.minutes} label={`${p.username}'s progress`} />
            </View>
          ))}
        </View>
      ))}
      {adding ? (
        <>
          <Stepper label="Focus time" value={hours} min={1} max={100} format={(h) => `${h}h`} onChange={setHours} />
          <Stepper label="Days to do it" value={days} min={1} max={30} onChange={setDays} />
          <Button label="Create challenge" onPress={create} />
          <Button kind="quiet" label="Cancel" onPress={() => setAdding(false)} />
        </>
      ) : (
        <Button kind="quiet" label="New challenge" onPress={() => setAdding(true)} />
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  timer: { fontSize: 44, lineHeight: 52, fontWeight: '700', letterSpacing: -1, fontVariant: ['tabular-nums'] },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: Space.sm },
  challenge: { gap: Space.sm },
  person: { gap: Space.xs },
  line: { flexDirection: 'row', gap: Space.sm },
  fill: { flex: 1 },
});
