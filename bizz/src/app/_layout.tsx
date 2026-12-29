import { QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { useGate } from '@/features/account/hooks';
import { AuthProvider } from '@/features/auth/AuthProvider';
import { useClaimsSync } from '@/features/auth/useClaimsSync';
import { queryClient } from '@/lib/queryClient';
import { useAppFonts } from '@/theme/fonts';
import { useInboxRealtime } from '@/features/messages/hooks';
import { LaunchSplash } from '@/features/shell/LaunchSplash';
import { usePendingLink } from '@/features/shell/usePendingLink';
import { usePushNotifications } from '@/features/notifications/usePushNotifications';
import { colors } from '@/theme/theme';
import { WebFrame } from '@/features/shell/WebFrame';
// read at start-up, before any redirection: the address the browser asked for (see `askedTeamPath`)
import '@/config/site';

void SplashScreen.preventAutoHideAsync();
// LaunchSplash draws the same picture underneath and animates it once the native screen is gone
SplashScreen.setOptions({ fade: true, duration: 200 });

function RootNavigator({ fontsReady }: { fontsReady: boolean }) {
  const { state, profile } = useGate();
  useClaimsSync(profile);
  useInboxRealtime();
  usePendingLink(state === 'client' || state === 'seller');
  usePushNotifications(state === 'needsShop' || state === 'client' || state === 'seller');
  const ready = fontsReady && state !== 'loading';

  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);

  const signedIn = state === 'needsShop' || state === 'client' || state === 'seller';
  // the moderator space is not a mode: it is entered from the profile; the server checks the rights again on every call
  const staff = signedIn && !!profile && (profile.is_moderator || profile.is_admin);
  return (
    <>
      {fontsReady ? (
        <WebFrame>
          <Navigator state={state} staff={staff} isAdmin={!!profile?.is_admin} />
        </WebFrame>
      ) : null}
      <LaunchSplash ready={ready} />
    </>
  );
}

function Navigator({ state, staff, isAdmin }: { state: ReturnType<typeof useGate>['state']; staff: boolean; isAdmin: boolean }) {
  const signedIn = state === 'needsShop' || state === 'client' || state === 'seller';
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
      {/* `index` decides where to go; a screen whose guard turns false falls back to it. */}
      <Stack.Screen name="index" />
      <Stack.Protected guard={state === 'signedOut'}>
        <Stack.Screen name="(onboarding)" />
      </Stack.Protected>
      <Stack.Protected guard={state === 'needsProfile'}>
        <Stack.Screen name="profile-setup" />
      </Stack.Protected>
      <Stack.Protected guard={state === 'deleted'}>
        <Stack.Screen name="account-deleted" />
      </Stack.Protected>
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="(client)" />
        <Stack.Screen name="(seller)" />
        <Stack.Screen name="open-shop" />
        <Stack.Screen name="verify-phone" />
        <Stack.Screen name="publish" options={{ presentation: 'modal' }} />
        <Stack.Screen name="publish-more" options={{ presentation: 'modal' }} />
        <Stack.Screen name="post/[id]/index" />
        <Stack.Screen name="post/[id]/edit" />
        <Stack.Screen name="shop/[slug]" />
        <Stack.Screen name="shop-edit" />
        <Stack.Screen name="shop-delivery" />
        <Stack.Screen name="shop-hours" />
        <Stack.Screen name="shop-studio" />
        <Stack.Screen name="blocked" />
        <Stack.Screen name="search-results" />
        <Stack.Screen name="eat" />
        <Stack.Screen name="alerts" />
        <Stack.Screen name="conversation/[id]" />
        <Stack.Screen name="notifications" />
        <Stack.Screen name="story/[id]" options={{ presentation: 'modal' }} />
        <Stack.Screen name="p/[id]" />
        <Stack.Screen name="s/[slug]" />
        <Stack.Screen name="decisions" />
        <Stack.Screen name="favorites" />
        <Stack.Screen name="referral" />
      </Stack.Protected>
      <Stack.Protected guard={staff}>
        <Stack.Screen name="(moderation)" />
        <Stack.Screen name="moderation-report/[id]" />
      </Stack.Protected>
      <Stack.Protected guard={signedIn && isAdmin}>
        <Stack.Screen name="(admin)" />
        <Stack.Screen name="admin-moderator" />
        <Stack.Screen name="admin-categories" />
        <Stack.Screen name="admin-keywords" />
        <Stack.Screen name="admin-user/[id]" />
      </Stack.Protected>
      {/* the team's entrance: open to anyone, it only shows the doors an account may use */}
      <Stack.Screen name="equipe" />
      <Stack.Screen name="legal/[doc]" options={{ presentation: 'modal' }} />
      <Stack.Screen name="(gallery)" />
    </Stack>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useAppFonts();
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <AuthProvider>
            <StatusBar style="dark" />
            <RootNavigator fontsReady={fontsLoaded || !!fontError} />
          </AuthProvider>
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
