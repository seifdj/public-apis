import { Tabs } from 'expo-router';

import { useModerationQueue } from '@/features/moderation/hooks';
import { fr } from '@/i18n/fr';
import { GlassTabBar } from '@/ui';
import { Clock, Flag, User } from '@/ui/icons';

const icons = { queue: Flag, history: Clock, accounts: User };

/** Moderator navigation: File, Historique, Comptes. Entered from the profile, left with "Retour à l'app". */
export default function ModerationLayout() {
  const queue = useModerationQueue().data;
  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={(props) => <GlassTabBar {...props} icons={icons} badges={{ queue: queue?.length || undefined }} />}>
      <Tabs.Screen name="queue" options={{ title: fr.nav.queue }} />
      <Tabs.Screen name="history" options={{ title: fr.nav.history }} />
      <Tabs.Screen name="accounts" options={{ title: fr.nav.accounts }} />
    </Tabs>
  );
}
