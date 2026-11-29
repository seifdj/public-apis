import { Tabs, useRouter } from 'expo-router';
import { NavMessages, NavPosts, NavShop, NavSpace } from '@/ui/icons';

import { useUnreadCounts } from '@/features/messages/hooks';
import { fr } from '@/i18n/fr';
import { GlassTabBar } from '@/ui';

const icons = { dashboard: NavSpace, posts: NavPosts, messages: NavMessages, shop: NavShop };

/** Seller navigation: Espace, Publications, (+ Publier), Messages, Boutique. */
export default function SellerLayout() {
  const router = useRouter();
  const unread = useUnreadCounts().data;
  return (
    <Tabs
      screenOptions={{ headerShown: false }}
      tabBar={(props) => <GlassTabBar {...props} icons={icons} badges={{ messages: unread?.seller || undefined }} centerAction={{ label: fr.nav.publish, onPress: () => router.push('/publish') }} />}
    >
      <Tabs.Screen name="dashboard" options={{ title: fr.nav.dashboard }} />
      <Tabs.Screen name="posts" options={{ title: fr.nav.posts }} />
      <Tabs.Screen name="messages" options={{ title: fr.nav.messages }} />
      <Tabs.Screen name="shop" options={{ title: fr.nav.shop }} />
    </Tabs>
  );
}
