/**
 * Pure helpers shared by the two Mux edge functions. They only use Web APIs (crypto.subtle,
 * TextEncoder), so the same file runs in the edge runtime and under Node for the unit tests.
 */

/** A publication takes one video of 60 seconds at most. A little slack for container rounding. */
export const MAX_VIDEO_SECONDS = 60;
const DURATION_SLACK_S = 1.5;
/** A webhook older than this is refused: it may be a replay. Same tolerance as the Mux SDKs. */
const SIGNATURE_TOLERANCE_S = 300;

const toHex = (bytes: ArrayBuffer): string => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');

/** Compares two strings without leaking where they differ. */
export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/**
 * Checks the `mux-signature` header ("t=<unix seconds>,v1=<hex hmac>"): the HMAC-SHA256 of
 * "<t>.<raw body>" with the signing secret of the webhook, and a timestamp within the tolerance.
 */
export async function verifyMuxSignature(header: string | null, rawBody: string, secret: string, nowMs: number = Date.now()): Promise<boolean> {
  if (!header || !secret) return false;
  const parts = new Map(header.split(',').map((p) => p.trim().split('=', 2) as [string, string]));
  const timestamp = parts.get('t');
  const signature = parts.get('v1');
  if (!timestamp || !signature || !/^\d+$/.test(timestamp)) return false;
  if (Math.abs(nowMs / 1000 - Number(timestamp)) > SIGNATURE_TOLERANCE_S) return false;
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const expected = toHex(await crypto.subtle.sign('HMAC', key, encoder.encode(`${timestamp}.${rawBody}`)));
  return safeEqual(expected, signature.toLowerCase());
}

export interface VideoEvent {
  /** Empty when the event only names the asset. */
  uploadId: string;
  assetId: string | null;
  playbackId: string | null;
  state: 'processing' | 'ready' | 'errored';
  duration: number | null;
  error: string | null;
  /** The asset is not kept (too long): it is deleted at Mux so that it does not cost storage. */
  deleteAsset: boolean;
}

const str = (v: unknown): string | null => (typeof v === 'string' && v.length > 0 ? v : null);

/** Turns a Mux webhook payload into what `video_event()` stores. Null for events the app ignores. */
export function toVideoEvent(payload: unknown, maxSeconds: number = MAX_VIDEO_SECONDS): VideoEvent | null {
  if (!payload || typeof payload !== 'object') return null;
  const { type, data } = payload as { type?: unknown; data?: Record<string, unknown> };
  if (typeof type !== 'string' || !data || typeof data !== 'object') return null;
  const base = { playbackId: null, duration: null, error: null, deleteAsset: false };
  switch (type) {
    case 'video.upload.asset_created':
      return str(data.id) ? { ...base, uploadId: data.id as string, assetId: str(data.asset_id), state: 'processing' } : null;
    case 'video.asset.created':
      return str(data.id) ? { ...base, uploadId: str(data.upload_id) ?? '', assetId: data.id as string, state: 'processing' } : null;
    case 'video.asset.ready': {
      if (!str(data.id)) return null;
      const duration = typeof data.duration === 'number' ? data.duration : null;
      const ids = Array.isArray(data.playback_ids) ? (data.playback_ids as { id?: unknown; policy?: unknown }[]) : [];
      const playbackId = str(ids.find((p) => p.policy === 'public')?.id ?? ids[0]?.id);
      const event = { ...base, uploadId: str(data.upload_id) ?? '', assetId: data.id as string, duration };
      if (duration !== null && duration > maxSeconds + DURATION_SLACK_S) return { ...event, state: 'errored', error: 'too_long', deleteAsset: true };
      if (!playbackId) return { ...event, state: 'errored', error: 'no_playback_id' };
      return { ...event, playbackId, state: 'ready' };
    }
    case 'video.asset.errored': {
      if (!str(data.id)) return null;
      const messages = (data.errors as { messages?: unknown } | undefined)?.messages;
      const error = Array.isArray(messages) ? messages.join(' ').slice(0, 300) : 'asset_errored';
      return { ...base, uploadId: str(data.upload_id) ?? '', assetId: data.id as string, state: 'errored', error };
    }
    case 'video.upload.errored':
    case 'video.upload.cancelled':
      return str(data.id) ? { ...base, uploadId: data.id as string, assetId: null, state: 'errored', error: type.split('.').pop() ?? 'upload_errored' } : null;
    default:
      return null;
  }
}
