import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text as RNText, TextInput, View, type TextInputProps, type TextProps, type ViewProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Radius, Space } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

const type = StyleSheet.create({
  title: { fontSize: 32, lineHeight: 38, fontWeight: '700', letterSpacing: -0.6 },
  heading: { fontSize: 20, lineHeight: 26, fontWeight: '600' },
  body: { fontSize: 16, lineHeight: 23 },
  small: { fontSize: 14, lineHeight: 20 },
});

export function Text({
  kind = 'body',
  muted,
  style,
  ...rest
}: TextProps & { kind?: keyof typeof type; muted?: boolean }) {
  const theme = useTheme();
  return <RNText {...rest} style={[type[kind], { color: muted ? theme.textMuted : theme.text }, style]} />;
}

/** A tab page. It paints its own background and keeps content clear of the status bar. */
export function TabPage({ title, children }: { title: string; children: ReactNode }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.tabPage, { backgroundColor: theme.background, paddingTop: insets.top }]}>
      <ScrollView contentContainerStyle={styles.tabContent}>
        <Text kind="title">{title}</Text>
        {children}
      </ScrollView>
    </View>
  );
}

export function Card({ style, ...rest }: ViewProps) {
  const theme = useTheme();
  return <View {...rest} style={[styles.card, { backgroundColor: theme.surface }, style]} />;
}

export function Button({
  label,
  onPress,
  kind = 'primary',
  disabled,
}: {
  label: string;
  onPress: () => void;
  kind?: 'primary' | 'quiet' | 'danger';
  disabled?: boolean;
}) {
  const theme = useTheme();
  const fill = kind === 'primary' ? theme.accent : theme.surfaceStrong;
  const ink = kind === 'primary' ? theme.onAccent : kind === 'danger' ? theme.danger : theme.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: fill, opacity: disabled ? 0.45 : pressed ? 0.8 : 1 },
      ]}>
      <RNText style={[styles.buttonText, { color: ink }]}>{label}</RNText>
    </Pressable>
  );
}

export function Chip({
  label,
  selected,
  onPress,
  accessibilityLabel,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  accessibilityLabel?: string;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.chip, { backgroundColor: selected ? theme.accent : theme.surfaceStrong }]}>
      <RNText style={[styles.chipText, { color: selected ? theme.onAccent : theme.text }]}>{label}</RNText>
    </Pressable>
  );
}

/** A label and supporting line with a control or value on the right. */
export function Row({
  title,
  detail,
  right,
  onPress,
}: {
  title: string;
  detail?: string;
  right?: ReactNode;
  onPress?: () => void;
}) {
  const body = (
    <>
      <View style={styles.rowText}>
        <Text style={styles.rowTitle}>{title}</Text>
        {detail ? <Text kind="small" muted>{detail}</Text> : null}
      </View>
      {right}
    </>
  );
  if (!onPress) return <View style={styles.row}>{body}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.row, { opacity: pressed ? 0.6 : 1 }]}>
      {body}
    </Pressable>
  );
}

export function Field({ label, ...rest }: TextInputProps & { label: string }) {
  const theme = useTheme();
  return (
    <View style={styles.field}>
      <Text kind="small" muted>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        {...rest}
        style={[styles.input, { backgroundColor: theme.surfaceStrong, color: theme.text }]}
      />
    </View>
  );
}

/** Minus and plus buttons around a value. */
export function Stepper({
  label,
  value,
  onChange,
  step = 1,
  min,
  max,
  format = String,
}: {
  label: string;
  value: number;
  onChange: (next: number) => void;
  step?: number;
  min: number;
  max: number;
  format?: (value: number) => string;
}) {
  return (
    <View style={styles.stepper}>
      <Text style={styles.rowTitle}>{label}</Text>
      <View style={styles.stepperControls}>
        <Chip label="−" accessibilityLabel={`Less, ${label}`} selected={false} onPress={() => onChange(Math.max(min, value - step))} />
        <Text accessibilityLiveRegion="polite" style={styles.stepperValue}>{format(value)}</Text>
        <Chip label="+" accessibilityLabel={`More, ${label}`} selected={false} onPress={() => onChange(Math.min(max, value + step))} />
      </View>
    </View>
  );
}

export function Meter({ value, label }: { value: number; label: string }) {
  const theme = useTheme();
  const part = Math.min(1, Math.max(0, value));
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(part * 100) }}
      style={[styles.meter, { backgroundColor: theme.surfaceStrong }]}>
      <View style={[styles.meterFill, { backgroundColor: theme.highlight, width: `${part * 100}%` }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: Space.xs },
  input: { minHeight: 52, borderRadius: Radius.md, paddingHorizontal: Space.md, fontSize: 16 },
  stepper: { gap: Space.sm },
  stepperControls: { flexDirection: 'row', alignItems: 'center', gap: Space.md },
  stepperValue: { flex: 1, textAlign: 'center', fontSize: 22, lineHeight: 28, fontWeight: '600', fontVariant: ['tabular-nums'] },
  meter: { height: 10, borderRadius: Radius.full, overflow: 'hidden' },
  meterFill: { height: '100%', borderRadius: Radius.full },
  tabPage: { flex: 1 },
  tabContent: { padding: Space.md, paddingTop: Space.lg, paddingBottom: 120, gap: Space.md },
  card: { borderRadius: Radius.lg, padding: Space.lg, gap: Space.md },
  button: {
    minHeight: 56,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Space.lg,
  },
  buttonText: { fontSize: 17, fontWeight: '600' },
  chip: {
    minHeight: 48,
    minWidth: 48,
    paddingHorizontal: Space.md,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipText: { fontSize: 15, fontWeight: '600' },
  row: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: Space.md },
  rowText: { flex: 1 },
  rowTitle: { fontWeight: '600' },
});
