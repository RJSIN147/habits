import * as Haptics from 'expo-haptics';
import { useFocusEffect } from 'expo-router';
import { useCallback, type ReactNode } from 'react';
import {
  Pressable, ScrollView, StyleSheet, Switch, Text as RNText, TextInput, View,
  type SwitchProps, type TextInputProps, type TextProps, type ViewProps,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Biscuit, type Mood } from '@/components/biscuit';
import { Brights, FONT, INK, Radius, Space, type Bright } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { holdStatusBar } from '@/utils/status-bar';

const type = StyleSheet.create({
  title: { fontSize: 36, lineHeight: 40, fontWeight: '900', letterSpacing: -0.6 },
  heading: { fontSize: 21, lineHeight: 26, fontWeight: '700', letterSpacing: -0.2 },
  body: { fontSize: 16, lineHeight: 23 },
  small: { fontSize: 14, lineHeight: 20 },
});

export function Text({
  kind = 'body',
  muted,
  color,
  style,
  ...rest
}: TextProps & { kind?: keyof typeof type; muted?: boolean; color?: string }) {
  const theme = useTheme();
  return (
    <RNText {...rest} style={[styles.font, type[kind], { color: color ?? (muted ? theme.textMuted : theme.text) }, style]} />
  );
}

/** Matches the clock and battery icons to a bright page while that page is in front. */
export function useBrightBar(bright: Bright) {
  useFocusEffect(useCallback(() => holdStatusBar(Brights[bright].bar), [bright]));
}

/** A tab page: a bright header with Biscuit sitting in it, then the content. */
export function TabPage({
  title,
  line,
  bright,
  mood,
  action,
  children,
}: {
  title: string;
  /** What Biscuit has to say about this page. */
  line: string;
  bright: Bright;
  mood: Mood;
  action?: ReactNode;
  children: ReactNode;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { fill, soft, ink } = Brights[bright];
  useBrightBar(bright);
  return (
    <View style={[styles.tabPage, { backgroundColor: theme.background }]}>
      {/* Keeps the status bar bright once the header has scrolled away. */}
      <View style={{ height: insets.top, backgroundColor: fill, zIndex: 1 }} />
      <ScrollView contentContainerStyle={styles.tabScroll}>
        <View style={[styles.header, { backgroundColor: fill }]}>
          <View style={[styles.blob, { backgroundColor: soft }]} />
          <View style={styles.headerText}>
            <Text kind="title" color={ink} accessibilityRole="header">{title}</Text>
            <Text color={ink} style={styles.line}>{line}</Text>
          </View>
          <Biscuit mood={mood} size={124} style={styles.headerBiscuit} />
          {action}
        </View>
        <View style={styles.tabContent}>{children}</View>
      </ScrollView>
    </View>
  );
}

export function Card({ style, ...rest }: ViewProps) {
  const theme = useTheme();
  return <View {...rest} style={[styles.card, { backgroundColor: theme.surface }, style]} />;
}

const FILLS = {
  primary: { fill: '#3A4BF0', edge: '#2430AE', ink: '#FFFFFF' },
  go: { fill: '#D8322C', edge: '#97201B', ink: '#FFFFFF' },
  sun: { fill: '#FFCB2E', edge: '#D69A00', ink: INK },
  ink: { fill: INK, edge: '#07031C', ink: '#FFFFFF' },
} as const;

/** A thick button that sinks when pressed. `plain` is text only. */
export function Button({
  label,
  onPress,
  kind = 'primary',
  disabled,
  color,
}: {
  label: string;
  onPress: () => void;
  kind?: keyof typeof FILLS | 'quiet' | 'danger' | 'plain';
  disabled?: boolean;
  /** Text color, for plain buttons on a bright page. */
  color?: string;
}) {
  const theme = useTheme();
  const quiet = { fill: theme.surfaceStrong, edge: theme.background === '#120D2E' ? '#241C50' : '#C9C5E8', ink: theme.text };
  const look =
    kind === 'plain' ? { fill: 'transparent', edge: 'transparent', ink: theme.text }
    : kind === 'quiet' ? quiet
    : kind === 'danger' ? { ...quiet, ink: theme.danger }
    : FILLS[kind];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPressIn={() => void Haptics.selectionAsync().catch(() => {})}
      onPress={onPress}
      style={({ pressed }) => [
        styles.edge,
        { backgroundColor: look.edge, opacity: disabled ? 0.45 : 1 },
        pressed && (kind === 'plain' ? styles.faded : styles.sunk),
      ]}>
      <View style={[styles.button, { backgroundColor: look.fill }]}>
        <Text color={color ?? look.ink} style={styles.buttonText}>{label}</Text>
      </View>
    </Pressable>
  );
}

export function Chip({
  label,
  selected,
  onPress,
  accessibilityLabel,
  share,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  accessibilityLabel?: string;
  /** Splits the row evenly instead of fitting the label. */
  share?: boolean;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ selected }}
      onPress={() => {
        Haptics.selectionAsync().catch(() => {});
        onPress();
      }}
      style={({ pressed }) => [
        styles.chip,
        share && styles.share,
        { backgroundColor: selected ? theme.accent : theme.surfaceStrong, transform: [{ scale: pressed ? 0.94 : 1 }] },
      ]}>
      <Text color={selected ? theme.onAccent : theme.text} style={styles.chipText}>{label}</Text>
    </Pressable>
  );
}

export function Toggle(props: SwitchProps) {
  return <Switch {...props} thumbColor="#FFFFFF" trackColor={{ true: '#12A57E', false: '#8E88B8' }} />;
}

/** The word on the right of a row that opens something. */
export function RowLink({ children }: { children: string }) {
  const theme = useTheme();
  return <Text color={theme.accent} style={styles.rowLink}>{children}</Text>;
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
        style={[styles.font, styles.input, { backgroundColor: theme.surfaceStrong, color: theme.text }]}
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

export function Meter({ value, label, track, fill }: { value: number; label: string; track?: string; fill?: string }) {
  const theme = useTheme();
  const part = Math.min(1, Math.max(0, value));
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(part * 100) }}
      style={[styles.meter, { backgroundColor: track ?? theme.surfaceStrong }]}>
      <View style={[styles.meterFill, { backgroundColor: fill ?? theme.highlight, width: `${part * 100}%` }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: Space.xs },
  input: { minHeight: 52, borderRadius: Radius.md, paddingHorizontal: Space.md, fontSize: 16 },
  stepper: { gap: Space.sm },
  stepperControls: { flexDirection: 'row', alignItems: 'center', gap: Space.md },
  stepperValue: { flex: 1, textAlign: 'center', fontSize: 22, lineHeight: 28, fontWeight: '700', fontVariant: ['tabular-nums'] },
  meter: { height: 14, borderRadius: Radius.full, overflow: 'hidden' },
  meterFill: { height: '100%', borderRadius: Radius.full },
  font: { fontFamily: FONT },
  tabPage: { flex: 1 },
  tabScroll: { paddingBottom: 120 },
  tabContent: { padding: Space.md, paddingTop: Space.lg, gap: Space.md },
  header: {
    minHeight: 148,
    paddingLeft: Space.lg,
    paddingTop: Space.md,
    flexDirection: 'row',
    alignItems: 'flex-end',
    borderBottomLeftRadius: 36,
    borderBottomRightRadius: 36,
    overflow: 'hidden',
  },
  blob: { position: 'absolute', width: 240, height: 240, borderRadius: 120, right: -50, top: -10 },
  headerText: { flex: 1, gap: Space.xs, paddingBottom: Space.lg },
  line: { fontWeight: '500' },
  headerBiscuit: { marginRight: Space.md, marginBottom: -30 },
  card: { borderRadius: Radius.lg, padding: Space.lg, gap: Space.md },
  edge: { borderRadius: Radius.md, paddingBottom: 5 },
  sunk: { paddingBottom: 1, marginTop: 4 },
  faded: { opacity: 0.6 },
  button: {
    minHeight: 54,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Space.lg,
    paddingVertical: Space.sm,
  },
  buttonText: { fontSize: 18, fontWeight: '700', textAlign: 'center' },
  chip: {
    minHeight: 48,
    minWidth: 48,
    paddingHorizontal: Space.md,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  share: { flex: 1, minWidth: 0, paddingHorizontal: 0 },
  chipText: { fontSize: 15, fontWeight: '700' },
  rowLink: { fontWeight: '700' },
  row: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: Space.md },
  rowText: { flex: 1, gap: 2 },
  rowTitle: { fontWeight: '700' },
});
