/** Reads the payload of a JWT without checking its signature (the server does that). Returns null when it is not a JWT. */
export function decodeJwtClaims(token: string | null | undefined): Record<string, unknown> | null {
  const part = token?.split('.')[1];
  if (!part) return null;
  try {
    const base64 = part
      .replace(/-/g, '+')
      .replace(/_/g, '/')
      .padEnd(Math.ceil(part.length / 4) * 4, '=');
    // bytes -> UTF-8 text through percent-encoding: works on every JavaScript engine, no TextDecoder needed
    const text = decodeURIComponent(Array.from(globalThis.atob(base64), (c) => '%' + c.charCodeAt(0).toString(16).padStart(2, '0')).join(''));
    const parsed: unknown = JSON.parse(text);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export interface StaffClaims {
  isModerator: boolean;
  isAdmin: boolean;
  scope: string;
  zone: string;
}

/** The moderation rights written in the token by the auth hook (`app_metadata`). */
export function staffClaims(token: string | null | undefined): StaffClaims {
  const meta = decodeJwtClaims(token)?.app_metadata;
  const m = (meta && typeof meta === 'object' ? meta : {}) as Record<string, unknown>;
  return { isModerator: m.is_moderator === true, isAdmin: m.is_admin === true, scope: typeof m.mod_scope === 'string' ? m.mod_scope : '', zone: typeof m.mod_zone === 'string' ? m.mod_zone : '' };
}

/** True when the token no longer says what the profile says: the session must be refreshed to get new rights. */
export function staffClaimsOutdated(claims: StaffClaims, profile: { is_moderator: boolean; is_admin: boolean; moderation_scope: string | null; moderation_zone: string | null }): boolean {
  return claims.isModerator !== profile.is_moderator || claims.isAdmin !== profile.is_admin || claims.scope !== (profile.moderation_scope ?? '') || claims.zone !== (profile.moderation_zone ?? '');
}
