import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, StyleSheet, Switch, View } from 'react-native';

import type { ActiveSession } from '../../modules/habits-blocker/src/HabitsBlocker.types';
import { blocker } from '../../modules/habits-blocker/src/HabitsBlockerModule';
import { Button, Card, Chip, Meter, Row, TabPage, Text } from '@/components/ui';
import { Space } from '@/constants/theme';
import { useBlocker, useEarnsXp, useRemaining, useSelection, useTodayUsage } from '@/hooks/use-blocker';
import { countdown, duration, NO_XP } from '@/utils/format';

const LENGTHS = [5, 15, 25, 45, 60, 90, 120];

const showError = (title: string) => (e: unknown) =>
  Alert.alert(title, e instanceof Error ? e.message : String(e));

export function Focus() {
  const state = useBlocker();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useFocusEffect(useCallback(() => state.refresh(), []));
  return (
    <TabPage title={state.active ? state.active.name : 'Time for you'}>
      {!state.ready && (
        <Card>
          <Text kind="heading">Finish setup to block apps</Text>
          <Text muted>Android needs your permission before Habits can pause other apps.</Text>
          <Button label="Continue setup" onPress={() => router.push('/setup')} />
        </Card>
      )}
      {state.lastError && state.active && (
        <Card>
          <Text kind="heading">Blocking did not start</Text>
          <Text muted>Android stopped Habits from starting in the background. Opening the app usually fixes it.</Text>
          <Text kind="small" muted>{state.lastError}</Text>
        </Card>
      )}
      {state.active ? (
        <Running session={state.active} readAt={state.readAt} />
      ) : (
        <NewSession ready={state.ready} />
      )}
      <Today enabled={state.permissions.usage} goalMinutes={state.goalMinutes} />
    </TabPage>
  );
}

function Running({ session, readAt }: { session: ActiveSession; readAt: number }) {
  const left = useRemaining(session.remainingMs, readAt);
  const done = 1 - left / Math.max(1, session.endsAt - session.startedAt);
  const end = () =>
    Alert.alert('End this session?', 'You will not get credit for it.', [
      { text: 'Keep going', style: 'cancel' },
      {
        text: 'End session',
        style: 'destructive',
        onPress: () => blocker.endSession().catch(showError('Could not end the session')),
      },
    ]);
  return (
    <Card>
      <Text muted>{session.beast ? 'Locked until the timer ends' : 'Your chosen apps are paused'}</Text>
      {session.earnsXp === false && <Text kind="small" muted>This session does not earn XP.</Text>}
      <Text style={styles.timer} accessibilityLabel={`${duration(left)} left`}>{countdown(left)}</Text>
      <Meter value={done} label="Session progress" />
      {!session.beast && <Button kind="danger" label="End session" onPress={end} />}
    </Card>
  );
}

function NewSession({ ready }: { ready: boolean }) {
  const selection = useSelection();
  const earnsXp = useEarnsXp(selection);
  const [minutes, setMinutes] = useState(25);
  const [beast, setBeast] = useState(false);
  const count = selection.packages.length;
  const chosen = selection.mode === 'chosen';
  const needsApps = chosen && count === 0;

  const start = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    blocker
      .startSession({ name: 'Focus session', ...selection, beast, minutes })
      .catch(showError('Could not start the session'));
  };
  const confirm = () => {
    if (!beast) return start();
    Alert.alert('Start a Locked session?', `You will not be able to end it in the app for ${duration(minutes * 60_000)}.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Start', onPress: start },
    ]);
  };

  return (
    <Card>
      <Text kind="heading">Start a session</Text>
      <View style={styles.wrap}>
        {LENGTHS.map((m) => (
          <Chip key={m} label={duration(m * 60_000)} selected={m === minutes} onPress={() => setMinutes(m)} />
        ))}
      </View>
      <Row
        title={chosen ? 'Apps to pause' : 'Apps to keep open'}
        detail={
          chosen
            ? count === 0 ? 'None chosen yet' : `${count} chosen`
            : count === 0 ? 'Everything is paused' : `${count} stay open, the rest are paused`
        }
        right={<Text style={styles.link}>Change</Text>}
        onPress={() => router.push('/apps')}
      />
      <Row
        title="Locked"
        detail="You can't end it early. Earns 1.5x XP."
        right={<Switch accessibilityLabel="Locked" value={beast} onValueChange={setBeast} />}
      />
      {ready && !needsApps && earnsXp === false && <Text kind="small" muted>{NO_XP}</Text>}
      {!ready ? (
        <Button label="Finish setup first" onPress={() => router.push('/setup')} />
      ) : needsApps ? (
        <Button label="Choose apps to pause" onPress={() => router.push('/apps')} />
      ) : (
        <Button label={`Start ${duration(minutes * 60_000)}`} onPress={confirm} />
      )}
    </Card>
  );
}

function Today({ enabled, goalMinutes }: { enabled: boolean; goalMinutes: number }) {
  const usage = useTodayUsage(enabled);
  if (!usage) return null;
  const total = usage.reduce((sum, u) => sum + u.ms, 0);
  const goal = goalMinutes * 60_000;
  return (
    <Card>
      <Text kind="heading">{duration(total)} on your phone today</Text>
      {goalMinutes > 0 && <Meter value={total / goal} label="Share of today's goal used" />}
      <Row
        title={goalMinutes === 0 ? 'Daily goal' : total <= goal ? `${duration(goal - total)} left` : `${duration(total - goal)} over your goal`}
        detail={goalMinutes === 0 ? 'Set one to start a streak' : `Goal: under ${duration(goal)}`}
        right={<Text style={styles.link}>{goalMinutes === 0 ? 'Set' : 'Change'}</Text>}
        onPress={() => router.push('/goal')}
      />
      {usage.slice(0, 4).map((u) => (
        <View key={u.packageName} style={styles.app}>
          <Image source={u.icon} style={styles.icon} />
          <Text style={styles.appName} numberOfLines={1}>{u.label}</Text>
          <Text muted style={styles.number}>{duration(u.ms)}</Text>
        </View>
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  timer: { fontSize: 64, lineHeight: 72, fontWeight: '700', letterSpacing: -2, fontVariant: ['tabular-nums'] },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: Space.sm },
  link: { fontWeight: '600', textDecorationLine: 'underline' },
  app: { flexDirection: 'row', alignItems: 'center', gap: Space.md },
  appName: { flex: 1 },
  icon: { width: 36, height: 36 },
  number: { fontVariant: ['tabular-nums'] },
});
