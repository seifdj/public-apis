// Edge function `link-check`: opens the website links of the shops and records what it finds.
// Called every minute by pg_cron (see migration 0032) when a link is due. No JWT: the caller must send
// the shared secret `LINK_CHECK_SECRET` (the same value is kept in Supabase Vault for pg_cron).
// Optional secret `WEB_RISK_API_KEY`: also asks Google Web Risk whether the address is dangerous.
import { createClient } from 'jsr:@supabase/supabase-js@2';

import { isPrivateIp, isReached, isSafeUrl, pageTitle, rdapCreated, webRiskThreat } from '../_shared/linkcheck.ts';

type Due = { shop_id: string; url: string; host: string; site: string; needs_age: boolean };
type Result = {
  reached: boolean;
  http_status?: number;
  final_url?: string;
  title?: string | null;
  domain_created?: string | null;
  threat?: string | null;
  error?: string;
};

const UA = 'Mozilla/5.0 (compatible; BizzLinkCheck/1.0; +https://bizz.app)';
const MAX_HOPS = 6;

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

/** Refuses a host that resolves to a private address, when the runtime lets us resolve names. */
async function resolvesPublic(host: string): Promise<boolean> {
  const dns = (globalThis as { Deno?: { resolveDns?: (h: string, t: string) => Promise<string[]> } }).Deno?.resolveDns;
  if (!dns) return true;
  const ips: string[] = [];
  for (const kind of ['A', 'AAAA']) {
    try {
      ips.push(...(await dns(host, kind)));
    } catch {
      // no record of this kind
    }
  }
  return ips.length === 0 || !ips.some(isPrivateIp);
}

async function readStart(res: Response, limit = 65536): Promise<string> {
  if (!res.body) return '';
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (size < limit) {
      const { done, value } = await reader.read();
      if (done || !value) break;
      chunks.push(value);
      size += value.length;
    }
  } finally {
    reader.cancel().catch(() => {});
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) {
    all.set(c, at);
    at += c.length;
  }
  return new TextDecoder().decode(all.slice(0, limit));
}

/** Follows the redirects by hand, checking every address before contacting it. */
async function open(url: string): Promise<Result> {
  let current = url;
  for (let hop = 0; hop < MAX_HOPS; hop++) {
    if (!isSafeUrl(current)) return { reached: false, final_url: current, error: 'unsafe_address' };
    const host = new URL(current).hostname;
    if (!(await resolvesPublic(host))) return { reached: false, final_url: current, error: 'unsafe_address' };
    let res: Response;
    try {
      res = await fetch(current, {
        redirect: 'manual',
        signal: AbortSignal.timeout(10000),
        headers: { 'User-Agent': UA, Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.5', 'Accept-Language': 'fr-FR,fr;q=0.9' },
      });
    } catch (e) {
      const name = e instanceof Error ? e.name : '';
      return { reached: false, final_url: current, error: name === 'TimeoutError' ? 'timeout' : 'unreachable' };
    }
    const location = res.headers.get('location');
    if (res.status >= 300 && res.status < 400 && location) {
      res.body?.cancel().catch(() => {});
      try {
        current = new URL(location, current).toString();
      } catch {
        return { reached: false, final_url: current, error: 'bad_redirect' };
      }
      continue;
    }
    const type = res.headers.get('content-type') ?? '';
    const title = type.includes('html') ? pageTitle(await readStart(res)) : (res.body?.cancel().catch(() => {}), null);
    return {
      reached: isReached(res.status),
      http_status: res.status,
      final_url: current,
      title,
      error: isReached(res.status) ? undefined : `http_${res.status}`,
    };
  }
  return { reached: false, final_url: current, error: 'too_many_redirects' };
}

async function domainCreated(site: string): Promise<string | null> {
  try {
    const res = await fetch(`https://rdap.org/domain/${encodeURIComponent(site)}`, {
      signal: AbortSignal.timeout(8000),
      headers: { Accept: 'application/rdap+json, application/json', 'User-Agent': UA },
    });
    if (!res.ok) return null;
    return rdapCreated(await res.json());
  } catch {
    return null;
  }
}

async function threat(urls: string[], key: string | undefined): Promise<string | null> {
  if (!key) return null;
  for (const u of new Set(urls)) {
    try {
      const q = new URLSearchParams({ uri: u, key });
      for (const t of ['MALWARE', 'SOCIAL_ENGINEERING', 'UNWANTED_SOFTWARE']) q.append('threatTypes', t);
      const res = await fetch(`https://webrisk.googleapis.com/v1/uris:search?${q}`, { signal: AbortSignal.timeout(8000) });
      if (!res.ok) continue;
      const found = webRiskThreat(await res.json());
      if (found) return found;
    } catch {
      // Web Risk unavailable: the other checks still apply
    }
  }
  return null;
}

async function check(item: Due, key: string | undefined): Promise<Result> {
  const [opened, created] = await Promise.all([open(item.url), item.needs_age ? domainCreated(item.site) : Promise.resolve(null)]);
  const danger = await threat([item.url, opened.final_url ?? item.url], key);
  return { ...opened, domain_created: created, threat: danger };
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json(405, { error: 'method not allowed' });
  const secret = Deno.env.get('LINK_CHECK_SECRET');
  if (!secret) return json(503, { error: 'not configured' });
  if (req.headers.get('x-bizz-secret') !== secret) return json(401, { error: 'unauthorized' });

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  });
  const { data, error } = await db.rpc('link_checks_due', { p_limit: 8 });
  if (error) return json(500, { error: error.message });
  const due = (data ?? []) as Due[];
  const key = Deno.env.get('WEB_RISK_API_KEY') || undefined;

  const results = await Promise.all(
    due.map(async (item) => {
      const result = await check(item, key);
      const { data: status, error: e } = await db.rpc('link_record_check', { p_shop_id: item.shop_id, p_url: item.url, p: result });
      return { shop_id: item.shop_id, status: e ? `error: ${e.message}` : status, reached: result.reached };
    }),
  );
  return json(200, { checked: results.length, results });
});
