import { Tabs } from 'expo-router';

import { useModerationQueue, useReviewQueue } from '@/features/moderation/hooks';
import { useLinkQueue } from '@/features/links/hooks';
import { fr } from '@/i18n/fr';
import { GlassTabBar } from '@/ui';
import { useDesktop } from '@/ui/useDesktop';
import { Clock, Flag, User } from '@/ui/icons';

const icons = { queue: Flag, history: Clock, accounts: User };

/** Moderator navigation: File, Historique, Comptes. Entered from the profile, left with "Retour à l'app". */
export default function ModerationLayout() {
  // on a computer screen the menu is down the left edge (see WebFrame): no bar at the bottom
  const desktop = useDesktop();
  const queue = useModerationQueue().data;
  const review = useReviewQueue().data;
  const links = useLinkQueue().data;
  // same total as the « N à traiter » title of the queue: reports, publications to validate, links to check
  const waiting = (queue?.length ?? 0) + (review?.length ?? 0) + (links?.length ?? 0);
  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={(props) => (desktop ? null : <GlassTabBar {...props} icons={icons} badges={{ queue: waiting || undefined }} />)}>
      <Tabs.Screen name="queue" options={{ title: fr.nav.queue }} />
      <Tabs.Screen name="history" options={{ title: fr.nav.history }} />
      <Tabs.Screen name="accounts" options={{ title: fr.nav.accounts }} />
    </Tabs>
  );
}
