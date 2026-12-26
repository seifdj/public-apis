import { useState } from 'react';

import type { HistoryItem } from '@/features/moderation/api';
import { useDecideAppeal, useRevertModeration } from '@/features/moderation/hooks';
import { NoteSheet } from '@/features/moderation/NoteSheet';
import { fr } from '@/i18n/fr';
import { toUserMessage } from '@/lib/errors';

type Pending = { kind: 'lift'; item: HistoryItem } | { kind: 'upheld' | 'overturned'; item: HistoryItem } | null;

/** The two things done from the journal, with their confirmation sheet: lifting a decision, settling an appeal. */
export function useHistoryActions() {
  const [pending, setPending] = useState<Pending>(null);
  const revert = useRevertModeration();
  const decide = useDecideAppeal();

  const sheet = (
    <NoteSheet
      visible={pending !== null}
      title={pending?.kind === 'lift' ? fr.moderation.liftTitle : pending?.kind === 'upheld' ? fr.moderation.upholdTitle : fr.moderation.overturnTitle}
      hint={pending?.kind === 'lift' ? fr.moderation.liftHint : ''}
      label={pending?.kind === 'lift' ? fr.moderation.reason : fr.moderation.appealNote}
      placeholder={pending?.kind === 'lift' ? fr.moderation.reasonPlaceholder : fr.moderation.appealNotePlaceholder}
      minLength={pending?.kind === 'lift' ? 5 : 0}
      tooShort={fr.moderation.reasonTooShort}
      confirmLabel={fr.moderation.confirm}
      onClose={() => setPending(null)}
      onConfirm={async (text) => {
        if (!pending) return;
        try {
          if (pending.kind === 'lift') await revert.mutateAsync({ actionId: pending.item.id, reason: text });
          else await decide.mutateAsync({ actionId: pending.item.id, verdict: pending.kind, note: text });
        } catch (e) {
          throw new Error(toUserMessage(e));
        }
      }}
    />
  );

  return {
    sheet,
    lift: (item: HistoryItem) => setPending({ kind: 'lift', item }),
    decideAppeal: (item: HistoryItem, verdict: 'upheld' | 'overturned') => setPending({ kind: verdict, item }),
  };
}
