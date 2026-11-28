import type { PropsWithChildren, ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, sizes, spacing } from '@/theme/theme';

interface ScreenProps extends PropsWithChildren {
  /** Scrollable content (default) or a fixed container. */
  scroll?: boolean;
  /** Reserve space for the floating tab bar. */
  withTabBar?: boolean;
  padded?: boolean;
  /** Pinned under the content, above the keyboard (primary action of a form). */
  footer?: ReactNode;
  style?: ViewStyle;
}

/** The first design drew two soft halos behind every screen. The page is flat now; kept so screens need no change. */
export function Halos() {
  return null;
}

export function Screen({ children, scroll = true, withTabBar = false, padded = true, footer, style }: ScreenProps) {
  const insets = useSafeAreaInsets();
  const bottomPad = withTabBar ? sizes.tabBarHeight + sizes.tabBarBottomGap + insets.bottom + spacing.lg : footer ? spacing.lg : insets.bottom + spacing.lg;
  const horizontal = padded ? spacing.screen : 0;
  const content: ViewStyle = { paddingTop: insets.top + spacing.lg, paddingBottom: bottomPad, paddingHorizontal: horizontal };
  return (
    <View style={styles.root}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {scroll ? (
          <ScrollView style={styles.flex} contentContainerStyle={[styles.grow, content, style]} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            {children}
          </ScrollView>
        ) : (
          <View style={[styles.flex, content, style]}>{children}</View>
        )}
        {footer ? <View style={[styles.footer, { paddingHorizontal: horizontal, paddingBottom: insets.bottom + spacing.md }]}>{footer}</View> : null}
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  grow: { flexGrow: 1 },
  footer: { paddingTop: spacing.md, gap: spacing.sm },
});
