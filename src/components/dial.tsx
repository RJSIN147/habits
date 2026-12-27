import * as Haptics from 'expo-haptics';
import { Pressable, StyleSheet, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Svg, { Circle } from 'react-native-svg';

import { Icon } from '@/components/icon';
import { Text } from '@/components/ui';
import { INK } from '@/constants/theme';

const STEP = 5;
const MAX = 120;
const RING = 26;

/** Sets the session length. Drag around the ring, or use the minus and plus buttons. */
export function Dial({ minutes, onChange, size }: { minutes: number; onChange: (minutes: number) => void; size: number }) {
  const radius = (size - RING) / 2 - 7;
  const around = 2 * Math.PI * radius;
  const angle = (minutes / MAX) * 2 * Math.PI;

  const set = (next: number) => {
    const value = Math.min(MAX, Math.max(STEP, next));
    if (value === minutes) return;
    Haptics.selectionAsync().catch(() => {});
    onChange(value);
  };
  const drag = (e: { x: number; y: number }) => {
    const turn = Math.atan2(e.x - size / 2, size / 2 - e.y) / (2 * Math.PI);
    const next = Math.round((((turn + 1) % 1) * MAX) / STEP) * STEP;
    // Stops at the top instead of jumping between 5 minutes and 2 hours.
    if (Math.abs(next - minutes) > MAX / 2) return set(minutes > MAX / 2 ? MAX : STEP);
    set(next);
  };
  // The gesture handler keeps the page from scrolling while the ring is dragged.
  const pan = usePanGesture({ minDistance: 2, runOnJS: true, disableReanimated: true, onActivate: drag, onUpdate: drag });

  return (
    <View style={styles.row}>
      <Nudge label="Less time" icon="remove" onPress={() => set(minutes - STEP)} />
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Session length"
        accessibilityValue={{ text: `${minutes} minutes` }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => set(minutes + (e.nativeEvent.actionName === 'increment' ? STEP : -STEP))}
        style={{ width: size, height: size }}>
        <GestureDetector gesture={pan}>
          <View collapsable={false} style={{ width: size, height: size }}>
            <Svg width={size} height={size}>
              <Circle cx={size / 2} cy={size / 2} r={size / 2} fill="#FFFFFF" />
              <Circle cx={size / 2} cy={size / 2} r={radius} stroke="#E6E4F7" strokeWidth={RING} fill="none" />
              <Circle
                cx={size / 2}
                cy={size / 2}
                r={radius}
                stroke="#3A4BF0"
                strokeWidth={RING}
                strokeLinecap="round"
                fill="none"
                strokeDasharray={`${(minutes / MAX) * around} ${around}`}
                transform={`rotate(-90 ${size / 2} ${size / 2})`}
              />
              <Circle cx={size / 2 + radius * Math.sin(angle)} cy={size / 2 - radius * Math.cos(angle)} r={19} fill={INK} />
              <Circle cx={size / 2 + radius * Math.sin(angle)} cy={size / 2 - radius * Math.cos(angle)} r={7} fill="#FFCB2E" />
            </Svg>
          </View>
        </GestureDetector>
        {/* Sits over the ring, so swiping across the number still scrolls the page. */}
        <View style={[styles.middle, { inset: RING + 12 }]}>
          <Text color={INK} style={styles.number}>{String(minutes)}</Text>
          <Text color={INK} style={styles.unit}>minutes</Text>
        </View>
      </View>
      <Nudge label="More time" icon="add" onPress={() => set(minutes + STEP)} />
    </View>
  );
}

function Nudge({ label, icon, onPress }: { label: string; icon: 'add' | 'remove'; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.nudge, { transform: [{ scale: pressed ? 0.9 : 1 }] }]}>
      <Icon name={icon} color={INK} size={26} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  middle: { position: 'absolute', borderRadius: 999, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  number: { fontSize: 72, lineHeight: 78, fontWeight: '900', letterSpacing: -2, fontVariant: ['tabular-nums'] },
  unit: { fontWeight: '500', marginTop: -4 },
  nudge: { width: 48, height: 48, borderRadius: 24, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
});
