import { BlurView } from 'expo-blur';
import type { BottomTabBarProps } from 'expo-router/tabs';
import { type ComponentType, type PropsWithChildren, useEffect } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useUiStore } from '@/store/ui';
import { blur, colors, motion, radius, shadows, sizes } from '@/theme/theme';
import { CutShape } from '@/ui/CutBox';
import { Plus } from '@/ui/icons';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';

export interface TabIconProps {
  color: string;
  size: number;
  strokeWidth?: number;
}

export interface GlassTabBarProps extends BottomTabBarProps {
  /** Route name -> line icon. */
  icons: Record<string, ComponentType<TabIconProps>>;
  /**
   * Optional raised button in the middle. With `onPress` it is an action (the seller's +, which opens the publish screen).
   * With `route` it is one of the tabs, drawn in the middle instead of in the row (the searcher's search).
   */
  centerAction?: { label: string; icon?: ComponentType<TabIconProps>; onPress?: () => void; route?: string };
  /** Unread counters per route name. */
  badges?: Record<string, number | undefined>;
  /** Routes shown full screen over photos: the bar turns black there, to blend with the content. */
  darkRoutes?: string[];
}

const DARK = '#0A0A0A';

/** The icon of a tab gives a small bounce when its tab becomes the open one. */
function Pop({ active, children }: PropsWithChildren<{ active: boolean }>) {
  const scale = useSharedValue(1);
  useEffect(() => {
    if (active) scale.set(withSequence(withTiming(0.78, { duration: 90 }), withSpring(1, motion.pop)));
  }, [active, scale]);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  return <Animated.View style={animated}>{children}</Animated.View>;
}

/**
 * Tab bar docked to the bottom edge, full width, used by the four navigations. It takes its own
 * space under the screens (nothing is hidden behind it). Frosted glass on light screens, black on
 * the routes listed in `darkRoutes`. When `centerAction` is set, a raised button sits in the middle:
 * + for the seller (publish), the magnifier for the searcher (search).
 */
export function GlassTabBar({ state, descriptors, emitter, navigateToTab, icons, centerAction, badges, darkRoutes }: GlassTabBarProps) {
  const insets = useSafeAreaInsets();
  const glassMode = useUiStore((s) => s.glassMode);
  // Expo Router hides a tab with `href: null`; the option is not in the base type.
  const centerRoute = centerAction?.route ? state.routes.find((r) => r.name === centerAction.route) : undefined;
  const centerActive = !!centerRoute && state.routes[state.index]?.key === centerRoute.key;
  const routes = state.routes.filter((r) => r.key !== centerRoute?.key && (descriptors[r.key]?.options as { href?: string | null } | undefined)?.href !== null);
  const mid = Math.ceil(routes.length / 2);
  const dark = !!darkRoutes?.includes(state.routes[state.index]?.name ?? '');
  const on = dark ? '#FFFFFF' : colors.text;
  const off = dark ? 'rgba(255, 255, 255, 0.62)' : colors.textSecondary;

  const onCenter = () => {
    if (!centerRoute) return centerAction?.onPress?.();
    const event = emitter.emit({ type: 'tabPress', target: centerRoute.key, canPreventDefault: true });
    if (!centerActive && !event.defaultPrevented) navigateToTab(centerRoute.key);
  };

  const renderTab = (route: (typeof routes)[number]) => {
    const index = state.routes.findIndex((r) => r.key === route.key);
    const focused = state.index === index;
    const options = descriptors[route.key]?.options;
    const Icon = icons[route.name];
    const label = typeof options?.title === 'string' ? options.title : route.name;
    const badge = badges?.[route.name];
    const color = focused ? on : off;

    const onPress = () => {
      const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
      if (!focused && !event.defaultPrevented) navigateToTab(route.key);
    };

    return (
      <PressableScale
        key={route.key}
        accessibilityRole="tab"
        accessibilityState={{ selected: focused }}
        aria-selected={focused}
        accessibilityLabel={options?.tabBarAccessibilityLabel ?? label}
        onPress={onPress}
        onLongPress={() => emitter.emit({ type: 'tabLongPress', target: route.key })}
        pressedScale={0.88}
        style={styles.tab}
      >
        <View style={[styles.marker, focused && styles.markerOn]} />
        <View style={styles.iconWrap}>
          <Pop active={focused}>{Icon ? <Icon color={color} size={22} strokeWidth={focused ? 2.6 : 2} /> : null}</Pop>
          {badge ? (
            <View style={styles.badge} accessibilityLabel={`${badge}`}>
              <Text variant="label" style={styles.badgeText}>
                {badge > 99 ? '99+' : badge}
              </Text>
            </View>
          ) : null}
        </View>
        <Text variant="label" style={[styles.label, { color }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>
          {label}
        </Text>
      </PressableScale>
    );
  };

  return (
    <View style={[styles.bar, dark ? styles.barDark : styles.barLight, { paddingBottom: insets.bottom }]}>
      {!dark && glassMode === 'blur' ? <BlurView intensity={blur.intensity} tint={blur.tint} blurMethod={Platform.OS === 'android' ? 'dimezisBlurViewSdk31Plus' : undefined} style={StyleSheet.absoluteFill} /> : null}
      <View style={styles.row}>
        {routes.slice(0, centerAction ? mid : routes.length).map(renderTab)}
        {centerAction ? (
          <View style={styles.center}>
            <View style={[styles.marker, centerActive && styles.markerOn]} />
            {/* Two stacked cut tiles: the back one peeks out on the right and bottom, like a sticker with depth. */}
            <PressableScale
              accessibilityRole={centerRoute ? 'tab' : 'button'}
              accessibilityState={{ selected: centerActive }}
              aria-selected={centerActive}
              accessibilityLabel={centerAction.label}
              haptic="medium"
              pressedScale={0.9}
              hitSlop={6}
              onPress={onCenter}
              style={styles.plus}
            >
              <View style={styles.plusBack}>
                <CutShape color={dark ? '#FFFFFF' : colors.text} cut="md" radius={radius.sm} />
              </View>
              <View style={[styles.plusFront, shadows.glow]}>
                <CutShape color={colors.accent} cut="md" radius={radius.sm} />
                {centerAction.icon ? <centerAction.icon color={colors.textOnAccent} size={22} strokeWidth={3} /> : <Plus color={colors.textOnAccent} size={22} strokeWidth={3} />}
              </View>
            </PressableScale>
          </View>
        ) : null}
        {centerAction ? routes.slice(mid).map(renderTab) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { borderTopWidth: StyleSheet.hairlineWidth },
  barLight: { backgroundColor: colors.glassOpaque, borderTopColor: colors.border },
  barDark: { backgroundColor: DARK, borderTopColor: 'rgba(255, 255, 255, 0.14)' },
  row: { flexDirection: 'row', alignItems: 'stretch', height: sizes.tabBarHeight, paddingHorizontal: 6 },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3 },
  label: { fontSize: 9.5, lineHeight: 12, letterSpacing: 0.4 },
  iconWrap: { width: 36, height: 24, alignItems: 'center', justifyContent: 'center' },
  // the mark of the active tab hangs from the top edge of the bar
  marker: { position: 'absolute', top: 0, width: 22, height: 3, backgroundColor: 'transparent' },
  markerOn: { backgroundColor: colors.accent },
  center: { width: 76, alignItems: 'center', justifyContent: 'center' },
  plus: { width: sizes.plusButton, height: 38 },
  plusBack: { position: 'absolute', left: 4, right: -4, top: 4, bottom: -4 },
  plusFront: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: -5, right: -4, minWidth: 18, height: 18, paddingHorizontal: 4, borderRadius: 4, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  badgeText: { fontSize: 10, lineHeight: 12, letterSpacing: 0, color: colors.textOnAccent },
});
