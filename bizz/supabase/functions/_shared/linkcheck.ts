/**
 * Pure helpers of the `link-check` edge function. Web APIs only, so the same file runs in the edge
 * runtime and under Node for the unit tests.
 */

const HOST_RE = /^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{1,62}$/;
const LOCAL_SUFFIX = /\.(local|localhost|internal|lan|home|test|example|invalid|onion)$/;

/** A public host name we accept to contact: no IP address, no port, no login, no local name. */
export function isSafeUrl(raw: string): boolean {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return false;
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
  if (u.username || u.password) return false;
  if (u.port && u.port !== '443' && u.port !== '80') return false;
  const host = u.hostname.toLowerCase().replace(/\.$/, '');
  if (!HOST_RE.test(host) || /^[0-9.]+$/.test(host)) return false;
  if (host === 'localhost' || LOCAL_SUFFIX.test(host)) return false;
  return true;
}

/** True for an IPv4 or IPv6 address that is not on the public internet. */
export function isPrivateIp(ip: string): boolean {
  const v4 = ip.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 198 && (b === 18 || b === 19)) ||
      a >= 224
    );
  }
  const v6 = ip.toLowerCase();
  if (v6.startsWith('::ffff:')) return isPrivateIp(v6.slice(7));
  return v6 === '::' || v6 === '::1' || v6.startsWith('fc') || v6.startsWith('fd') || v6.startsWith('fe80') || v6.startsWith('ff');
}

/**
 * Whether a status means the site is there. Bot walls (401, 403, 429) and 503 "under maintenance"
 * still prove a site answers; 404, 410 and server errors do not.
 */
export function isReached(status: number): boolean {
  if (status >= 200 && status < 400) return true;
  return status === 401 || status === 403 || status === 405 || status === 429 || status === 503;
}

/** Page title, decoded and trimmed, from the start of an HTML page. */
export function pageTitle(html: string): string | null {
  const m = html.match(/<title[^>]*>([\s\S]{0,600}?)<\/title>/i);
  if (!m) return null;
  const text = m[1]
    .replace(/<[^>]*>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/\s+/g, ' ')
    .trim();
  return text ? text.slice(0, 200) : null;
}

/** Registration date (YYYY-MM-DD) from an RDAP domain answer, if it says. */
export function rdapCreated(body: unknown): string | null {
  const events = (body as { events?: { eventAction?: string; eventDate?: string }[] } | null)?.events;
  if (!Array.isArray(events)) return null;
  const reg = events.find((e) => e?.eventAction === 'registration' && typeof e.eventDate === 'string');
  const day = reg?.eventDate?.slice(0, 10);
  return day && /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : null;
}

/** Threat type from a Web Risk `uris:search` answer, if the address is listed. */
export function webRiskThreat(body: unknown): string | null {
  const types = (body as { threat?: { threatTypes?: string[] } } | null)?.threat?.threatTypes;
  return Array.isArray(types) && types.length > 0 ? String(types[0]).toLowerCase() : null;
}
