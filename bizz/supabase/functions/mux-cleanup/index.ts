// Edge function `mux-cleanup`: deletes at Mux the videos put in the bin (`video_trash`, migration 0036),
// so that videos nobody can watch any more stop costing storage. Called every 15 minutes by pg_cron when
// something is due. Once a day it is called with {"sweep": true} (migration 0041): it first lists the
// assets at Mux and puts in the bin those the app does not know (`video_orphans_mark` decides). No JWT: the caller must send the shared secret `MUX_CLEANUP_SECRET` (the same value is
// kept in Supabase Vault for pg_cron). Also needs MUX_TOKEN_ID / MUX_TOKEN_SECRET.
import { createClient } from 'jsr:@supabase/supabase-js@2';

import { safeEqual } from '../_shared/mux.ts';

type MuxAsset = { id?: string; upload_id?: string; created_at?: string };

/** Every asset of the Mux environment, 100 per request, 5000 at most. Throws if Mux does not answer. */
async function listAssets(authorization: string): Promise<{ id: string; upload_id: string | null; created_at: string | null }[]> {
  const all: { id: string; upload_id: string | null; created_at: string | null }[] = [];
  let cursor: string | null = null;
  for (let page = 1; page <= 50; page++) {
    const url = new URL('https://api.mux.com/video/v1/assets');
    url.searchParams.set('limit', '100');
    if (cursor) url.searchParams.set('cursor', cursor);
    else url.searchParams.set('page', String(page));
    const res = await fetch(url, { headers: { Authorization: authorization } });
    if (!res.ok) throw new Error(`mux list ${res.status}: ${(await res.text()).slice(0, 200)}`);
    const body = (await res.json()) as { data?: MuxAsset[]; next_cursor?: string | null };
    const data = body.data ?? [];
    for (const a of data) if (a.id) all.push({ id: a.id, upload_id: a.upload_id ?? null, created_at: a.created_at ?? null });
    cursor = body.next_cursor ?? null;
    if (data.length < 100 && !cursor) break;
    if (data.length === 0) break;
  }
  return all;
}

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json(405, { error: 'method not allowed' });
  const secret = Deno.env.get('MUX_CLEANUP_SECRET');
  if (!secret) return json(503, { error: 'not configured' });
  if (!safeEqual(req.headers.get('x-bizz-secret') ?? '', secret)) return json(401, { error: 'unauthorized' });

  const tokenId = Deno.env.get('MUX_TOKEN_ID');
  const tokenSecret = Deno.env.get('MUX_TOKEN_SECRET');
  if (!tokenId || !tokenSecret) return json(503, { error: 'mux not configured' });
  const authorization = `Basic ${btoa(`${tokenId}:${tokenSecret}`)}`;

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

  // daily sweep: the files Mux keeps that the app does not know go to the bin first
  let orphans: number | null = null;
  let listed: number | null = null;
  const body = (await req.json().catch(() => ({}))) as { sweep?: unknown };
  if (body.sweep === true) {
    try {
      const assets = await listAssets(authorization);
      listed = assets.length;
      const { data, error: markError } = await db.rpc('video_orphans_mark', { p_assets: assets });
      if (markError) return json(500, { error: markError.message });
      orphans = (data as number) ?? 0;
    } catch (e) {
      return json(502, { error: String(e) });
    }
  }

  const { data: due, error } = await db.rpc('video_trash_claim', { p_limit: 20 });
  if (error) return json(500, { error: error.message });

  let deleted = 0;
  let failed = 0;
  for (const assetId of (due ?? []) as string[]) {
    let ok = false;
    let reason: string | null = null;
    try {
      const res = await fetch(`https://api.mux.com/video/v1/assets/${encodeURIComponent(assetId)}`, { method: 'DELETE', headers: { Authorization: authorization } });
      // 404: Mux no longer has it (deleted earlier, e.g. a video that was too long)
      ok = res.status === 204 || res.status === 200 || res.status === 404;
      if (!ok) reason = `mux ${res.status}: ${(await res.text()).slice(0, 200)}`;
    } catch (e) {
      reason = String(e);
    }
    await db.rpc('video_trash_done', { p_asset_id: assetId, p_ok: ok, p_error: reason });
    if (ok) deleted++;
    else failed++;
  }
  return json(200, { deleted, failed, listed, orphans });
});
