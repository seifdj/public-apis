import { Tabs } from 'expo-router';

import { useAdminOverview } from '@/features/admin/hooks';
import { fr } from '@/i18n/fr';
import { GlassTabBar } from '@/ui';
import { useDesktop } from '@/ui/useDesktop';
import { LayoutDashboard, Megaphone, ShieldCheck, SlidersHorizontal, Users } from '@/ui/icons';

const icons = { overview: LayoutDashboard, users: Users, announce: Megaphone, team: ShieldCheck, settings: SlidersHorizontal };

/** Admin navigation: Vue d'ensemble, Comptes, Annonces, Modération (the team), Réglages. Entered from the profile, left with "Retour à l'app". */
export default function AdminLayout() {
  // on a computer screen the menu is down the left edge (see WebFrame): no bar at the bottom
  const desktop = useDesktop();
  const overview = useAdminOverview().data;
  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={(props) => (desktop ? null : <GlassTabBar {...props} icons={icons} badges={{ team: overview?.pending_appeals || undefined }} />)}>
      <Tabs.Screen name="overview" options={{ title: fr.nav.overview }} />
      <Tabs.Screen name="users" options={{ title: fr.nav.accounts }} />
      <Tabs.Screen name="announce" options={{ title: fr.nav.announce }} />
      <Tabs.Screen name="team" options={{ title: fr.nav.moderation }} />
      <Tabs.Screen name="settings" options={{ title: fr.nav.settings }} />
    </Tabs>
  );
}
