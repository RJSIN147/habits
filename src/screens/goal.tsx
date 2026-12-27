import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, ScrollView, StyleSheet, Switch, View } from 'react-native';

import { blocker, getBlockerState } from '../../modules/habits-blocker/src/HabitsBlockerModule';
import { AppPickerModal } from '@/components/app-picker';
import { Button, Card, Chip, Row, Stepper, Text } from '@/components/ui';
import { Space } from '@/constants/theme';
import { duration } from '@/utils/format';

const NUDGES = [15, 30, 45, 60];

export function Goal() {
  const [saved] = useState(getBlockerState);
  const [on, setOn] = useState(saved.goalMinutes > 0);
  const [goal, setGoal] = useState(saved.goalMinutes || 180);
  const [nudge, setNudge] = useState(saved.nudgeMinutes);
  const [excluded, setExcluded] = useState(saved.goalExcluded);
  const [picking, setPicking] = useState(false);
  const [remind, setRemind] = useState(saved.reminders);
  const [allowed] = useState(() => blocker.getPermissions().notifications);
  const save = async () => {
    try {
      // Exclusions first, so a goal turned on now starts with them.
      await blocker.setGoalExcluded(excluded);
      await blocker.setGoal(on ? goal : 0);
      await blocker.setNudge(nudge);
      await blocker.setReminders(remind);
      router.back();
    } catch (e) {
      Alert.alert('Could not save', e instanceof Error ? e.message : String(e));
    }
  };
  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Card>
        <Row
          title="Daily goal"
          detail="Finish the day under it to grow your streak."
          right={<Switch accessibilityLabel="Daily goal" value={on} onValueChange={setOn} />}
        />
        {on && (
          <Stepper label="Screen time under" value={goal} min={15} max={960} step={15} format={(m) => duration(m * 60_000)} onChange={setGoal} />
        )}
        {on && (
          <Row
            title="Apps that do not count"
            detail={excluded.length === 0 ? 'Every app counts' : `${excluded.length} left out, such as maps or music`}
            right={<Text style={styles.link}>Change</Text>}
            onPress={() => setPicking(true)}
          />
        )}
      </Card>
      <Card>
        <Row
          title="Reminders"
          detail="Ten minutes before a schedule starts, and at 8 PM if you are still under your goal."
          right={<Switch accessibilityLabel="Reminders" value={remind} onValueChange={setRemind} />}
        />
        {!allowed && (remind || nudge > 0) && (
          <Row
            title="Notifications are off"
            detail="Reminders need them."
            right={<Text style={styles.link}>Allow</Text>}
            onPress={() => blocker.openPermission('notifications')}
          />
        )}
      </Card>
      <Card>
        <Row
          title="Scroll reminders"
          detail="A gentle notification after a long stretch in one app."
          right={<Switch accessibilityLabel="Scroll reminders" value={nudge > 0} onValueChange={(v) => setNudge(v ? 30 : 0)} />}
        />
        {nudge > 0 && (
          <View style={styles.wrap}>
            {NUDGES.map((m) => (
              <Chip key={m} label={`${m} min`} selected={m === nudge} onPress={() => setNudge(m)} />
            ))}
          </View>
        )}
      </Card>
      <Button label="Save" onPress={save} />
      <AppPickerModal
        visible={picking}
        hint="Tick apps whose time should not count toward your goal."
        value={{ mode: 'chosen', packages: excluded }}
        onChange={(next) => setExcluded(next.packages)}
        onDone={() => setPicking(false)}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: Space.md, gap: Space.md },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: Space.sm },
  link: { fontWeight: '600', textDecorationLine: 'underline' },
});
