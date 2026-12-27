import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Keyboard, Modal, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { InstalledApp } from '../../modules/habits-blocker/src/HabitsBlocker.types';
import { blocker } from '../../modules/habits-blocker/src/HabitsBlockerModule';
import { Button, Chip, Text } from '@/components/ui';
import { Radius, Space } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { Selection } from '@/utils/selection';

export function AppPicker({
  value,
  onChange,
  onDone,
  hint,
}: {
  value: Selection;
  onChange: (next: Selection) => void;
  onDone: () => void;
  /** Replaces the pause options, for screens that just need a list of apps. */
  hint?: string;
}) {
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const [apps, setApps] = useState<InstalledApp[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  useEffect(() => {
    blocker.getInstalledApps().then(setApps, () => setFailed(true));
  }, []);

  const picked = new Set(value.packages);
  const shown = (apps ?? []).filter((a) => a.label.toLowerCase().includes(query.trim().toLowerCase()));
  // The two modes mean opposite things, so a list never carries over from one to the other.
  const setMode = (mode: Selection['mode']) => {
    if (mode !== value.mode) onChange({ mode, packages: [] });
  };
  const toggle = (pkg: string) => {
    Keyboard.dismiss();
    onChange({
      ...value,
      packages: picked.has(pkg) ? value.packages.filter((p) => p !== pkg) : [...value.packages, pkg],
    });
  };

  return (
    <View style={styles.fill}>
      <View style={styles.top}>
        {!hint && <View style={styles.modes}>
          <Chip label="Only some apps" selected={value.mode === 'chosen'} onPress={() => setMode('chosen')} />
          <Chip label="Everything except" selected={value.mode === 'allExcept'} onPress={() => setMode('allExcept')} />
        </View>}
        <Text kind="small" muted>
          {hint ?? (value.mode === 'chosen' ? 'Tick the apps you want to pause.' : 'Tick the apps that should stay open. Everything else is paused.')}
        </Text>
        <View style={styles.searchRow}>
          <TextInput
            accessibilityLabel="Search apps"
            placeholder="Search apps"
            placeholderTextColor={theme.textMuted}
            value={query}
            onChangeText={setQuery}
            onFocus={() => setSearching(true)}
            onBlur={() => setSearching(false)}
            style={[styles.search, { backgroundColor: theme.surface, color: theme.text }]}
          />
          {/* The keyboard covers the button at the bottom. */}
          {searching && <Button label="Done" onPress={onDone} />}
        </View>
      </View>
      <FlatList
        data={shown}
        keyExtractor={(a) => a.packageName}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          failed ? <Text muted>Could not load your apps. Go back and try again.</Text>
          : apps ? <Text muted>No apps match “{query}”.</Text>
          : <ActivityIndicator color={theme.accent} />
        }
        renderItem={({ item }) => {
          const on = picked.has(item.packageName);
          return (
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              accessibilityLabel={item.label}
              onPress={() => toggle(item.packageName)}
              style={[styles.app, on && { backgroundColor: theme.surfaceStrong }]}>
              <Image source={item.icon} style={styles.icon} />
              <Text style={styles.name} numberOfLines={1}>{item.label}</Text>
              <View style={[styles.box, { borderColor: on ? theme.accent : theme.textMuted }, on && { backgroundColor: theme.accent }]}>
                {on && <Text style={[styles.tick, { color: theme.onAccent }]}>✓</Text>}
              </View>
            </Pressable>
          );
        }}
      />
      <View style={[styles.done, { backgroundColor: theme.background, paddingBottom: insets.bottom + Space.md }]}>
        <Button label={picked.size > 0 ? `Done, ${picked.size} chosen` : 'Done'} onPress={onDone} />
      </View>
    </View>
  );
}

/** The picker as a full page over a form. */
export function AppPickerModal({ visible, ...picker }: { visible: boolean } & Parameters<typeof AppPicker>[0]) {
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={picker.onDone}>
      <View style={[styles.fill, { backgroundColor: theme.background, paddingTop: insets.top + Space.md }]}>
        <AppPicker {...picker} />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  top: { paddingHorizontal: Space.md, gap: Space.md, paddingBottom: Space.sm },
  modes: { flexDirection: 'row', flexWrap: 'wrap', gap: Space.sm },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: Space.sm },
  search: { flex: 1, minHeight: 52, borderRadius: Radius.md, paddingHorizontal: Space.md, fontSize: 16 },
  list: { padding: Space.sm },
  done: { paddingHorizontal: Space.md, paddingTop: Space.sm },
  app: { flexDirection: 'row', alignItems: 'center', gap: Space.md, padding: Space.sm, minHeight: 60, borderRadius: Radius.md },
  icon: { width: 40, height: 40 },
  name: { flex: 1 },
  box: { width: 26, height: 26, borderRadius: 8, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  tick: { fontSize: 15, lineHeight: 20, fontWeight: '700' },
});
