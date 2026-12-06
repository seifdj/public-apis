import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { Camera, Video, X } from '@/ui/icons';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import type { DraftImage } from '@/features/posts/api';
import type { DraftVideo } from '@/features/video/api';
import { fr } from '@/i18n/fr';
import { formatDuration, publicUrl } from '@/lib/media';
import { colors, media, radius, spacing } from '@/theme/theme';
import { Text } from '@/ui';

export const MAX_PHOTOS = 10;
const TILE = 80;

export function draftImageUri(image: DraftImage): string {
  return image.localUri ?? (image.storagePath ? publicUrl('post-media', image.storagePath) : '');
}

export interface MediaPickerProps {
  images: DraftImage[];
  onChange: (images: DraftImage[]) => void;
  /** One video instead of the photos. Offered only when `videoMaxSeconds` is set (video is on). */
  video?: DraftVideo | null;
  onVideoChange?: (video: DraftVideo | null) => void;
  videoMaxSeconds?: number | null;
  /** Line shown under the strip while the video is being sent. */
  progress?: string | null;
  error?: string | null;
}

/**
 * Horizontal strip: "add" tile, then the photos. Tap a photo to make it the cover, the cross removes it.
 * When video is on and no photo is chosen yet, a second tile offers one video instead; a chosen video
 * takes the place of the strip.
 */
export function MediaPicker({ images, onChange, video, onVideoChange, videoMaxSeconds, progress, error }: MediaPickerProps) {
  const remaining = MAX_PHOTOS - images.length;
  const [videoError, setVideoError] = useState<string | null>(null);

  const addVideo = async () => {
    if (!onVideoChange || !videoMaxSeconds) return;
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['videos'], allowsMultipleSelection: false, videoMaxDuration: videoMaxSeconds });
    if (result.canceled) return;
    const asset = result.assets[0];
    if (!asset) return;
    // the picker gives the duration in milliseconds; a little slack for rounding, as on the server
    const seconds = asset.duration ? asset.duration / 1000 : null;
    if (seconds !== null && seconds > videoMaxSeconds + 1.5) {
      setVideoError(fr.video.tooLong(videoMaxSeconds));
      return;
    }
    setVideoError(null);
    onVideoChange({ localUri: asset.uri, durationS: seconds, width: asset.width, height: asset.height });
  };

  if (video) {
    return (
      <View style={styles.root}>
        <View style={styles.labelRow}>
          <Text variant="label" tone="secondary">
            {fr.video.label}
          </Text>
          {video.durationS ? (
            <Text variant="label" tone="muted">
              {formatDuration(video.durationS)}
            </Text>
          ) : null}
        </View>
        <View style={styles.strip}>
          <View style={[styles.tile, styles.videoTile]} testID="video-tile">
            <Video color={colors.textOnPrimary} size={28} />
            <Pressable accessibilityRole="button" accessibilityLabel={fr.video.remove} hitSlop={8} onPress={() => onVideoChange?.(null)} style={styles.remove} testID="video-remove">
              <X color={colors.textOnPrimary} size={14} strokeWidth={3} />
            </Pressable>
          </View>
        </View>
        <Text variant="caption" tone={error ? 'danger' : 'secondary'} testID="video-status">
          {error ?? progress ?? (video.uploadId ? fr.video.sent : fr.video.hint(videoMaxSeconds ?? 60))}
        </Text>
      </View>
    );
  }

  const add = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      orderedSelection: true,
      selectionLimit: remaining,
      quality: 0.9,
    });
    if (result.canceled) return;
    const picked = result.assets.slice(0, remaining).map((asset, i) => ({
      key: `${Date.now()}-${i}`,
      localUri: asset.uri,
      width: asset.width,
      height: asset.height,
    }));
    onChange([...images, ...picked]);
  };

  const makeCover = (key: string) => {
    const target = images.find((i) => i.key === key);
    if (target) onChange([target, ...images.filter((i) => i.key !== key)]);
  };

  return (
    <View style={styles.root}>
      <View style={styles.labelRow}>
        <Text variant="label" tone="secondary">
          {fr.post.photos}
        </Text>
        <Text variant="label" tone="muted">
          {fr.post.photoCount(images.length, MAX_PHOTOS)}
        </Text>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip}>
        {remaining > 0 ? (
          <Pressable accessibilityRole="button" accessibilityLabel={`${fr.post.addPhoto} ${fr.post.photos}`} onPress={add} style={[styles.tile, styles.add, !!error && styles.addError]} testID="add-photo">
            <Camera color={colors.primary} size={26} />
            <Text variant="label" tone="primary">
              {fr.post.addPhoto}
            </Text>
          </Pressable>
        ) : null}
        {videoMaxSeconds && onVideoChange && images.length === 0 ? (
          <Pressable accessibilityRole="button" accessibilityLabel={fr.video.add} onPress={addVideo} style={[styles.tile, styles.add, !!error && styles.addError]} testID="add-video">
            <Video color={colors.primary} size={26} />
            <Text variant="label" tone="primary">
              {fr.video.add}
            </Text>
          </Pressable>
        ) : null}
        {images.map((image, index) => (
          <View key={image.key} style={styles.tile}>
            <Pressable accessibilityRole="button" accessibilityLabel={index === 0 ? fr.post.cover : fr.post.makeCover} onPress={() => makeCover(image.key)} style={StyleSheet.absoluteFill}>
              <Image source={{ uri: draftImageUri(image) }} style={styles.image} contentFit="cover" />
            </Pressable>
            {index === 0 ? (
              <View style={styles.cover}>
                <Text variant="label" tone="onPrimary" style={styles.coverText}>
                  {fr.post.cover}
                </Text>
              </View>
            ) : null}
            <Pressable accessibilityRole="button" accessibilityLabel={fr.post.removePhoto} hitSlop={8} onPress={() => onChange(images.filter((i) => i.key !== image.key))} style={styles.remove}>
              <X color={colors.textOnPrimary} size={14} strokeWidth={3} />
            </Pressable>
          </View>
        ))}
      </ScrollView>
      <Text variant="caption" tone={error || videoError ? 'danger' : 'secondary'}>
        {error ?? videoError ?? fr.post.photosHint(MAX_PHOTOS)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  videoTile: { backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  root: { gap: 6 },
  labelRow: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 4 },
  strip: { gap: spacing.sm, paddingVertical: 2 },
  tile: { width: TILE, height: TILE / media.aspect, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.mutedSoft },
  add: { alignItems: 'center', justifyContent: 'center', gap: 4, backgroundColor: colors.primarySoft, borderWidth: 1.5, borderColor: colors.primary, borderStyle: 'dashed' },
  addError: { borderColor: colors.danger },
  image: { width: '100%', height: '100%' },
  cover: { position: 'absolute', left: 6, bottom: 6, backgroundColor: colors.primary, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 2 },
  coverText: { fontSize: 10, lineHeight: 14 },
  remove: { position: 'absolute', top: 6, right: 6, width: 24, height: 24, borderRadius: 12, backgroundColor: 'rgba(10, 10, 10, 0.65)', alignItems: 'center', justifyContent: 'center' },
});
