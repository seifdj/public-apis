import { StyleSheet, View } from 'react-native';

import { formatDuration } from '@/lib/media';
import { colors, fonts, radius } from '@/theme/theme';
import { Text } from '@/ui';
import { Play } from '@/ui/icons';

/** Small mark on a poster: this publication is a video, and how long it lasts. */
export function VideoBadge({ durationS }: { durationS?: number | null }) {
  return (
    <View style={styles.root} pointerEvents="none">
      <Play color={colors.textOnPrimary} fill={colors.textOnPrimary} size={11} strokeWidth={1} />
      {durationS ? <Text style={styles.text}>{formatDuration(durationS)}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { position: 'absolute', top: 8, left: 8, flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 3, paddingHorizontal: 7, borderRadius: radius.pill, backgroundColor: 'rgba(17, 17, 17, 0.72)' },
  text: { color: colors.textOnPrimary, fontFamily: fonts.bodySemibold, fontSize: 11, lineHeight: 14 },
});
