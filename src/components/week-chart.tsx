import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui';
import { Space } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { duration } from '@/utils/format';

export type DayBar = { key: string; short: string; name: string; ms: number | null };

const HEIGHT = 140;

/** Screen time for the last seven days. Tap a day to read its value. */
export function WeekChart({ days, goalMinutes }: { days: DayBar[]; goalMinutes: number }) {
  const theme = useTheme();
  const [selected, setSelected] = useState(days.length - 1);
  const goal = goalMinutes * 60_000;
  const top = Math.max(goal * 1.15, ...days.map((d) => d.ms ?? 0), 60_000);
  const day = days[selected];
  return (
    <View style={styles.chart}>
      <Text muted>{`${day.name}: ${day.ms === null ? 'no data' : duration(day.ms)}`}</Text>
      <View style={styles.plot}>
        {goal > 0 && (
          <View pointerEvents="none" style={[styles.goal, { bottom: (goal / top) * HEIGHT, borderColor: theme.textMuted }]} />
        )}
        {days.map((d, i) => (
          <Pressable
            key={d.key}
            accessibilityRole="button"
            accessibilityState={{ selected: i === selected }}
            accessibilityLabel={`${d.name}, ${d.ms === null ? 'no data' : duration(d.ms)}`}
            onPress={() => setSelected(i)}
            style={styles.slot}>
            <View style={[styles.bar, { height: ((d.ms ?? 0) / top) * HEIGHT, backgroundColor: theme.accent }]} />
          </Pressable>
        ))}
      </View>
      <View style={styles.labels}>
        {days.map((d, i) => (
          <Text key={d.key} kind="small" muted={i !== selected} style={[styles.label, i === selected && styles.on]}>{d.short}</Text>
        ))}
      </View>
      {goal > 0 && <Text kind="small" muted>{`Dashed line: your ${duration(goal)} goal`}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  chart: { gap: Space.sm },
  plot: { height: HEIGHT, flexDirection: 'row' },
  goal: { position: 'absolute', left: 0, right: 0, borderTopWidth: 1, borderStyle: 'dashed', zIndex: 1 },
  slot: { flex: 1, height: HEIGHT, alignItems: 'center', justifyContent: 'flex-end' },
  bar: { width: 20, borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  labels: { flexDirection: 'row' },
  label: { flex: 1, textAlign: 'center' },
  on: { fontWeight: '700' },
});
