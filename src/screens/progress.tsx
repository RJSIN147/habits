import { Alert, StyleSheet, View } from 'react-native';

import { blocker } from '../../modules/habits-blocker/src/HabitsBlockerModule';
import { Button, Card, Meter, Row, TabPage, Text } from '@/components/ui';
import { WeekChart, type DayBar } from '@/components/week-chart';
import { Space } from '@/constants/theme';
import { useBlocker, useProgress, useTodayUsage } from '@/hooks/use-blocker';
import { exportData } from '@/utils/export';
import { duration } from '@/utils/format';
import { dateKey, RULES } from '@/utils/progress';

export function ProgressScreen() {
  const { permissions, goalMinutes, account } = useBlocker();
  const data = useProgress();
  const usage = useTodayUsage(permissions.usage);
  if (!data) return <TabPage title="Progress"><Text muted>Adding up your days…</Text></TabPage>;

  const { days, sessions, progress } = data;
  const byDate = new Map(days.map((d) => [d.date, d]));
  const today = new Date();
  const week: DayBar[] = Array.from({ length: 7 }, (_, i) => {
    const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 6 + i);
    const key = dateKey(date.getTime());
    const ms = i === 6 ? usage?.reduce((sum, u) => sum + u.ms, 0) : byDate.get(key)?.usageMs;
    return {
      key,
      short: date.toLocaleDateString([], { weekday: 'narrow' }),
      name: i === 6 ? 'Today' : date.toLocaleDateString([], { weekday: 'long' }),
      // Zero means Android had no record of the day.
      ms: ms ? ms : null,
    };
  });
  const yesterday = byDate.get(week[5].key);
  const recent = sessions.slice(-5).reverse();

  return (
    <TabPage title="Progress">
      <Card>
        <View style={styles.pair}>
          <Stat value={String(progress.streak)} label="day streak" />
          <Stat value={String(progress.level)} label="level" />
        </View>
        <Meter value={progress.xpIntoLevel / RULES.xpPerLevel} label="Progress to the next level" />
        <Text kind="small" muted>
          {`${progress.xp} XP. ${RULES.xpPerLevel - progress.xpIntoLevel} more to level ${progress.level + 1}.`}
        </Text>
        {!account && (
          <Text kind="small" muted>You are signed out. Sessions you do now will not count toward an account later.</Text>
        )}
        <Text kind="small" muted>
          {goalMinutes === 0
            ? 'Set a daily goal on the Focus tab to start a streak.'
            : progress.freezes > 0
              ? `${progress.freezes} streak ${progress.freezes === 1 ? 'freeze' : 'freezes'} ready to cover a missed day.`
              : 'Seven days in a row earns a streak freeze.'}
        </Text>
      </Card>

      {yesterday && yesterday.usageMs > 0 && (
        <Card>
          <Text kind="heading">{`Yesterday: ${duration(yesterday.usageMs)}`}</Text>
          <Text muted>
            {yesterday.met === null ? 'No goal was set.' : yesterday.met ? 'You stayed under your goal.' : 'Over your goal. Today is a new one.'}
          </Text>
        </Card>
      )}

      <Card>
        <Text kind="heading">Screen time this week</Text>
        <WeekChart days={week} goalMinutes={goalMinutes} />
      </Card>

      <Card>
        <Text kind="heading">This week</Text>
        {progress.quests.map((q) => (
          <View key={q.id} style={styles.quest}>
            <Row title={q.title} right={<Text muted style={styles.number}>{`${q.value} of ${q.target}`}</Text>} />
            <Meter value={q.value / q.target} label={q.title} />
          </View>
        ))}
      </Card>

      <Card>
        <Text kind="heading">Badges</Text>
        {progress.badges.map((b) => {
          const earned = b.value >= b.target;
          return (
            <Row
              key={b.id}
              title={b.title}
              detail={b.detail}
              right={<Text muted={!earned} style={styles.number}>{earned ? '✓ Earned' : `${b.value} of ${b.target}`}</Text>}
            />
          );
        })}
      </Card>

      {recent.length > 0 && (
        <Card>
          <Text kind="heading">Recent sessions</Text>
          {recent.map((s) => (
            <Row
              key={s.id}
              title={s.name}
              detail={new Date(s.startedAt).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })}
              right={<Text muted>{s.completed ? duration(s.focusedMs) : 'Ended early'}</Text>}
            />
          ))}
        </Card>
      )}
      <Button
        kind="quiet"
        label="Add home screen widget"
        onPress={() =>
          blocker.addWidget().then((shown) => {
            if (!shown) Alert.alert('Add it from your home screen', 'Hold an empty spot on your home screen, tap Widgets, then find Habits.');
          })
        }
      />
      <Button
        kind="quiet"
        label="Export my data"
        onPress={() => exportData().catch((e) => Alert.alert('Could not export', e instanceof Error ? e.message : String(e)))}
      />
    </TabPage>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <View style={styles.stat} accessible accessibilityLabel={`${value} ${label}`}>
      <Text style={styles.big}>{value}</Text>
      <Text muted>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pair: { flexDirection: 'row', gap: Space.md },
  stat: { flex: 1 },
  big: { fontSize: 52, lineHeight: 58, fontWeight: '700', letterSpacing: -1.5 },
  quest: { gap: Space.xs },
  number: { fontVariant: ['tabular-nums'] },
});
