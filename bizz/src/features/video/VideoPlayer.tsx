import { Image } from 'expo-image';
import { useVideoPlayer, type VideoPlayer as ExpoVideoPlayer, VideoView } from 'expo-video';
import { useEffect } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';

import { muxPoster, muxStream } from '@/lib/media';
import { colors } from '@/theme/theme';

export interface VideoPlayerProps {
  playbackId: string;
  /** Plays while true, pauses otherwise (the card on screen in the feed; always true on the post page). */
  active: boolean;
  /** Native controls (post page), sound included. Without them the video loops and `sound` decides (feed). */
  controls?: boolean;
  /** Without controls: the sound is on. The button that sets it belongs to the screen, not to the player. */
  sound?: boolean;
  style?: ViewStyle;
}

/** The player object is the native player itself: its sound is set on it directly. */
function setSound(player: ExpoVideoPlayer, on: boolean) {
  player.muted = !on;
}

/** A Mux video: its poster first, then the stream. Silent until the screen says otherwise. */
export function VideoPlayer({ playbackId, active, controls = false, sound = false, style }: VideoPlayerProps) {
  const player = useVideoPlayer(muxStream(playbackId), (p) => {
    p.loop = true;
    p.muted = true;
  });

  useEffect(() => {
    if (active) player.play();
    else player.pause();
  }, [active, player]);

  useEffect(() => {
    if (!controls) setSound(player, sound);
  }, [controls, sound, player]);

  return (
    <View style={[styles.root, style]} testID="video-player">
      <Image source={{ uri: muxPoster(playbackId) }} style={StyleSheet.absoluteFill} contentFit="cover" />
      <VideoView player={player} style={styles.fill} contentFit="cover" nativeControls={controls} playsInline allowsPictureInPicture={false} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { overflow: 'hidden', backgroundColor: colors.primary },
  // explicit size: on the web the <video> element otherwise keeps its default 300 x 150
  fill: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
});
