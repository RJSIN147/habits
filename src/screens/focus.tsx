import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState, Modal, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { ActiveSession } from '../../modules/habits-blocker/src/HabitsBlocker.types';
import { blocker } from '../../modules/habits-blocker/src/HabitsBlockerModule';
import { Biscuit } from '@/components/biscuit';
import { BreakPicker } from '@/components/break-picker';
import { Dial } from '@/components/dial';
import { Dialog } from '@/components/dialog';
import { Icon, type IconName } from '@/components/icon';
import { Sheet } from '@/components/sheet';
import { Button, Card, Meter, Row, RowLink, Text, useBrightBar } from '@/components/ui';
import { tipFor } from '@/constants/tips';
import { Brights, INK, Radius, Space } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useBlocker, useEarnsXp, useProgress, useRemaining, useSelection, useTodayUsage } from '@/hooks/use-blocker';
import { countdown, duration, NO_XP } from '@/utils/format';
import { RULES } from '@/utils/progress';
import { firstVisit } from '@/utils/seen';

const COUNT_FROM = 3;

const showError = (title: string) => (e: unknown) =>
  Dialog.alert(title, e instanceof Error ? e.message : String(e), undefined, 'sad');

export function Focus() {
  const state = useBlocker();
  const { ready } = state;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useFocusEffect(useCallback(() => state.refresh(), []));
  useEffect(() => {
    if (!ready && firstVisit()) router.push('/welcome');
  }, [ready]);
  const today = (
    <Today enabled={state.permissions.usage} goalMinutes={state.goalMinutes} excluded={state.goalExcluded} />
  );
  // The keys make the page start from the top when a session starts or ends.
  if (state.active) {
    return (
      <Running key={state.active.id} session={state.active} readAt={state.readAt} problem={state.lastError}>
        {today}
      </Running>
    );
  }
  return (
    <NewSession key="idle" ready={ready}>
      {today}
      <Card>
        <Text kind="heading">Tip of the day</Text>
        <Text muted>{tipFor(new Date())}</Text>
      </Card>
    </NewSession>
  );
}

/** The space above the tab bar, so the main part of the page always fits without scrolling. */
function usePageHeight() {
  const window = useWindowDimensions();
  const [height, setHeight] = useState(window.height - 80);
  return [height, (e: { nativeEvent: { layout: { height: number } } }) => setHeight(e.nativeEvent.layout.height)] as const;
}

function Running({
  session,
  readAt,
  problem,
  children,
}: {
  session: ActiveSession;
  readAt: number;
  problem: string | null;
  children: React.ReactNode;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [height, onLayout] = usePageHeight();
  const left = useRemaining(session.remainingMs, readAt);
  const rest = useRemaining(session.breakLeftMs, readAt);
  const resting = rest > 0;
  const bright = resting ? 'mint' : 'blue';
  const { fill, soft, ink } = Brights[bright];
  useBrightBar(bright);
  const canRest = !!session.breakMs && !session.breakAt;
  const done = 1 - left / Math.max(1, session.endsAt - session.startedAt);
  const end = () =>
    Dialog.alert('Leave already?', 'You will not get credit for this session.', [
      { text: 'Keep going', style: 'cancel' },
      {
        text: 'End session',
        style: 'destructive',
        onPress: () => blocker.endSession().catch(showError('Could not end the session')),
      },
    ]);
  const line = resting
    ? 'Break time. Your apps are open.'
    : session.beast ? 'Locked in until the timer ends.'
    : done > 0.8 ? 'Nearly there. Hold on!'
    : done > 0.4 ? 'Deep in it. Keep going!'
    : 'Your apps are paused. Settle in.';
  return (
    <View style={[styles.page, { backgroundColor: theme.background }]} onLayout={onLayout}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={[styles.running, { minHeight: height, backgroundColor: fill, paddingTop: insets.top + Space.lg }]}>
          <View>
            <Text color={ink} style={[styles.center, styles.strong]}>{resting ? 'On a break' : session.name}</Text>
            <Text
              color={ink}
              adjustsFontSizeToFit
              numberOfLines={1}
              style={styles.timer}
              accessibilityLabel={`${duration(resting ? rest : left)} left`}>
              {countdown(resting ? rest : left)}
            </Text>
            <Text color={ink} style={[styles.center, styles.medium]}>{line}</Text>
          </View>
          <View style={styles.stage}>
            <View style={[styles.halo, { backgroundColor: soft }]} />
            <View style={[styles.ground, { backgroundColor: resting ? '#0E8F6D' : '#19C99A' }]} />
            <Biscuit mood={resting ? 'rest' : 'focus'} size={Math.min(220, height * 0.27)} style={styles.sitting} />
          </View>
          <View style={styles.controls}>
            <Meter value={done} label="Session progress" track={resting ? '#0E8F6D' : '#2430AE'} fill="#FFCB2E" />
            <View style={styles.ends}>
              <Text kind="small" color={ink} style={styles.medium}>{resting ? `${duration(left)} of focus left` : `${Math.round(done * 100)}% done`}</Text>
              <Text kind="small" color={ink} style={styles.medium}>{session.earnsXp === false ? 'No XP this time' : 'XP when you finish'}</Text>
            </View>
            {problem && (
              <Text color={ink}>Android stopped Habits from starting in the background, so apps may not be blocked. Opening Habits usually fixes it.</Text>
            )}
            {resting && (
              <Button kind="sun" label="End the break now" onPress={() => blocker.endBreak().catch(showError('Could not end the break'))} />
            )}
            {canRest && (
              <Button
                kind="sun"
                label={`Take your ${duration(session.breakMs!)} break`}
                onPress={() => blocker.startBreak().catch(showError('Could not start the break'))}
              />
            )}
            {!session.beast && <Button kind="plain" color={ink} label="End session" onPress={end} />}
          </View>
        </View>
        <View style={styles.more}>{children}</View>
      </ScrollView>
    </View>
  );
}

function NewSession({ ready, children }: { ready: boolean; children: React.ReactNode }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const [height, onLayout] = usePageHeight();
  const [panel, setPanel] = useState(244);
  const progress = useProgress()?.progress;
  const selection = useSelection();
  const earnsXp = useEarnsXp(selection);
  const [minutes, setMinutes] = useState(25);
  const [locked, setLocked] = useState(false);
  const [rest, setRest] = useState(0);
  const [picking, setPicking] = useState(false);
  const [counting, setCounting] = useState<number | null>(null);
  useBrightBar('sun');

  const count = selection.packages.length;
  const chosen = selection.mode === 'chosen';
  const needsApps = chosen && count === 0;
  const breakMinutes = rest * 3 <= minutes ? rest : 0;
  const noXp = ready && !needsApps && earnsXp === false;
  const xp = Math.round((minutes - breakMinutes) * RULES.xpPerMinute * (locked ? RULES.lockedBonus : 1));

  const start = () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    blocker
      .startSession({ name: 'Focus session', ...selection, beast: locked, minutes, breakMinutes })
      .catch(showError('Could not start the session'));
  };
  const confirm = () => {
    if (!locked) return setCounting(COUNT_FROM);
    Dialog.alert('Throw away the key?', `You will not be able to end this in the app for ${duration(minutes * 60_000)}.`, [
      { text: 'Not now', style: 'cancel' },
      { text: 'Lock me in', onPress: () => setCounting(COUNT_FROM) },
    ]);
  };

  useEffect(() => {
    if (counting === null) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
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

  const top = height - panel;
  // Whatever is left after the pills, Biscuit and the gaps.
  const dial = Math.max(190, Math.min(window.width - 148, top - insets.top - 208));
  const { fill, soft } = Brights.sun;
  return (
    <View style={[styles.page, { backgroundColor: theme.background }]} onLayout={onLayout}>
      <Countdown value={counting} minutes={minutes} onCancel={() => setCounting(null)} />
      <Sheet visible={picking} title="Need a breather?" onClose={() => setPicking(false)}>
        <BreakPicker sessionMinutes={minutes} value={rest} onChange={setRest} />
      </Sheet>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={{ backgroundColor: fill }}>
          <View style={[styles.hero, { minHeight: top + Radius.lg, paddingTop: insets.top + Space.sm }]}>
            <View style={[styles.sunSpot, { backgroundColor: soft }]} />
            <View style={styles.pills}>
              <Pill icon="bolt" label={progress ? `Level ${progress.level}` : 'Level'} />
              <Pill icon="local_fire_department" label={progress ? `${progress.streak} ${progress.streak === 1 ? 'day' : 'days'}` : 'Streak'} />
            </View>
            <View style={styles.dial}>
              <Biscuit mood="ready" size={124} style={styles.onDial} />
              <Dial minutes={minutes} onChange={setMinutes} size={dial} />
            </View>
          </View>
          <View
            onLayout={(e) => setPanel(e.nativeEvent.layout.height)}
            style={[styles.panel, { backgroundColor: theme.surface }]}>
            <View style={styles.options}>
              <Option
                icon="apps"
                tint="#19C99A"
                label={needsApps ? 'Choose apps' : chosen ? `${count} ${count === 1 ? 'app' : 'apps'}` : count === 0 ? 'All apps' : `All but ${count}`}
                hint="Apps to pause"
                onPress={() => router.push('/apps')}
              />
              <Option
                icon="local_cafe"
                tint="#7C8BFF"
                label={breakMinutes ? `${breakMinutes}m break` : 'No break'}
                hint="Break"
                onPress={() =>
                  minutes < 15
                    ? Dialog.alert('Too short for a break', 'Sessions of 15 minutes or more can have one.', undefined, 'rest')
                    : setPicking(true)
                }
              />
              <Option
                icon={locked ? 'lock' : 'lock_open'}
                tint="#FF7A70"
                label={locked ? 'Locked' : 'Unlocked'}
                hint="Lock. No early exit, 1.5 times the XP"
                on={locked}
                onPress={() => setLocked(!locked)}
              />
            </View>
            {!ready ? (
              <Button kind="go" label="Finish setup first" onPress={() => router.push('/setup')} />
            ) : needsApps ? (
              <Button kind="go" label="Choose apps to pause" onPress={() => router.push('/apps')} />
            ) : (
              <Button kind="go" label={noXp ? "Let's go!" : `Let's go! +${xp} XP`} onPress={confirm} />
            )}
          </View>
        </View>
        <View style={styles.more}>
          {noXp && (
            <Card>
              <Text kind="heading">Why no XP?</Text>
              <Text muted>{NO_XP}</Text>
            </Card>
          )}
          {children}
        </View>
      </ScrollView>
    </View>
  );
}

function Pill({ icon, label }: { icon: IconName; label: string }) {
  return (
    <View style={styles.pill}>
      <Icon name={icon} color="#FFCB2E" size={18} />
      <Text kind="small" color="#FFFFFF" style={styles.strong}>{label}</Text>
    </View>
  );
}

function Option({ icon, tint, label, hint, on, onPress }: {
  icon: IconName;
  tint: string;
  label: string;
  hint: string;
  on?: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole={on === undefined ? 'button' : 'switch'}
      accessibilityState={on === undefined ? undefined : { checked: on }}
      accessibilityLabel={`${hint}: ${label}`}
      onPress={() => {
        Haptics.selectionAsync().catch(() => {});
        onPress();
      }}
      style={({ pressed }) => [
        styles.option,
        { backgroundColor: on ? tint : theme.surfaceStrong, transform: [{ scale: pressed ? 0.95 : 1 }] },
      ]}>
      <View style={[styles.optionIcon, { backgroundColor: tint }]}>
        <Icon name={icon} color={INK} size={22} />
      </View>
      <Text kind="small" color={on ? INK : undefined} numberOfLines={1} adjustsFontSizeToFit style={styles.strong}>{label}</Text>
    </Pressable>
  );
}

function Countdown({ value, minutes, onCancel }: { value: number | null; minutes: number; onCancel: () => void }) {
  const { fill, ink } = Brights.blue;
  return (
    <Modal visible={value !== null} animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={onCancel}>
      <View style={[styles.countdown, { backgroundColor: fill }]}>
        <Text kind="heading" color={ink} style={styles.center}>{`Pausing your apps for ${duration(minutes * 60_000)}`}</Text>
        <Text color="#FFCB2E" style={styles.count} accessibilityLiveRegion="assertive">{String(value ?? '')}</Text>
        <Biscuit mood="ready" size={190} style={styles.sitting} />
        <Button kind="ink" label="Cancel" onPress={onCancel} />
      </View>
    </Modal>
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
        right={<RowLink>{goalMinutes === 0 ? 'Set' : 'Change'}</RowLink>}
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
  page: { flex: 1 },
  scroll: { paddingBottom: 120 },
  more: { padding: Space.md, gap: Space.md },
  center: { textAlign: 'center' },
  strong: { fontWeight: '700' },
  medium: { fontWeight: '500' },
  hero: { overflow: 'hidden', justifyContent: 'space-between', paddingBottom: Space.lg + Radius.lg },
  sunSpot: { position: 'absolute', width: 460, height: 460, borderRadius: 230, alignSelf: 'center', bottom: -120 },
  pills: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: Space.md },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 38, paddingLeft: 12, paddingRight: Space.md, borderRadius: Radius.full, backgroundColor: INK },
  dial: { alignItems: 'center' },
  onDial: { marginBottom: -9 },
  panel: { marginTop: -Radius.lg, borderTopLeftRadius: Radius.lg, borderTopRightRadius: Radius.lg, padding: Space.md, paddingTop: Space.lg, gap: Space.md },
  options: { flexDirection: 'row', gap: Space.sm },
  option: { flex: 1, alignItems: 'center', gap: Space.sm, borderRadius: Radius.md, paddingVertical: 14, paddingHorizontal: Space.xs },
  optionIcon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  running: { justifyContent: 'space-between', padding: Space.lg, gap: Space.md, borderBottomLeftRadius: 36, borderBottomRightRadius: 36 },
  timer: { fontSize: 88, lineHeight: 100, fontWeight: '900', letterSpacing: -3, textAlign: 'center', fontVariant: ['tabular-nums'] },
  stage: { alignItems: 'center', justifyContent: 'flex-end' },
  halo: { position: 'absolute', width: 300, height: 300, borderRadius: 150, bottom: -26 },
  ground: { position: 'absolute', width: 250, height: 50, borderRadius: '50%', bottom: -18 },
  sitting: { alignSelf: 'center' },
  controls: { gap: Space.sm + 4 },
  ends: { flexDirection: 'row', justifyContent: 'space-between' },
  countdown: { flex: 1, justifyContent: 'center', padding: Space.lg, gap: Space.md },
  count: { fontSize: 180, lineHeight: 190, fontWeight: '900', textAlign: 'center', fontVariant: ['tabular-nums'] },
  app: { flexDirection: 'row', alignItems: 'center', gap: Space.md },
  appName: { flex: 1, fontWeight: '500' },
  icon: { width: 40, height: 40 },
  number: { fontVariant: ['tabular-nums'] },
});
