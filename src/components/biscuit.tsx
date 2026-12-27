import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { useEffect } from 'react';
import { Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

const ART = {
  ready: [require('@/assets/biscuit/ready.svg'), require('@/assets/biscuit/ready-blink.svg')],
  focus: [require('@/assets/biscuit/focus.svg')],
  rest: [require('@/assets/biscuit/rest.svg'), require('@/assets/biscuit/rest-blink.svg')],
  done: [require('@/assets/biscuit/done.svg')],
  stop: [require('@/assets/biscuit/stop.svg'), require('@/assets/biscuit/stop-blink.svg')],
  sad: [require('@/assets/biscuit/sad.svg'), require('@/assets/biscuit/sad-blink.svg')],
};

export type Mood = keyof typeof ART;

const RATIO = 224 / 200;
const ease = Easing.inOut(Easing.quad);

/** The mascot. It breathes, blinks and hops when tapped. */
export function Biscuit({ mood, size, style }: { mood: Mood; size: number; style?: StyleProp<ViewStyle> }) {
  const still = useReducedMotion();
  const breath = useSharedValue(0);
  const blink = useSharedValue(0);
  const hop = useSharedValue(0);
  const [open, closed] = ART[mood];

  useEffect(() => {
    if (still) return;
    const slow = mood === 'focus' ? 2400 : 1600;
    breath.set(withRepeat(withTiming(1, { duration: slow, easing: ease }), -1, true));
    blink.set(
      withRepeat(
        withSequence(withDelay(3400, withTiming(1, { duration: 1 })), withDelay(140, withTiming(0, { duration: 1 }))),
        -1
      )
    );
    if (mood === 'done') hop.set(withRepeat(withTiming(1, { duration: 380, easing: Easing.out(Easing.quad) }), 6, true));
    return () => {
      cancelAnimation(breath);
      cancelAnimation(blink);
      cancelAnimation(hop);
      blink.set(0);
      hop.set(0);
    };
  }, [mood, still, breath, blink, hop]);

  const moving = useAnimatedStyle(() => ({
    transform: [
      { translateY: -hop.get() * size * 0.1 },
      { scaleY: 1 + breath.get() * 0.025 },
      { scaleX: 1 - breath.get() * 0.008 },
    ],
  }));
  const eyes = useAnimatedStyle(() => ({ opacity: closed ? blink.get() : 0 }));
  const awake = useAnimatedStyle(() => ({ opacity: closed ? 1 - blink.get() : 1 }));

  const poke = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    if (still) return;
    hop.set(
      withSequence(
        withTiming(1, { duration: 150, easing: Easing.out(Easing.quad) }),
        withTiming(0, { duration: 170, easing: Easing.in(Easing.quad) })
      )
    );
  };

  return (
    // Decoration: everything Biscuit reacts to is also said in words.
    <Pressable accessible={false} importantForAccessibility="no-hide-descendants" onPress={poke} style={style}>
      <Animated.View style={[{ width: size, height: size * RATIO, transformOrigin: 'bottom' }, moving]}>
        <Animated.View style={[StyleSheet.absoluteFill, awake]}>
          <Image source={open} style={styles.art} contentFit="contain" />
        </Animated.View>
        {closed && (
          <Animated.View style={[StyleSheet.absoluteFill, eyes]}>
            <Image source={closed} style={styles.art} contentFit="contain" />
          </Animated.View>
        )}
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({ art: { width: '100%', height: '100%' } });
