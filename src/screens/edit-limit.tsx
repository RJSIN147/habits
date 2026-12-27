import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { blocker, getBlockerState } from '../../modules/habits-blocker/src/HabitsBlockerModule';
import { AppPicker } from '@/components/app-picker';
import { Dialog } from '@/components/dialog';
import { Button, Card, Chip, Stepper, Text } from '@/components/ui';
import { Space } from '@/constants/theme';
import { duration } from '@/utils/format';

const failed = (e: unknown) => Dialog.alert('Could not save', e instanceof Error ? e.message : String(e));

/** Edits one app's limit, or picks apps first when opened without one. */
export function EditLimit() {
  const { pkg } = useLocalSearchParams<{ pkg?: string }>();
  const [existing] = useState(() => getBlockerState().limits.find((l) => l.packageName === pkg));
  const [packages, setPackages] = useState<string[]>(existing ? [existing.packageName] : []);
  const [picked, setPicked] = useState(existing !== undefined);
  const [opens, setOpens] = useState(existing?.opensPerDay ?? 5);
  const [minutes, setMinutes] = useState(existing?.minutesPerOpen ?? 5);
  const [byTime, setByTime] = useState((existing?.dailyMinutes ?? 0) > 0);
  const [daily, setDaily] = useState(existing?.dailyMinutes || 30);

  if (!picked) {
    return (
      <AppPicker
        hint="Tick the apps you want to limit."
        value={{ mode: 'chosen', packages }}
        onChange={(next) => setPackages(next.packages)}
        onDone={() => (packages.length > 0 ? setPicked(true) : router.back())}
      />
    );
  }
  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Text kind="heading">{existing ? existing.label : packages.length === 1 ? '1 app' : `${packages.length} apps`}</Text>
      <View style={styles.wrap}>
        <Chip label="By opens" selected={!byTime} onPress={() => setByTime(false)} />
        <Chip label="By time" selected={byTime} onPress={() => setByTime(true)} />
      </View>
      {byTime ? (
        <>
          <Card>
            <Stepper
              label="Time a day" value={daily} min={5} max={720} step={daily >= 60 ? 15 : 5}
              format={(m) => duration(m * 60_000)} onChange={setDaily}
            />
          </Card>
          <Text muted>
            {`Open ${packages.length > 1 ? 'each app' : 'it'} as often as you like. It closes when the time is used up.`}
          </Text>
        </>
      ) : (
        <>
          <Card>
            <Stepper label="Opens a day" value={opens} min={1} max={50} onChange={setOpens} />
            <Stepper label="Minutes each time" value={minutes} min={1} max={120} step={minutes >= 15 ? 5 : 1} onChange={setMinutes} />
          </Card>
          <Text muted>
            {`That is up to ${opens * minutes} ${opens * minutes === 1 ? 'minute' : 'minutes'} a day${packages.length > 1 ? ' for each app' : ''}.`}
          </Text>
          <Text kind="small" muted>
            Every visit counts as an open. Coming back within 10 seconds is still the same visit.
          </Text>
        </>
      )}
      <Button label="Save limit" onPress={() => blocker.saveLimits(packages, opens, minutes, byTime ? daily : 0).then(() => router.back(), failed)} />
      {existing && (
        <Button
          kind="danger"
          label="Remove limit"
          onPress={() => blocker.deleteLimit(existing.packageName).then(() => router.back(), failed)}
        />
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: Space.md, gap: Space.md },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: Space.sm },
});
