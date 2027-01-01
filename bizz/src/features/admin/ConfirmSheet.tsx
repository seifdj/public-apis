import { StyleSheet, View } from 'react-native';

import { fr } from '@/i18n/fr';
import { spacing } from '@/theme/theme';
import { PillButton, Sheet, Text } from '@/ui';

export interface ConfirmSheetProps {
  visible: boolean;
  title: string;
  body: string;
  confirmLabel: string;
  danger?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

/** "Are you sure?" as a bottom sheet: unlike native alerts it also works in the web build. */
export function ConfirmSheet({ visible, title, body, confirmLabel, danger, loading, onConfirm, onClose }: ConfirmSheetProps) {
  return (
    <Sheet visible={visible} onClose={onClose} title={title}>
      <Text tone="secondary">{body}</Text>
      <View style={styles.actions}>
        <PillButton label={confirmLabel} variant={danger ? 'danger' : 'primary'} fullWidth loading={loading} onPress={onConfirm} testID="confirm-yes" />
        <PillButton label={fr.common.cancel} variant="secondary" fullWidth onPress={onClose} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({ actions: { gap: spacing.sm, marginTop: spacing.lg } });
