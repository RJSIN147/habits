import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, ScrollView, StyleSheet, Switch, View } from 'react-native';

import { blocker, getBlockerState } from '../../modules/habits-blocker/src/HabitsBlockerModule';
import { Button, Card, Chip, Row, Stepper } from '@/components/ui';
import { Space } from '@/constants/theme';
import { duration } from '@/utils/format';

const NUDGES = [15, 30, 45, 60];

export function Goal() {
  const [saved] = useState(getBlockerState);
  const [on, setOn] = useState(saved.goalMinutes > 0);
  const [goal, setGoal] = useState(saved.goalMinutes || 180);
  const [nudge, setNudge] = useState(saved.nudgeMinutes);
  const save = async () => {
    try {
      await blocker.setGoal(on ? goal : 0);
      await blocker.setNudge(nudge);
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
          detail="Finish the day under it to grow your streak and earn 50 XP."
          right={<Switch accessibilityLabel="Daily goal" value={on} onValueChange={setOn} />}
        />
        {on && (
          <Stepper label="Screen time under" value={goal} min={15} max={960} step={15} format={(m) => duration(m * 60_000)} onChange={setGoal} />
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
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: Space.md, gap: Space.md },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: Space.sm },
});
