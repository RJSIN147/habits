import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, AppState, Modal, StyleSheet, Switch, View } from 'react-native';

import type { ActiveSession } from '../../modules/habits-blocker/src/HabitsBlocker.types';
import { blocker } from '../../modules/habits-blocker/src/HabitsBlockerModule';
import { BreakPicker } from '@/components/break-picker';
import { Button, Card, Chip, Meter, Row, TabPage, Text } from '@/components/ui';
import { tipFor } from '@/constants/tips';
import { Space } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useBlocker, useEarnsXp, useRemaining, useSelection, useTodayUsage } from '@/hooks/use-blocker';
import { countdown, duration, NO_XP } from '@/utils/format';

const LENGTHS = [5, 15, 25, 45, 60, 90, 120];
const COUNT_FROM = 3;

const showError = (title: string) => (e: unknown) =>
  Alert.alert(title, e instanceof Error ? e.message : String(e));

export function Focus() {
  const state = useBlocker();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useFocusEffect(useCallback(() => state.refresh(), []));
  return (
    // The key makes the page start from the top when a session starts or ends.
    <TabPage key={state.active?.id ?? 'idle'} title={state.active ? state.active.name : 'Time for you'}>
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
      <Today enabled={state.permissions.usage} goalMinutes={state.goalMinutes} excluded={state.goalExcluded} />
      {!state.active && (
        <Card>
          <Text kind="small" muted>Tip of the day</Text>
          <Text>{tipFor(new Date())}</Text>
        </Card>
      )}
    </TabPage>
  );
}

function Running({ session, readAt }: { session: ActiveSession; readAt: number }) {
  const left = useRemaining(session.remainingMs, readAt);
  const rest = useRemaining(session.breakLeftMs, readAt);
  const canRest = !!session.breakMs && !session.breakAt;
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
      <Text muted>{rest > 0 ? `On a break for ${countdown(rest)}` : session.beast ? 'Locked until the timer ends' : 'Your chosen apps are paused'}</Text>
      {session.earnsXp === false && <Text kind="small" muted>This session does not earn XP.</Text>}
      <Text style={styles.timer} accessibilityLabel={`${duration(left)} left`}>{countdown(left)}</Text>
      <Meter value={done} label="Session progress" />
      {rest > 0 && (
        <Button label="End the break now" onPress={() => blocker.endBreak().catch(showError('Could not end the break'))} />
      )}
      {canRest && (
        <Button
          kind="quiet"
          label={`Take your ${duration(session.breakMs!)} break`}
          onPress={() => blocker.startBreak().catch(showError('Could not start the break'))}
        />
      )}
      {!session.beast && <Button kind="danger" label="End session" onPress={end} />}
    </Card>
  );
}

function NewSession({ ready }: { ready: boolean }) {
  const theme = useTheme();
  const selection = useSelection();
  const earnsXp = useEarnsXp(selection);
  const [minutes, setMinutes] = useState(25);
  const [beast, setBeast] = useState(false);
  const [rest, setRest] = useState(0);
  const [counting, setCounting] = useState<number | null>(null);
  const count = selection.packages.length;
  const chosen = selection.mode === 'chosen';
  const needsApps = chosen && count === 0;

  const start = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    blocker
      .startSession({ name: 'Focus session', ...selection, beast, minutes, breakMinutes: rest * 3 <= minutes ? rest : 0 })
      .catch(showError('Could not start the session'));
  };
  const confirm = () => {
    if (!beast) return setCounting(COUNT_FROM);
    Alert.alert('Start a Locked session?', `You will not be able to end it in the app for ${duration(minutes * 60_000)}.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Start', onPress: () => setCounting(COUNT_FROM) },
    ]);
  };

  useEffect(() => {
    if (counting === null) return;
    const timer = setTimeout(() => {
      if (counting > 1) return setCounting(counting - 1);
      setCounting(null);
      start();
    }, 1000);
    // Leaving the app is a change of mind.
    const app = AppState.addEventListener('change', (s) => s === 'background' && setCounting(null));
    return () => {
      clearTimeout(timer);
      app.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [counting]);

  return (
    <Card>
      {/* A full page, because the Start button can be scrolled far from the top. */}
      <Modal visible={counting !== null} animationType="fade" onRequestClose={() => setCounting(null)}>
        <View style={[styles.countdown, { backgroundColor: theme.background }]}>
          <Text muted>{`Pausing your apps for ${duration(minutes * 60_000)}`}</Text>
          <Text style={styles.count} accessibilityLiveRegion="assertive">{String(counting ?? '')}</Text>
          <Button kind="quiet" label="Cancel" onPress={() => setCounting(null)} />
        </View>
      </Modal>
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
      <BreakPicker sessionMinutes={minutes} value={rest} onChange={setRest} />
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

function Today({ enabled, goalMinutes, excluded }: { enabled: boolean; goalMinutes: number; excluded: string[] }) {
  const usage = useTodayUsage(enabled);
  if (!usage) return null;
  const total = usage.reduce((sum, u) => sum + u.ms, 0);
  const counted = usage.reduce((sum, u) => (excluded.includes(u.packageName) ? sum : sum + u.ms), 0);
  const goal = goalMinutes * 60_000;
  return (
    <Card>
      <Text kind="heading">{duration(total)} on your phone today</Text>
      {goalMinutes > 0 && <Meter value={counted / goal} label="Share of today's goal used" />}
      <Row
        title={goalMinutes === 0 ? 'Daily goal' : counted <= goal ? `${duration(goal - counted)} left` : `${duration(counted - goal)} over your goal`}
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
  countdown: { flex: 1, justifyContent: 'center', padding: Space.lg, gap: Space.lg },
  count: { fontSize: 120, lineHeight: 132, fontWeight: '700', fontVariant: ['tabular-nums'] },
  timer: { fontSize: 64, lineHeight: 72, fontWeight: '700', letterSpacing: -2, fontVariant: ['tabular-nums'] },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: Space.sm },
  link: { fontWeight: '600', textDecorationLine: 'underline' },
  app: { flexDirection: 'row', alignItems: 'center', gap: Space.md },
  appName: { flex: 1 },
  icon: { width: 36, height: 36 },
  number: { fontVariant: ['tabular-nums'] },
});
