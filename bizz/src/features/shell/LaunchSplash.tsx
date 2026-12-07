import { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSequence, withSpring, withTiming } from 'react-native-reanimated';

import { colors } from '@/theme/theme';
import { BizzMarkPart } from '@/ui/icons';

/** Width of the logo on the native launch screen (`imageWidth` of expo-splash-screen in app.json). */
export const SPLASH_LOGO_SIZE = 140;

/**
 * Takes over from the native launch screen with the same picture (the symbol, centred, on white),
 * then animates it once the app is ready: the two strokes swing apart and back, the dot jumps,
 * and the whole logo grows while the screen fades out onto the app. With "reduce motion" on, it
 * only fades. Covers the app (and catches its touches) until it is gone.
 */
export function LaunchSplash({ ready }: { ready: boolean }) {
  const [done, setDone] = useState(false);
  const still = useReducedMotion();
  const swing = useSharedValue(0);
  const jump = useSharedValue(0);
  const grow = useSharedValue(1);
  const fade = useSharedValue(1);

  useEffect(() => {
    if (!ready) return;
    // the native screen fades out for 200 ms over this identical picture: start once it is gone
    const start = 200;
    if (still) {
      fade.set(withDelay(start, withTiming(0, { duration: 250 })));
    } else {
      swing.set(withDelay(start, withSequence(withTiming(1, { duration: 200, easing: Easing.out(Easing.quad) }), withSpring(0, { damping: 7, stiffness: 260, mass: 0.6 }))));
      jump.set(withDelay(start + 60, withSequence(withTiming(1, { duration: 220, easing: Easing.out(Easing.quad) }), withSpring(0, { damping: 6, stiffness: 300, mass: 0.5 }))));
      grow.set(withDelay(start + 700, withTiming(1.25, { duration: 320, easing: Easing.in(Easing.quad) })));
      fade.set(withDelay(start + 720, withTiming(0, { duration: 300 })));
    }
    const timer = setTimeout(() => setDone(true), start + (still ? 300 : 1080));
    return () => clearTimeout(timer);
  }, [ready, still, swing, jump, grow, fade]);

  const screenStyle = useAnimatedStyle(() => ({ opacity: fade.get() }));
  const logoStyle = useAnimatedStyle(() => ({ transform: [{ scale: grow.get() }] }));
  const topStyle = useAnimatedStyle(() => ({ transform: [{ translateX: -10 * swing.get() }, { rotate: `${-6 * swing.get()}deg` }] }));
  const bottomStyle = useAnimatedStyle(() => ({ transform: [{ translateX: 10 * swing.get() }, { rotate: `${6 * swing.get()}deg` }] }));
  const dotStyle = useAnimatedStyle(() => ({ transform: [{ translateY: -28 * jump.get() }, { scale: 1 + 0.4 * jump.get() }], transformOrigin: '93% 5.5%' }));

  if (done) return null;
  return (
    <Animated.View style={[StyleSheet.absoluteFill, styles.screen, screenStyle]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID="launch-splash">
      <Animated.View style={[styles.logo, logoStyle]}>
        <Animated.View style={[StyleSheet.absoluteFill, topStyle]}>
          <BizzMarkPart part="top" color={colors.text} size={SPLASH_LOGO_SIZE} />
        </Animated.View>
        <Animated.View style={[StyleSheet.absoluteFill, bottomStyle]}>
          <BizzMarkPart part="bottom" color={colors.accent} size={SPLASH_LOGO_SIZE} />
        </Animated.View>
        <Animated.View style={[StyleSheet.absoluteFill, dotStyle]}>
          <BizzMarkPart part="dot" color={colors.accent} size={SPLASH_LOGO_SIZE} />
        </Animated.View>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center', zIndex: 1000 },
  logo: { width: SPLASH_LOGO_SIZE, height: SPLASH_LOGO_SIZE },
});
