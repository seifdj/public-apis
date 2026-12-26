import { env } from '@/lib/env';

export type PublicBucket = 'post-media' | 'avatars';

/** Public CDN URL of a file stored in a public bucket. */
export function publicUrl(bucket: PublicBucket, path: string): string {
  return `${env.supabaseUrl}/storage/v1/object/public/${bucket}/${path.split('/').map(encodeURIComponent).join('/')}`;
}

// ---- video (Mux) ----

/** Still image of a video, served by Mux. */
export const muxPoster = (playbackId: string, width = 640): string => `https://image.mux.com/${playbackId}/thumbnail.jpg?width=${width}&fit_mode=preserve`;
/** Adaptive stream (HLS) of a video. */
export const muxStream = (playbackId: string): string => `https://stream.mux.com/${playbackId}.m3u8`;

/** A media as the feed returns it (`playback_id`) or as a `post_media` row (`mux_playback_id`). */
export interface AnyMedia {
  kind?: 'image' | 'video' | null;
  storage_path?: string | null;
  playback_id?: string | null;
  mux_playback_id?: string | null;
}

export const isVideo = (media: AnyMedia | null | undefined): boolean => media?.kind === 'video';
export const playbackIdOf = (media: AnyMedia | null | undefined): string | null => media?.playback_id ?? media?.mux_playback_id ?? null;

/** The picture to show for a media: the photo itself, or the poster of the video once Mux has it. */
export function mediaCover(media: AnyMedia | null | undefined, width = 640): string | null {
  if (!media) return null;
  if (isVideo(media)) {
    const id = playbackIdOf(media);
    return id ? muxPoster(id, width) : null;
  }
  return media.storage_path ? publicUrl('post-media', media.storage_path) : null;
}

/** 31.5 -> "0:32" */
export function formatDuration(seconds: number | null | undefined): string {
  const total = Math.max(0, Math.round(seconds ?? 0));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}
