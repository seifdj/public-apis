// Edge function `mux-upload`: gives the signed-in user a link to send ONE video straight to Mux.
// The Mux keys never leave the server. Secrets expected: MUX_TOKEN_ID, MUX_TOKEN_SECRET.
import { createClient } from 'jsr:@supabase/supabase-js@2';

import { MAX_VIDEO_SECONDS } from '../_shared/mux.ts';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (status: number, body: Record<string, unknown>) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

/** Uploads one person may start per hour. A publication uses one; this leaves room for retries. */
const UPLOADS_PER_HOUR = 10;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json(405, { error: 'METHOD_NOT_ALLOWED' });

  const url = Deno.env.get('SUPABASE_URL')!;
  const authorization = req.headers.get('Authorization') ?? '';
  const asUser = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: authorization } } });
  const { data: auth } = await asUser.auth.getUser();
  if (!auth?.user) return json(401, { error: 'NOT_AUTHENTICATED' });

  const { data: settings } = await asUser.rpc('video_settings');
  if (!(settings as { enabled?: boolean } | null)?.enabled) return json(403, { error: 'VIDEO_DISABLED' });

  const tokenId = Deno.env.get('MUX_TOKEN_ID');
  const tokenSecret = Deno.env.get('MUX_TOKEN_SECRET');
  if (!tokenId || !tokenSecret) return json(503, { error: 'VIDEO_NOT_CONFIGURED' });

  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const hourAgo = new Date(Date.now() - 3600_000).toISOString();
  const { count } = await admin.from('video_uploads').select('upload_id', { count: 'exact', head: true }).eq('user_id', auth.user.id).gte('created_at', hourAgo);
  if ((count ?? 0) >= UPLOADS_PER_HOUR) return json(429, { error: 'VIDEO_TOO_MANY' });

  const mux = await fetch('https://api.mux.com/video/v1/uploads', {
    method: 'POST',
    headers: { Authorization: `Basic ${btoa(`${tokenId}:${tokenSecret}`)}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      cors_origin: '*',
      timeout: 3600,
      // "basic": free encoding. Public playback: a publication is public once it is online.
      new_asset_settings: { playback_policies: ['public'], video_quality: 'basic', passthrough: auth.user.id },
    }),
  });
  if (!mux.ok) {
    console.error('mux upload refused', mux.status, (await mux.text()).slice(0, 300));
    return json(502, { error: 'VIDEO_UPSTREAM' });
  }
  const upload = ((await mux.json()) as { data?: { id?: string; url?: string } }).data;
  if (!upload?.id || !upload.url) return json(502, { error: 'VIDEO_UPSTREAM' });

  const { error } = await admin.from('video_uploads').insert({ upload_id: upload.id, user_id: auth.user.id });
  if (error) {
    console.error('video_uploads insert failed', error.message);
    return json(500, { error: 'VIDEO_UPSTREAM' });
  }
  return json(200, { upload_id: upload.id, url: upload.url, max_seconds: MAX_VIDEO_SECONDS });
});
