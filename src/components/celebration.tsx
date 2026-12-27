import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import { Modal, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Badge } from '@/components/badge';
import { Biscuit } from '@/components/biscuit';
import { Button, Meter, Text } from '@/components/ui';
import { Brights, INK, Radius, Space } from '@/constants/theme';
import { useBlocker, useProgress } from '@/hooks/use-blocker';
import { duration } from '@/utils/format';
import { rewardFor, RULES } from '@/utils/progress';
import { getCelebrated, setCelebrated } from '@/utils/seen';

const RECENT = 12 * 60 * 60_000;
const PIECES = ['#FFFFFF', '#3A4BF0', '#FFE27A', '#19C99A', '#FFFFFF', '#FF5A4E', '#3A4BF0', '#FFE27A', '#FFFFFF', '#19C99A', '#3A4BF0', '#FFFFFF', '#FFE27A', '#FF5A4E'];

/** Congratulates on the latest finished session, once, whenever the app is next open. */
export function Celebration() {
  const { active } = useBlocker();
  const data = useProgress();
  const [closed, setClosed] = useState<string | null>(null);
  const [openedAt] = useState(() => Date.now());
  const last = data?.sessions.filter((s) => s.completed).at(-1);
  const seen = getCelebrated();

  useEffect(() => {
    // Nothing that happened before this page existed gets a party.
    if (data && seen === null) setCelebrated(last?.id ?? 'none');
  }, [data, last?.id, seen]);

  const show = !!data && !!last && !active && seen !== null && seen !== last.id && closed !== last.id && last.endedAt > openedAt - RECENT;
  if (!show) return null;
  const reward = rewardFor(data.sessions, data.days, last.id, last.endedAt);
  return (
    <Party
      key={last.id}
      reward={reward}
      focused={last.focusedMs}
      onClose={() => {
        setCelebrated(last.id);
        setClosed(last.id);
      }}
    />
  );
}

function Party({ reward, focused, onClose }: { reward: ReturnType<typeof rewardFor>; focused: number; onClose: () => void }) {
  const { fill, soft, ink } = Brights.orange;
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const still = useReducedMotion();
  const [share, setShare] = useState(still ? 1 : 0);
  useEffect(() => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    if (still) return;
    const from = performance.now() + 350;
    const timer = setInterval(() => {
      const part = Math.min(1, Math.max(0, (performance.now() - from) / 900));
      setShare(1 - (1 - part) ** 3);
      if (part === 1) clearInterval(timer);
    }, 32);
    return () => clearInterval(timer);
  }, [still]);

  const { after, xp, levelUp, badges } = reward;
  const from = levelUp ? 0 : after.xpIntoLevel - xp;
  return (
    <Modal visible animationType="slide" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <View style={[styles.page, { backgroundColor: fill, paddingTop: insets.top + Space.lg, paddingBottom: insets.bottom + Space.lg }]}>
        <View style={[styles.spot, { backgroundColor: soft }]} />
        {!still && PIECES.map((color, i) => (
          <Piece key={i} color={color} x={((i * 0.618) % 1) * width} fall={height} delay={(i % 7) * 260} />
        ))}
        <View style={styles.words}>
          <Text kind="title" color={ink} accessibilityRole="header" style={styles.center}>{levelUp ? `Level ${after.level}!` : 'You did it!'}</Text>
          <Text color={ink} style={[styles.center, styles.medium]}>{`${duration(focused)} just for you.`}</Text>
        </View>
        <Biscuit mood="done" size={Math.min(230, height * 0.28)} style={styles.biscuit} />
        <View style={styles.box}>
          <Text color={INK} style={styles.xp} accessibilityLabel={`${xp} XP earned`}>{xp > 0 ? `+${Math.round(xp * share)} XP` : 'Well done'}</Text>
          <Meter
            value={(from + (after.xpIntoLevel - from) * share) / RULES.xpPerLevel}
            label="Progress to the next level"
            track="#E6E4F7"
            fill="#3A4BF0"
          />
          <Text kind="small" color="#5F5985" style={styles.center}>
            {xp > 0
              ? `${RULES.xpPerLevel - after.xpIntoLevel} XP to level ${after.level + 1}`
              : 'This session did not earn XP, but it still counts toward your badges.'}
          </Text>
          {badges.length > 0 && (
            <View style={styles.badges}>
              {badges.map((b) => <Badge key={b.id} badge={b} ink={INK} />)}
            </View>
          )}
        </View>
        <Button kind="ink" label="Nice!" onPress={onClose} />
      </View>
    </Modal>
  );
}

function Piece({ color, x, fall, delay }: { color: string; x: number; fall: number; delay: number }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.set(withDelay(delay, withRepeat(withTiming(1, { duration: 2800, easing: Easing.linear }), 3)));
  }, [t, delay]);
  const style = useAnimatedStyle(() => ({
    transform: [
      { translateX: x + Math.sin(t.get() * 9 + x) * 18 },
      { translateY: -40 + t.get() * (fall + 80) },
      { rotate: `${t.get() * 720}deg` },
    ],
  }));
  return <Animated.View pointerEvents="none" style={[styles.piece, { backgroundColor: color }, style]} />;
}

const styles = StyleSheet.create({
  page: { flex: 1, paddingHorizontal: Space.lg, justifyContent: 'space-between', overflow: 'hidden' },
  spot: { position: 'absolute', width: 520, height: 520, borderRadius: 260, alignSelf: 'center', top: '14%' },
  piece: { position: 'absolute', left: 0, top: 0, width: 13, height: 13, borderRadius: 4 },
  words: { gap: Space.xs },
  center: { textAlign: 'center' },
  medium: { fontWeight: '500', fontSize: 18, lineHeight: 24 },
  biscuit: { alignSelf: 'center', marginBottom: -Space.md },
  box: { backgroundColor: '#FFFFFF', borderRadius: Radius.lg, padding: Space.lg, gap: Space.sm + 4 },
  xp: { fontSize: 48, lineHeight: 54, fontWeight: '900', textAlign: 'center', letterSpacing: -1, fontVariant: ['tabular-nums'] },
  badges: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', marginTop: Space.sm },
});
