/**
 * Website link of a shop: the same cleaning as the server (`private.normalize_link`, migration 0032) so the
 * form can answer at once, and the wording of the states. The server stays the reference.
 */

export type LinkStatus = 'pending' | 'ok' | 'review' | 'broken' | 'blocked';
export type LinkError = 'INVALID_LINK' | 'LINK_TOO_LONG';

const HOST_RE = /^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{1,62}$/;
const LOCAL_SUFFIX = /\.(local|localhost|internal|lan|home|test|example|invalid|onion)$/;

/** The https address the server will store, `null` for an empty field, or the reason it will refuse it. */
export function normalizeLink(input: string): { url: string | null } | { error: LinkError } {
  let v = input.trim();
  if (!v) return { url: null };
  if (/\s/.test(v)) return { error: 'INVALID_LINK' };
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(v)) v = `https://${v}`;
  if (/^http:\/\//i.test(v)) v = `https://${v.slice(7)}`;
  if (!/^https:\/\//i.test(v)) return { error: 'INVALID_LINK' };
  v = v.replace(/#.*$/, '');
  const m = v.match(/^https:\/\/([^/?]*)(.*)$/i);
  const auth = m?.[1] ?? '';
  const rest = m?.[2] ?? '';
  if (!auth || auth.includes('@')) return { error: 'INVALID_LINK' };
  const host = auth.toLowerCase().replace(/:443$/, '').replace(/\.$/, '');
  if (!HOST_RE.test(host) || /^[0-9.]+$/.test(host) || host === 'localhost' || LOCAL_SUFFIX.test(host)) return { error: 'INVALID_LINK' };
  const url = `https://${host}${rest === '' ? '/' : rest.startsWith('?') ? `/${rest}` : rest}`;
  if (url.length > 300) return { error: 'LINK_TOO_LONG' };
  return { url };
}

/** What people read: the host without "www.", plus the path when it says something (etsy.com/shop/lea). */
export function displayLink(url: string): string {
  const m = url.match(/^https?:\/\/([^/?#]+)([^?#]*)/i);
  if (!m) return url;
  const host = (m[1] ?? '').toLowerCase().replace(/^www\./, '');
  const path = (m[2] ?? '').replace(/\/+$/, '');
  const shown = path ? `${host}${path}` : host;
  return shown.length > 42 ? `${shown.slice(0, 41)}…` : shown;
}

/** Host without "www.", for the "you are leaving Bizz" screen. */
export function linkHost(url: string): string {
  const m = url.match(/^https?:\/\/([^/?#:]+)/i);
  return (m?.[1] ?? url).toLowerCase().replace(/^www\./, '');
}

export type LinkReason =
  | { kind: 'redirect'; host: string }
  | { kind: 'young_domain' | 'idn' | 'not_https' | 'shortener' | 'reports' | 'unreachable' | 'timeout' | 'unsafe' | 'http' | 'threat' }
  | { kind: 'blocked_host'; host: string }
  | { kind: 'moderator'; text: string }
  | { kind: 'other' };

/** Reads the reason code stored by the server. */
export function parseLinkReason(reason: string | null | undefined): LinkReason | null {
  if (!reason) return null;
  const [code = '', ...more] = reason.split(':');
  const value = more.join(':');
  switch (code) {
    case 'redirect':
      return { kind: 'redirect', host: value };
    case 'blocked_host':
      return { kind: 'blocked_host', host: value };
    case 'moderator':
      return { kind: 'moderator', text: value };
    case 'threat':
      return { kind: 'threat' };
    case 'young_domain':
    case 'idn':
    case 'not_https':
    case 'shortener':
    case 'reports':
    case 'unreachable':
    case 'timeout':
      return { kind: code };
    case 'unsafe_address':
    case 'bad_redirect':
    case 'too_many_redirects':
      return { kind: 'unsafe' };
    default:
      return code.startsWith('http_') ? { kind: 'http' } : { kind: 'other' };
  }
}
