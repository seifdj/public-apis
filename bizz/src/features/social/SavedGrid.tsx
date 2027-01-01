import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { PostTile } from '@/features/posts/PostTile';
import { PostPreviewLink } from '@/features/preview/PreviewLinks';
import { useSavedPosts } from '@/features/social/hooks';
import { fr } from '@/i18n/fr';
import { colors, spacing } from '@/theme/theme';
import { EmptyState, LoadingShapes } from '@/ui';
import { Bookmark } from '@/ui/icons';

/** The articles I saved, as a grid. */
export function SavedGrid() {
  const router = useRouter();
  const query = useSavedPosts();
  const posts = query.data ?? [];
  const rows: (typeof posts)[] = [];
  for (let i = 0; i < posts.length; i += 3) rows.push(posts.slice(i, i + 3));

  if (query.isPending) return <LoadingShapes kind="grid" columns={3} />;
  if (posts.length === 0)
    return (
      <EmptyState
        icon={<Bookmark color={colors.primary} size={28} />}
        title={fr.library.savedEmpty.title}
        description={fr.library.savedEmpty.body}
        actionLabel={fr.library.explore}
        onAction={() => router.push('/(client)/feed')}
      />
    );
  return (
    <View style={styles.grid} testID="saved-grid">
      {rows.map((row, i) => (
        <View key={i} style={styles.row}>
          {row.map((post) => (
            <PostPreviewLink key={post.id} id={post.id} title={post.title}>
              <PostTile post={post} />
            </PostPreviewLink>
          ))}
          {Array.from({ length: 3 - row.length }, (_, k) => (
            <View key={`pad-${k}`} style={styles.flex} />
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { gap: spacing.sm },
  row: { flexDirection: 'row', gap: spacing.sm },
  flex: { flex: 1 },
});
