import { useEffect, useRef } from 'react';

import { useSession } from '@/features/auth/AuthProvider';
import type { Profile } from '@/lib/database.types';
import { staffClaims, staffClaimsOutdated } from '@/lib/jwt';
import { supabase } from '@/lib/supabase';

/**
 * Moderation rights live in the profile; the token carries a copy made when it was issued. When the
 * two differ (an admin just named or removed a moderator), the session is refreshed once so the new
 * rights apply without signing out. Asked once per state of the profile: no loop if the hook is off.
 */
export function useClaimsSync(profile: Profile | null) {
  const { session } = useSession();
  const asked = useRef<string | null>(null);

  useEffect(() => {
    if (!session || !profile) return;
    if (!staffClaimsOutdated(staffClaims(session.access_token), profile)) return;
    const state = `${profile.id}|${profile.is_moderator}|${profile.is_admin}|${profile.moderation_scope}|${profile.moderation_zone}`;
    if (asked.current === state) return;
    asked.current = state;
    void supabase.auth.refreshSession();
  }, [session, profile]);
}
