import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { RegulatedReasons } from '@/features/moderation/RegulatedReasons';
import { fr } from '@/i18n/fr';
import { spacing } from '@/theme/theme';
import { PillButton, Sheet, Text, TextField } from '@/ui';

export interface NoteSheetProps {
  visible: boolean;
  title: string;
  hint: string;
  label: string;
  placeholder: string;
  /** Minimum length of the text; 0 makes it optional. */
  minLength: number;
  tooShort: string;
  confirmLabel: string;
  danger?: boolean;
  /** Shows the ready-made reasons for regulated goods and services (refusing a post). */
  regulatedReasons?: boolean;
  onClose: () => void;
  /** Rejects with an Error whose message can be shown as is. */
  onConfirm: (text: string) => Promise<void>;
}

/** A sheet with one text to write and one button: lifting a decision, answering or sending an appeal. */
export function NoteSheet({ visible, title, hint, label, placeholder, minLength, tooShort, confirmLabel, danger = false, regulatedReasons = false, onClose, onConfirm }: NoteSheetProps) {
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const close = () => {
    onClose();
    setText('');
    setError(null);
  };

  const submit = async () => {
    if (text.trim().length < minLength) {
      setError(tooShort);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onConfirm(text);
      close();
    } catch (e) {
      setError(e instanceof Error ? e.message : fr.errors.generic);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet visible={visible} onClose={close} title={title}>
      <Text tone="secondary">{hint}</Text>
      {regulatedReasons ? (
        <RegulatedReasons
          value={text}
          onPick={(t) => {
            setText(t);
            setError(null);
          }}
        />
      ) : null}
      <View style={styles.block}>
        <TextField
          label={label}
          optional={minLength === 0 ? fr.common.optional : undefined}
          error={error}
          value={text}
          onChangeText={(t) => {
            setText(t);
            if (error) setError(null);
          }}
          placeholder={placeholder}
          maxLength={1000}
          multiline
          autoGrowMax={AUTO_GROW_MAX}
          testID="note-text"
        />
      </View>
      <PillButton label={confirmLabel} variant={danger ? 'danger' : 'primary'} size="lg" fullWidth loading={busy} onPress={submit} style={styles.block} testID="note-confirm" />
    </Sheet>
  );
}

/** Tall enough to read a whole ready-made reason without scrolling. */
const AUTO_GROW_MAX = 260;

const styles = StyleSheet.create({ block: { marginTop: spacing.lg } });
