import { StyleSheet, View } from 'react-native';

import { Chip, Text } from '@/components/ui';
import { Space } from '@/constants/theme';

const LENGTHS = [5, 10, 15, 30];

/** Chooses one break of up to a third of the session. Hidden when the session is too short for any. */
export function BreakPicker({
  sessionMinutes,
  value,
  onChange,
}: {
  sessionMinutes: number;
  value: number;
  onChange: (minutes: number) => void;
}) {
  const fits = LENGTHS.filter((m) => m * 3 <= sessionMinutes);
  if (fits.length === 0) return null;
  return (
    <View style={styles.group}>
      <Text style={styles.title}>One break</Text>
      <Text kind="small" muted>Opens your apps for a while. Break time earns no XP.</Text>
      <View style={styles.wrap}>
        <Chip label="None" accessibilityLabel="No break" selected={!fits.includes(value)} onPress={() => onChange(0)} />
        {fits.map((m) => (
          <Chip key={m} label={`${m} min`} accessibilityLabel={`${m} minute break`} selected={m === value} onPress={() => onChange(m)} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: Space.sm },
  title: { fontWeight: '700' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: Space.sm },
});
