import { Image } from 'expo-image';
import { useVideoPlayer, type VideoPlayer as ExpoVideoPlayer, VideoView } from 'expo-video';
import { useEffect, useState } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';

import { fr } from '@/i18n/fr';
import { muxPoster, muxStream } from '@/lib/media';
import { colors } from '@/theme/theme';
import { IconButton } from '@/ui';
import { Volume, VolumeOff } from '@/ui/icons';

export interface VideoPlayerProps {
  playbackId: string;
  /** Plays while true, pauses otherwise (the card on screen in the feed; always true on the post page). */
  active: boolean;
  /** Native controls (post page). Without them the video loops silently with a sound button (feed). */
  controls?: boolean;
  style?: ViewStyle;
}

/** The player object is the native player itself: its sound is set on it directly. */
function setSound(player: ExpoVideoPlayer, on: boolean) {
  player.muted = !on;
}

/** A Mux video: its poster first, then the stream. Sound is off until the person turns it on. */
export function VideoPlayer({ playbackId, active, controls = false, style }: VideoPlayerProps) {
  const [muted, setMuted] = useState(true);
  const player = useVideoPlayer(muxStream(playbackId), (p) => {
    p.loop = true;
    p.muted = true;
  });

  useEffect(() => {
    if (active) player.play();
    else player.pause();
  }, [active, player]);

  const toggleSound = () => {
    setSound(player, muted);
    setMuted(!muted);
  };

  return (
    <View style={[styles.root, style]} testID="video-player">
      <Image source={{ uri: muxPoster(playbackId) }} style={StyleSheet.absoluteFill} contentFit="cover" />
      <VideoView player={player} style={styles.fill} contentFit="cover" nativeControls={controls} playsInline allowsPictureInPicture={false} />
      {controls ? null : (
        <IconButton
          variant="glass"
          size={36}
          label={muted ? fr.video.soundOn : fr.video.soundOff}
          icon={muted ? <VolumeOff color={colors.text} size={18} /> : <Volume color={colors.text} size={18} />}
          onPress={toggleSound}
          style={styles.sound}
          testID="video-sound"
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { overflow: 'hidden', backgroundColor: colors.primary },
  // explicit size: on the web the <video> element otherwise keeps its default 300 x 150
  fill: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
  sound: { position: 'absolute', right: 10, bottom: 10 },
});
