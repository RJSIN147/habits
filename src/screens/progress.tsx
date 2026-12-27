import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Badge } from '@/components/badge';
import { Icon, type IconName } from '@/components/icon';
import { Card, Meter, Row, TabPage, Text } from '@/components/ui';
import { WeekChart, type DayBar } from '@/components/week-chart';
import { INK, Radius, Space } from '@/constants/theme';
import { useBlocker, useProgress, useTodayUsage } from '@/hooks/use-blocker';
import { duration } from '@/utils/format';
import { dateKey, RULES } from '@/utils/progress';

export function ProgressScreen() {
  const { permissions, goalMinutes, account } = useBlocker();
  const data = useProgress();
  const usage = useTodayUsage(permissions.usage);
  if (!data) {
    return (
      <TabPage title="Progress" line="Adding up your days…" bright="orange" mood="ready" action={<SettingsLink />}>
        {null}
      </TabPage>
    );
  }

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
  const slipped = yesterday?.met === false;
  const recent = sessions.slice(-5).reverse();

  return (
    <TabPage
      title="Progress"
      line={
        slipped ? 'Yesterday got away. Today is new.'
        : progress.streak > 1 ? `${progress.streak} days in a row. Look at you!`
        : 'Every quiet minute counts.'
      }
      bright="orange"
      mood={slipped ? 'sad' : progress.streak > 1 ? 'done' : 'ready'}
      action={<SettingsLink />}>
      <View style={styles.pair}>
        <Stat icon="local_fire_department" color="#FF8A3D" value={String(progress.streak)} label="day streak" />
        <Stat icon="bolt" color="#FFCB2E" value={String(progress.level)} label="level" />
      </View>
      <Card>
        <Text kind="heading">{`${RULES.xpPerLevel - progress.xpIntoLevel} XP to level ${progress.level + 1}`}</Text>
        <Meter value={progress.xpIntoLevel / RULES.xpPerLevel} label="Progress to the next level" />
        <Text kind="small" muted>{`${progress.xp} XP so far.`}</Text>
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
        <View style={styles.badges}>
          {progress.badges.map((b) => <Badge key={b.id} badge={b} />)}
        </View>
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
    </TabPage>
  );
}

function Stat({ icon, color, value, label }: { icon: IconName; color: string; value: string; label: string }) {
  return (
    <Card style={styles.stat} accessible accessibilityLabel={`${value} ${label}`}>
      <View style={[styles.statIcon, { backgroundColor: color }]}>
        <Icon name={icon} color={INK} size={26} />
      </View>
      <View style={styles.statText}>
        <Text style={styles.big}>{value}</Text>
        <Text kind="small" muted>{label}</Text>
      </View>
    </Card>
  );
}

function SettingsLink() {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Settings"
      onPress={() => router.push('/settings')}
      style={({ pressed }) => [styles.gear, { opacity: pressed ? 0.7 : 1 }]}>
      <Icon name="settings" color="#FFFFFF" size={24} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pair: { flexDirection: 'row', gap: Space.md },
  stat: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, padding: Space.md },
  statIcon: { width: 48, height: 48, borderRadius: Radius.md, alignItems: 'center', justifyContent: 'center' },
  statText: { flexShrink: 1 },
  big: { fontSize: 36, lineHeight: 40, fontWeight: '900', letterSpacing: -1 },
  quest: { gap: Space.xs },
  badges: { flexDirection: 'row', flexWrap: 'wrap', rowGap: Space.sm, marginHorizontal: -Space.sm },
  number: { fontVariant: ['tabular-nums'] },
  gear: { position: 'absolute', top: Space.xs, right: Space.md, width: 48, height: 48, borderRadius: 24, backgroundColor: INK, alignItems: 'center', justifyContent: 'center' },
});
