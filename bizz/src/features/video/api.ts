import { supabase } from '@/lib/supabase';

/** A video in the publish form: a local file not sent yet, or one already sent to Mux (`uploadId`). */
export interface DraftVideo {
  localUri?: string;
  uploadId?: string;
  durationS?: number | null;
  width?: number | null;
  height?: number | null;
}

export interface VideoSettings {
  enabled: boolean;
  max_seconds: number;
}

export async function fetchVideoSettings(): Promise<VideoSettings> {
  const { data, error } = await supabase.rpc('video_settings');
  if (error) throw error;
  return data as unknown as VideoSettings;
}

/** Asks the server for a one-time link to send a video straight to Mux. The Mux keys stay on the server. */
async function requestUpload(): Promise<{ upload_id: string; url: string }> {
  const { data, error } = await supabase.functions.invoke<{ upload_id: string; url: string }>('mux-upload', { method: 'POST' });
  if (error) {
    // the function answers { error: 'CODE' }; pass the code on so the usual message table applies
    const response = (error as { context?: Response }).context;
    const body = response && typeof response.json === 'function' ? await response.json().catch(() => null) : null;
    throw new Error((body as { error?: string } | null)?.error ?? 'VIDEO_UPSTREAM');
  }
  if (!data?.upload_id || !data.url) throw new Error('VIDEO_UPSTREAM');
  return data;
}

/** Sends the file with a PUT, reporting progress from 0 to 1. */
function sendFile(url: string, blob: Blob, onProgress: (ratio: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', url);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && e.total > 0) onProgress(e.loaded / e.total);
    };
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error('VIDEO_UPLOAD_FAILED')));
    xhr.onerror = () => reject(new Error('VIDEO_UPLOAD_FAILED'));
    xhr.send(blob);
  });
}

/** Sends a local video to Mux and returns the upload id to put in the publication. Already sent: returns its id. */
export async function uploadVideo(video: DraftVideo, onProgress: (ratio: number) => void): Promise<string> {
  if (video.uploadId) return video.uploadId;
  if (!video.localUri) throw new Error('INVALID_MEDIA');
  const { upload_id, url } = await requestUpload();
  const blob = await (await fetch(video.localUri)).blob();
  await sendFile(url, blob, onProgress);
  onProgress(1);
  return upload_id;
}
