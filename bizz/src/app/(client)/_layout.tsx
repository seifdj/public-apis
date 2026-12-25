import { Tabs } from 'expo-router';

import { useUnreadCounts } from '@/features/messages/hooks';
import { fr } from '@/i18n/fr';
import { GlassTabBar } from '@/ui';
import { NavHome, NavMessages, NavProfile, NavSearch, NavTop } from '@/ui/icons';

const icons = { feed: NavHome, top: NavTop, messages: NavMessages, profile: NavProfile };

/**
 * Searcher navigation: Accueil, Top, (Recherche), Messages, Profil. The raised button in the middle is
 * the search, the first thing a searcher is here for; nothing in this bar is about selling.
 * `search` is a tab like the others, only drawn in the middle instead of in the row.
 */
export default function ClientLayout() {
  const unread = useUnreadCounts().data;
  return (
    <Tabs
      screenOptions={{ headerShown: false }}
      // the home is a dark, full-screen reel: its bar is dark too
      tabBar={(props) => <GlassTabBar {...props} icons={icons} darkRoutes={['feed']} badges={{ messages: unread?.client || undefined }} centerAction={{ label: fr.nav.search, icon: NavSearch, route: 'search' }} />}
    >
      <Tabs.Screen name="feed" options={{ title: fr.nav.feed }} />
      <Tabs.Screen name="top" options={{ title: fr.nav.top }} />
      <Tabs.Screen name="search" options={{ title: fr.nav.search }} />
      <Tabs.Screen name="messages" options={{ title: fr.nav.messages }} />
      <Tabs.Screen name="profile" options={{ title: fr.nav.profile }} />
    </Tabs>
  );
}
