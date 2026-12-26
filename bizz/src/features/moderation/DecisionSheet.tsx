import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import type { Decision } from '@/features/moderation/api';
import { RegulatedReasons } from '@/features/moderation/RegulatedReasons';
import { fr } from '@/i18n/fr';
import { spacing } from '@/theme/theme';
import { Chip, PillButton, Sheet, Text, TextField } from '@/ui';

const DURATIONS = [1, 7, 30];

export interface DecisionSheetProps {
  /** The decision being confirmed; null closes the sheet. */
  decision: Decision | null;
  onClose: () => void;
  /** Applies the decision. Rejects with an Error whose message can be shown as is. */
  onConfirm: (reason: string, days: number) => Promise<void>;
}

/** Confirmation of a moderation decision: the reason (mandatory, sent to the person) and, for a suspension, how long. */
export function DecisionSheet({ decision, onClose, onConfirm }: DecisionSheetProps) {
  const [reason, setReason] = useState('');
  const [days, setDays] = useState(7);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const close = () => {
    onClose();
    setReason('');
    setDays(7);
    setError(null);
  };

  const submit = async () => {
    if (!decision) return;
    if (decision !== 'ignore' && reason.trim().length < 5) {
      setError(fr.moderation.reasonTooShort);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onConfirm(reason, days);
      close();
    } catch (e) {
      setError(e instanceof Error ? e.message : fr.errors.generic);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet visible={decision !== null} onClose={close} title={decision ? fr.moderation.sheetTitles[decision] : undefined}>
      {decision ? (
        <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <Text tone="secondary">{fr.moderation.sheetHints[decision]}</Text>
          {decision === 'suspend_shop' ? (
            <View style={styles.block}>
              <Text variant="label" tone="secondary">
                {fr.moderation.duration}
              </Text>
              <View style={styles.durations}>
                {DURATIONS.map((d) => (
                  <Chip key={d} label={fr.moderation.days(d)} selected={days === d} onPress={() => setDays(d)} testID={`duration-${d}`} />
                ))}
              </View>
            </View>
          ) : null}
          {decision === 'hide_post' || decision === 'warn' ? (
            <RegulatedReasons
              value={reason}
              onPick={(t) => {
                setReason(t);
                setError(null);
              }}
            />
          ) : null}
          <View style={styles.block}>
            <TextField
              label={fr.moderation.reason}
              optional={decision === 'ignore' ? fr.common.optional : undefined}
              hint={decision === 'ignore' ? fr.moderation.reasonOptional : fr.moderation.reasonHint}
              error={error}
              value={reason}
              onChangeText={(t) => {
                setReason(t);
                if (error) setError(null);
              }}
              placeholder={fr.moderation.reasonPlaceholder}
              maxLength={500}
              multiline
              autoGrowMax={AUTO_GROW_MAX}
              testID="decision-reason"
            />
          </View>
          <PillButton label={fr.moderation.confirm} variant={decision === 'ignore' ? 'primary' : 'danger'} size="lg" fullWidth loading={busy} onPress={submit} style={styles.block} testID="decision-confirm" />
        </ScrollView>
      ) : null}
    </Sheet>
  );
}

/** Tall enough to read a whole ready-made reason without scrolling. */
const AUTO_GROW_MAX = 260;

const styles = StyleSheet.create({
  block: { marginTop: spacing.lg },
  durations: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
});
