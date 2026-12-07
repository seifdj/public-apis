import { fr } from '@/i18n/fr';
import { parseLinkReason } from '@/lib/shopLink';

/** The reason stored by the server, in words. */
export function linkReasonText(reason: string | null | undefined): string | null {
  const r = parseLinkReason(reason);
  if (!r) return null;
  const t = fr.siteLink.reasons;
  switch (r.kind) {
    case 'redirect':
      return t.redirect(r.host);
    case 'blocked_host':
      return t.blocked_host(r.host);
    case 'moderator':
      return t.moderator(r.text);
    default:
      return t[r.kind];
  }
}
