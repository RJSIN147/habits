import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, ScrollView, StyleSheet } from 'react-native';

import { blocker, getBlockerState } from '../../modules/habits-blocker/src/HabitsBlockerModule';
import { AppPicker } from '@/components/app-picker';
import { Button, Card, Stepper, Text } from '@/components/ui';
import { Space } from '@/constants/theme';

const failed = (e: unknown) => Alert.alert('Could not save', e instanceof Error ? e.message : String(e));

/** Edits one app's limit, or picks apps first when opened without one. */
export function EditLimit() {
  const { pkg } = useLocalSearchParams<{ pkg?: string }>();
  const [existing] = useState(() => getBlockerState().limits.find((l) => l.packageName === pkg));
  const [packages, setPackages] = useState<string[]>(existing ? [existing.packageName] : []);
  const [picked, setPicked] = useState(existing !== undefined);
  const [opens, setOpens] = useState(existing?.opensPerDay ?? 5);
  const [minutes, setMinutes] = useState(existing?.minutesPerOpen ?? 5);

  if (!picked) {
    return (
      <AppPicker
        onlyChoose
        value={{ mode: 'chosen', packages }}
        onChange={(next) => setPackages(next.packages)}
        onDone={() => (packages.length > 0 ? setPicked(true) : router.back())}
      />
    );
  }
  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Text kind="heading">{existing ? existing.label : packages.length === 1 ? '1 app' : `${packages.length} apps`}</Text>
      <Card>
        <Stepper label="Opens a day" value={opens} min={1} max={50} onChange={setOpens} />
        <Stepper label="Minutes each time" value={minutes} min={1} max={120} step={minutes >= 15 ? 5 : 1} onChange={setMinutes} />
      </Card>
      <Text muted>
        {`That is up to ${opens * minutes} ${opens * minutes === 1 ? 'minute' : 'minutes'} a day${packages.length > 1 ? ' for each app' : ''}. Staying within it earns 10 XP.`}
      </Text>
      <Text kind="small" muted>
        Every visit counts as an open. Coming back within 10 seconds is still the same visit.
      </Text>
      <Button label="Save limit" onPress={() => blocker.saveLimits(packages, opens, minutes).then(() => router.back(), failed)} />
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

const styles = StyleSheet.create({ page: { padding: Space.md, gap: Space.md } });
