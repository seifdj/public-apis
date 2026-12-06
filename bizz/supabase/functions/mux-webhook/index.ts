// Edge function `mux-webhook`: Mux calls it when an upload becomes an asset, when the asset is ready,
// or when something failed. No JWT (Mux is not a user): the request is trusted only if its signature
// matches. Secrets expected: MUX_WEBHOOK_SECRET, and MUX_TOKEN_ID / MUX_TOKEN_SECRET to delete a
// video that is too long.
import { createClient } from 'jsr:@supabase/supabase-js@2';

import { toVideoEvent, verifyMuxSignature } from '../_shared/mux.ts';

const text = (status: number, body: string) => new Response(body, { status });

Deno.serve(async (req) => {
  if (req.method !== 'POST') return text(405, 'method not allowed');
  const secret = Deno.env.get('MUX_WEBHOOK_SECRET');
  if (!secret) return text(503, 'not configured');

  const raw = await req.text();
  if (!(await verifyMuxSignature(req.headers.get('mux-signature'), raw, secret))) return text(401, 'bad signature');

  let payload: unknown;
  try {
    payload = JSON.parse(raw);
  } catch {
    return text(400, 'bad json');
  }
  const event = toVideoEvent(payload);
  if (!event) return text(200, 'ignored');

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { data: known, error } = await admin.rpc('video_event', {
    p_upload_id: event.uploadId,
    p_asset_id: event.assetId,
    p_playback_id: event.playbackId,
    p_state: event.state,
    p_duration: event.duration,
    p_error: event.error,
  });
  if (error) {
    console.error('video_event failed', error.message);
    return text(500, 'store failed'); // Mux retries
  }

  // a video that is too long is not kept at Mux
  if (known && event.deleteAsset && event.assetId) {
    const tokenId = Deno.env.get('MUX_TOKEN_ID');
    const tokenSecret = Deno.env.get('MUX_TOKEN_SECRET');
    if (tokenId && tokenSecret) {
      await fetch(`https://api.mux.com/video/v1/assets/${event.assetId}`, { method: 'DELETE', headers: { Authorization: `Basic ${btoa(`${tokenId}:${tokenSecret}`)}` } }).catch((e) =>
        console.error('asset delete failed', String(e)),
      );
    }
  }
  return text(200, known ? 'ok' : 'unknown upload');
});
