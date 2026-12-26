import { BlurView } from 'expo-blur';
import type { BottomTabBarProps } from 'expo-router/tabs';
import { type ComponentType, type PropsWithChildren, useEffect } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useUiStore } from '@/store/ui';
import { blur, colors, fonts, fontScale, motion, shadows, sizes } from '@/theme/theme';
import { NavPlus } from '@/ui/icons';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';

export interface TabIconProps {
  color: string;
  size: number;
  strokeWidth?: number;
  /** The tab is open (the icons of the bottom bar turn their dot orange). */
  active?: boolean;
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

const DARK = colors.primary;
/** How much of the bottom safe area the labels may use; the home indicator keeps the rest. */
const HOME_INDICATOR_SHARE = 20;
const BOTTOM_MARGIN = 4;
const TOP_AIR = 4;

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
 * space under the screens (nothing is hidden behind it). White on light screens, black on the routes
 * listed in `darkRoutes`. When `centerAction` is set, a round orange button sits in the middle, lit by
 * its own glow: + for the seller (publish), the magnifier for the searcher (search). The open tab shows
 * its icon in ink on a soft pill, with an orange dot and a bolder label.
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
  const on = dark ? colors.textOnPrimary : colors.text;
  const off = dark ? colors.onInkSecondary : colors.textSecondary;

  // On a phone with a home indicator the system reserves a tall band at the bottom (34 points on an iPhone). The
  // indicator only fills the lowest 13 points of it: the labels come down to just above it, so there is no empty
  // strip under the bar. Without an indicator, a small margin under the labels.
  const bottomPad = Math.max(insets.bottom - HOME_INDICATOR_SHARE, BOTTOM_MARGIN);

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
        <View style={[styles.iconWrap, focused && (dark ? styles.iconOnDark : styles.iconOn)]}>
          <Pop active={focused}>{Icon ? <Icon color={color} size={23} strokeWidth={focused ? 2.2 : 2} active={focused} /> : null}</Pop>
          {badge ? (
            <View style={styles.badge} accessibilityLabel={`${badge}`}>
              <Text variant="label" style={styles.badgeText}>
                {badge > 99 ? '99+' : badge}
              </Text>
            </View>
          ) : null}
        </View>
        <Text variant="label" style={[styles.label, focused && styles.labelOn, { color }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>
          {label}
        </Text>
      </PressableScale>
    );
  };

  return (
    <View style={[styles.bar, dark ? styles.barDark : styles.barLight, { paddingBottom: bottomPad }]} testID="tab-bar">
      {!dark && glassMode === 'blur' ? <BlurView intensity={blur.intensity} tint={blur.tint} blurMethod={Platform.OS === 'android' ? 'dimezisBlurViewSdk31Plus' : undefined} style={StyleSheet.absoluteFill} /> : null}
      <View style={styles.row}>
        {routes.slice(0, centerAction ? mid : routes.length).map(renderTab)}
        {centerAction ? (
          <View style={styles.center}>
            <PressableScale
              accessibilityRole={centerRoute ? 'tab' : 'button'}
              accessibilityState={{ selected: centerActive }}
              aria-selected={centerActive}
              accessibilityLabel={centerAction.label}
              haptic="medium"
              pressedScale={0.9}
              hitSlop={6}
              onPress={onCenter}
              style={[styles.plus, !dark && shadows.glow, centerActive && (dark ? styles.plusOnDark : styles.plusOn)]}
            >
              {centerAction.icon ? <centerAction.icon color={colors.textOnAccent} size={21} strokeWidth={2.2} /> : <NavPlus color={colors.textOnAccent} size={21} strokeWidth={2.4} />}
            </PressableScale>
          </View>
        ) : null}
        {centerAction ? routes.slice(mid).map(renderTab) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {},
  // no line on top: a soft shadow going up separates the bar from the content
  barLight: { backgroundColor: colors.glassOpaque, ...shadows.bar },
  barDark: { backgroundColor: DARK, borderTopWidth: 1, borderTopColor: colors.onInkLine },
  // a little air above the icons and the round button, so they do not touch the top edge of the bar
  row: { flexDirection: 'row', alignItems: 'stretch', height: sizes.tabBarHeight + TOP_AIR, paddingTop: TOP_AIR, paddingHorizontal: 6 },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2 },
  label: { ...fontScale.s11 },
  labelOn: { fontFamily: fonts.bodyBold },
  iconWrap: { width: 50, height: 29, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  // open tab: a soft pill behind its icon
  iconOn: { backgroundColor: colors.highlight },
  iconOnDark: { backgroundColor: colors.onInkFill },
  center: { width: 72, alignItems: 'center', justifyContent: 'center' },
  // the one filled button of the bar: an orange disc
  plus: { width: sizes.plusButton, height: sizes.plusButton, borderRadius: sizes.plusButton / 2, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  // open tab: a thin ring around the button, since its colour does not change
  plusOn: { borderWidth: 2.5, borderColor: colors.text },
  plusOnDark: { borderWidth: 2.5, borderColor: colors.textOnPrimary },
  badge: { position: 'absolute', top: -3, right: 2, minWidth: 18, height: 18, paddingHorizontal: 4, borderRadius: 9, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  badgeText: { ...fontScale.s10, fontFamily: fonts.bodyBold, color: colors.textOnAccent },
});
