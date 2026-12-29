import type { PropsWithChildren } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { fr } from '@/i18n/fr';
import { colors, radius, shadows, spacing } from '@/theme/theme';
import { Text } from '@/ui/Text';
import { useDesktop } from '@/ui/useDesktop';

export interface SheetProps extends PropsWithChildren {
  visible: boolean;
  onClose: () => void;
  title?: string;
}

/** Bottom sheet: dimmed backdrop (tap to close), white panel with rounded top corners. */
export function Sheet({ visible, onClose, title, children }: SheetProps) {
  const insets = useSafeAreaInsets();
  // on a computer screen a panel as wide as the window would be lost: a dialog in the middle
  const desktop = useDesktop();
  return (
    <Modal visible={visible} transparent animationType={Platform.OS === 'web' ? 'none' : 'slide'} onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView style={[styles.root, desktop && styles.rootDesktop]} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityRole="button" accessibilityLabel={fr.common.close} />
        <View style={[styles.panel, shadows.floating, { paddingBottom: insets.bottom + spacing.lg }, desktop && styles.panelDesktop]} accessibilityViewIsModal>
          {desktop ? null : <View style={styles.handle} />}
          {title ? (
            <Text variant="h3" style={styles.title}>
              {title}
            </Text>
          ) : null}
          {children}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: colors.scrim },
  panel: { backgroundColor: colors.surface, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, paddingHorizontal: spacing.screen, paddingTop: spacing.md, maxHeight: '88%' },
  rootDesktop: { justifyContent: 'center', alignItems: 'center' },
  panelDesktop: { width: '100%', maxWidth: 560, borderRadius: radius.xl, paddingTop: spacing.xl },
  handle: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: colors.handle, marginBottom: spacing.lg },
  title: { marginBottom: spacing.sm },
});
