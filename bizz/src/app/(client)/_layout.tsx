import { Tabs } from 'expo-router';

import { useUnreadCounts } from '@/features/messages/hooks';
import { fr } from '@/i18n/fr';
import { GlassTabBar } from '@/ui';
import { Bookmark, Home, MessageCircle, Search, User } from '@/ui/icons';

const icons = { feed: Home, search: Search, favorites: Bookmark, messages: MessageCircle, profile: User };

/**
 * Searcher navigation: Fil, Recherche, Favoris, Messages, Profil. Nothing here is about selling:
 * no publish button. Someone who has a shop goes back to the seller space from the Profil tab.
 */
export default function ClientLayout() {
  const unread = useUnreadCounts().data;
  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={(props) => <GlassTabBar {...props} icons={icons} darkRoutes={['feed']} badges={{ messages: unread?.client || undefined }} />}>
      <Tabs.Screen name="feed" options={{ title: fr.nav.feed }} />
      <Tabs.Screen name="search" options={{ title: fr.nav.search }} />
      <Tabs.Screen name="favorites" options={{ title: fr.nav.favorites }} />
      <Tabs.Screen name="messages" options={{ title: fr.nav.messages }} />
      <Tabs.Screen name="profile" options={{ title: fr.nav.profile }} />
    </Tabs>
  );
}
