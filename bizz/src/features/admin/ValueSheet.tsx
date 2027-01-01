import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { fr } from '@/i18n/fr';
import { spacing } from '@/theme/theme';
import { PillButton, Sheet, Text, TextField } from '@/ui';

export interface ValueSheetProps {
  title: string;
  hint?: string;
  label: string;
  initial: string;
  numeric?: boolean;
  maxLength?: number;
  onClose: () => void;
  /** Rejects with an Error whose message can be shown as is. */
  onConfirm: (text: string) => Promise<void>;
}

/**
 * One value to type and save. Mount it only while it is open, with a `key` per thing edited:
 * the field then starts from the current value each time.
 */
export function ValueSheet({ title, hint, label, initial, numeric = false, maxLength = 60, onClose, onConfirm }: ValueSheetProps) {
  const [text, setText] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await onConfirm(text.trim());
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : fr.errors.generic);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet visible onClose={onClose} title={title}>
      {hint ? <Text tone="secondary">{hint}</Text> : null}
      <View style={styles.block}>
        <TextField
          label={label}
          error={error}
          value={text}
          onChangeText={(t) => {
            setText(numeric ? t.replace(/[^0-9]/g, '') : t);
            if (error) setError(null);
          }}
          keyboardType={numeric ? 'number-pad' : 'default'}
          maxLength={numeric ? 6 : maxLength}
          autoFocus
          returnKeyType="done"
          onSubmitEditing={() => void submit()}
          testID="value-input"
        />
      </View>
      <PillButton label={fr.common.save} variant="accent" size="lg" fullWidth loading={busy} disabled={text.trim() === ''} onPress={submit} style={styles.block} testID="value-save" />
    </Sheet>
  );
}

const styles = StyleSheet.create({ block: { marginTop: spacing.lg } });
