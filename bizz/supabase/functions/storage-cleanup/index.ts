// Edge function `storage-cleanup`: deletes the files put in the bin (`storage_trash`, migration 0044), today
// the photos of the accounts erased 30 days after « Supprimer mon compte ». SQL cannot delete Storage files,
// so pg_cron wakes this function every 15 minutes when something is due. No JWT: the caller must send the
// shared secret `STORAGE_CLEANUP_SECRET` (the same value is kept in Supabase Vault for pg_cron).
import { createClient } from 'jsr:@supabase/supabase-js@2';

import { safeEqual } from '../_shared/mux.ts';

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json(405, { error: 'method not allowed' });
  const secret = Deno.env.get('STORAGE_CLEANUP_SECRET');
  if (!secret) return json(503, { error: 'not configured' });
  if (!safeEqual(req.headers.get('x-bizz-secret') ?? '', secret)) return json(401, { error: 'unauthorized' });

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const { data: due, error } = await db.rpc('storage_trash_claim', { p_limit: 200 });
  if (error) return json(500, { error: error.message });

  const byBucket = new Map<string, string[]>();
  for (const row of (due ?? []) as { bucket: string; name: string }[]) {
    byBucket.set(row.bucket, [...(byBucket.get(row.bucket) ?? []), row.name]);
  }

  let deleted = 0;
  let failed = 0;
  for (const [bucket, names] of byBucket) {
    // a file Storage no longer has is not an error: `remove` simply does not list it
    for (let i = 0; i < names.length; i += 100) {
      const chunk = names.slice(i, i + 100);
      const { error: removeError } = await db.storage.from(bucket).remove(chunk);
      for (const name of chunk) {
        await db.rpc('storage_trash_done', { p_bucket: bucket, p_name: name, p_ok: !removeError, p_error: removeError?.message ?? null });
      }
      if (removeError) failed += chunk.length;
      else deleted += chunk.length;
    }
  }
  return json(200, { deleted, failed });
});
