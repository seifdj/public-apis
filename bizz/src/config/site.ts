/**
 * The web build can be published as the team's site: its home is then the team sign-in instead of the app's
 * welcome screen. Chosen when the site is built (`EXPO_PUBLIC_SITE=staff`); the phone app and the ordinary web
 * build are not concerned. The rights themselves are checked by the server on every admin or moderation call.
 */
export const STAFF_SITE = process.env.EXPO_PUBLIC_SITE === 'staff';

/** The pages of the two team spaces, by the start of their address. */
const ADMIN_PATHS = ['/overview', '/users', '/announce', '/team', '/settings', '/admin-'];
const MODERATION_PATHS = ['/queue', '/history', '/accounts', '/moderation-report'];
// the address the browser asked for when the site opened (a bookmark, a refreshed page)
let asked: string | null = typeof window !== 'undefined' && window.location ? window.location.pathname + window.location.search : null;

/**
 * The team page that was asked for when the site opened, and the space it belongs to. A page of a team space is
 * behind a guard that is not open yet while the account loads, so the app first falls back to its entry; the
 * entry uses this to send the person back there instead of to the team's home. It stays until `forgetAskedTeamPath`.
 */
export function askedTeamPath(): { path: string; space: 'admin' | 'moderation' } | null {
  const path = asked;
  if (!path) return null;
  if (ADMIN_PATHS.some((p) => path.startsWith(p))) return { path, space: 'admin' };
  if (MODERATION_PATHS.some((p) => path.startsWith(p))) return { path, space: 'moderation' };
  return null;
}

/** Once the entry has sent the person somewhere, the address first asked for no longer counts. */
export function forgetAskedTeamPath(): void {
  asked = null;
}
