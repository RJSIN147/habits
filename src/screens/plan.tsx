import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { blocker } from '../../modules/habits-blocker/src/HabitsBlockerModule';
import { Dialog } from '@/components/dialog';
import { Button, Card, Row, TabPage, Text, Toggle } from '@/components/ui';
import { Space } from '@/constants/theme';
import { useBlocker, useTodayUsage } from '@/hooks/use-blocker';
import { clock, dayList, duration } from '@/utils/format';

export function Plan() {
  const { schedules, limits, permissions, refresh } = useBlocker();
  const usage = useTodayUsage(permissions.usage && limits.some((l) => l.dailyMinutes > 0));
  const timeLeft = (l: (typeof limits)[number]) => {
    const used = usage?.find((u) => u.packageName === l.packageName)?.ms ?? 0;
    return duration(Math.max(0, l.dailyMinutes * 60_000 - used));
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useFocusEffect(useCallback(() => refresh(), []));
  return (
    <TabPage
      title="Plan"
      line={schedules.some((x) => x.enabled) ? 'I will start these for you.' : 'Tell me when. I will do the rest.'}
      bright="mint"
      mood="rest">
      <Text kind="heading">Schedules</Text>
      {schedules.length === 0 && (
        <Text muted>Pick hours to protect. Habits starts the session for you, even when it is closed.</Text>
      )}
      {schedules.map((s) => (
        <Card key={s.id}>
          <Row
            title={s.name}
            detail={`${clock(s.startMinute)} to ${clock(s.endMinute)}\n${dayList(s.days)}${s.beast ? '\nLocked' : ''}`}
            onPress={() => router.push({ pathname: '/schedule/[id]', params: { id: s.id } })}
            right={
              <Toggle
                accessibilityLabel={`${s.name} schedule`}
                value={s.enabled}
                onValueChange={(enabled) =>
                  blocker.saveSchedule({ ...s, enabled }).then(refresh, (e) => Dialog.alert('Could not save', String(e)))
                }
              />
            }
          />
        </Card>
      ))}
      <Button label="Add a schedule" onPress={() => router.push({ pathname: '/schedule/[id]', params: { id: 'new' } })} />

      <Text kind="heading" style={styles.section}>App limits</Text>
      {limits.length === 0 && (
        <Text muted>Decide how often you open an app, or how long you spend in it each day.</Text>
      )}
      {limits.length > 0 && (
        <Card>
          {limits.map((l) => (
            <Pressable
              key={l.packageName}
              accessibilityRole="button"
              onPress={() => router.push({ pathname: '/limit', params: { pkg: l.packageName } })}
              style={styles.limit}>
              <Image source={l.icon} style={styles.icon} />
              <View style={styles.fill}>
                <Text style={styles.name} numberOfLines={1}>{l.label}</Text>
                <Text kind="small" muted>
                  {l.dailyMinutes > 0
                    ? `${duration(l.dailyMinutes * 60_000)} a day`
                    : `${l.opensPerDay} ${l.opensPerDay === 1 ? 'open' : 'opens'} a day, ${l.minutesPerOpen} min each`}
                </Text>
              </View>
              <Text kind="small" muted style={styles.left}>
                {l.brokenToday ? 'Limit broken' : l.dailyMinutes > 0 ? `${timeLeft(l)} left` : `${Math.max(0, l.opensPerDay - l.opensToday)} left`}
              </Text>
            </Pressable>
          ))}
        </Card>
      )}
      <Button kind="quiet" label="Limit an app" onPress={() => router.push('/limit')} />
    </TabPage>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: Space.lg },
  limit: { flexDirection: 'row', alignItems: 'center', gap: Space.md, minHeight: 52 },
  icon: { width: 40, height: 40 },
  fill: { flex: 1 },
  name: { fontWeight: '700' },
  left: { fontWeight: '700' },
});
