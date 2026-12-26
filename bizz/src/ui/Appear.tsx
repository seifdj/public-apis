import { type PropsWithChildren, useEffect } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import { motion } from '@/theme/theme';

export interface AppearProps extends PropsWithChildren {
  /** Position in the screen: each block comes in a little after the previous one. */
  index?: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/**
 * Brings a block of a screen in: it fades and rises a few points, once, when it mounts.
 * Nothing moves when the phone asks for reduced motion.
 */
export function Appear({ index = 0, style, testID, children }: AppearProps) {
  const still = useReducedMotion();
  const progress = useSharedValue(still ? 1 : 0);

  useEffect(() => {
    progress.set(withDelay(Math.min(index, 8) * motion.appear.stagger, withTiming(1, { duration: motion.appear.duration, easing: Easing.out(Easing.cubic) })));
  }, [index, progress]);

  const animated = useAnimatedStyle(() => ({ opacity: progress.get(), transform: [{ translateY: (1 - progress.get()) * motion.appear.distance }] }));
  return (
    <Animated.View style={[style, animated]} testID={testID}>
      {children}
    </Animated.View>
  );
}
