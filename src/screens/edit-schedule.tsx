import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Modal, ScrollView, StyleSheet, Switch, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Schedule } from '../../modules/habits-blocker/src/HabitsBlocker.types';
import { blocker, getBlockerState } from '../../modules/habits-blocker/src/HabitsBlockerModule';
import { AppPicker } from '@/components/app-picker';
import { Button, Card, Chip, Row, Text } from '@/components/ui';
import { Radius, Space } from '@/constants/theme';
import { useEarnsXp } from '@/hooks/use-blocker';
import { useTheme } from '@/hooks/use-theme';
import { clock, NO_XP } from '@/utils/format';
import { getSelection } from '@/utils/selection';

const DAYS = [
  { day: 2, short: 'M', name: 'Monday' },
  { day: 3, short: 'T', name: 'Tuesday' },
  { day: 4, short: 'W', name: 'Wednesday' },
  { day: 5, short: 'T', name: 'Thursday' },
  { day: 6, short: 'F', name: 'Friday' },
  { day: 7, short: 'S', name: 'Saturday' },
  { day: 1, short: 'S', name: 'Sunday' },
];

type Draft = Omit<Schedule, 'id'> & { id?: string };

const blank = (): Draft => ({
  name: 'Work',
  ...getSelection(),
  beast: false,
  days: [2, 3, 4, 5, 6],
  startMinute: 9 * 60,
  endMinute: 17 * 60,
  enabled: true,
});

export function EditSchedule() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = useState<Draft>(
    () => getBlockerState().schedules.find((s) => s.id === id) ?? blank()
  );
  const [picking, setPicking] = useState(false);
  const earnsXp = useEarnsXp(draft);
  const set = (change: Partial<Draft>) => setDraft((d) => ({ ...d, ...change }));

  const pickTime = (key: 'startMinute' | 'endMinute') =>
    DateTimePickerAndroid.open({
      mode: 'time',
      value: new Date(2026, 0, 1, Math.floor(draft[key] / 60), draft[key] % 60),
      onChange: (event, date) => {
        if (event.type === 'set' && date) set({ [key]: date.getHours() * 60 + date.getMinutes() });
      },
    });

  const count = draft.packages.length;
  const problem =
    draft.days.length === 0 ? 'Choose at least one day.'
    : draft.startMinute === draft.endMinute ? 'Start and end need to be different times.'
    : draft.mode === 'chosen' && count === 0 ? 'Choose at least one app.'
    : null;

  const failed = (e: unknown) => Alert.alert('Could not save', e instanceof Error ? e.message : String(e));
  const save = () =>
    blocker.saveSchedule({ ...draft, name: draft.name.trim() || 'Focus' }).then(() => router.back(), failed);
  const remove = () =>
    Alert.alert('Delete this schedule?', 'A session that is already running will carry on.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => blocker.deleteSchedule(draft.id!).then(() => router.back(), failed) },
    ]);

  return (
    <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
      <Card>
        <Text kind="heading">Name</Text>
        <TextInput
          accessibilityLabel="Schedule name"
          value={draft.name}
          maxLength={30}
          onChangeText={(name) => set({ name })}
          style={[styles.input, { backgroundColor: theme.surfaceStrong, color: theme.text }]}
        />
      </Card>
      <Card>
        <Text kind="heading">When</Text>
        <View style={styles.days}>
          {DAYS.map(({ day, short, name }) => {
            const on = draft.days.includes(day);
            return (
              <Chip
                key={day}
                label={short}
                accessibilityLabel={name}
                selected={on}
                onPress={() => set({ days: on ? draft.days.filter((d) => d !== day) : [...draft.days, day] })}
              />
            );
          })}
        </View>
        <Row title="Starts" right={<Text style={styles.time}>{clock(draft.startMinute)}</Text>} onPress={() => pickTime('startMinute')} />
        <Row
          title="Ends"
          detail={draft.endMinute < draft.startMinute ? 'The next day' : undefined}
          right={<Text style={styles.time}>{clock(draft.endMinute)}</Text>}
          onPress={() => pickTime('endMinute')}
        />
      </Card>
      <Card>
        <Row
          title={draft.mode === 'chosen' ? 'Apps to pause' : 'Apps to keep open'}
          detail={count === 0 && draft.mode === 'allExcept' ? 'Everything is paused' : `${count} chosen`}
          right={<Text style={styles.link}>Change</Text>}
          onPress={() => setPicking(true)}
        />
        <Row
          title="Locked"
          detail="You can't end it early. Earns 1.5x XP."
          right={<Switch accessibilityLabel="Locked" value={draft.beast} onValueChange={(beast) => set({ beast })} />}
        />
      </Card>
      {problem ? <Text muted>{problem}</Text> : earnsXp === false && <Text kind="small" muted>{NO_XP}</Text>}
      <Button label="Save schedule" disabled={problem !== null} onPress={save} />
      {draft.id && <Button kind="danger" label="Delete schedule" onPress={remove} />}

      <Modal visible={picking} animationType="slide" onRequestClose={() => setPicking(false)}>
        <View style={[styles.modal, { backgroundColor: theme.background, paddingTop: insets.top + Space.md }]}>
          <AppPicker value={{ mode: draft.mode, packages: draft.packages }} onChange={set} onDone={() => setPicking(false)} />
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: Space.md, paddingBottom: 64, gap: Space.md },
  input: { minHeight: 52, borderRadius: Radius.md, paddingHorizontal: Space.md, fontSize: 16 },
  days: { flexDirection: 'row', flexWrap: 'wrap', gap: Space.sm },
  time: { fontWeight: '600', fontVariant: ['tabular-nums'] },
  link: { fontWeight: '600', textDecorationLine: 'underline' },
  modal: { flex: 1 },
});
