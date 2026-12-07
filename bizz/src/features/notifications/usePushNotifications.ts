import Constants, { ExecutionEnvironment } from 'expo-constants';
import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { notificationTarget } from '@/features/notifications/api';
import { supabase } from '@/lib/supabase';

/**
 * Push needs the installed app: Expo Go no longer delivers remote notifications, and the web has
 * none. There, this file does nothing and the module is never loaded; notifications still show in
 * the app (realtime badges and the Notifications screen).
 */
const supported = Platform.OS !== 'web' && Constants.executionEnvironment !== ExecutionEnvironment.StoreClient;

let registeredToken: string | null = null;

/** Called on sign-out: this phone stops receiving the pushes of the account that leaves. */
export async function unregisterPush(): Promise<void> {
  if (!registeredToken) return;
  const token = registeredToken;
  registeredToken = null;
  await supabase.from('device_tokens').delete().eq('expo_token', token);
}

/**
 * Once signed in: asks for the permission, registers this phone, and opens the right screen when a
 * notification is tapped (app open, in the background, or launched by the tap).
 */
export function usePushNotifications(signedIn: boolean) {
  const router = useRouter();
  useEffect(() => {
    if (!supported || !signedIn) return;
    let subscription: { remove: () => void } | undefined;
    let cancelled = false;
    const open = (data: unknown) => {
      const target = notificationTarget(data);
      if (target && !cancelled) router.push(target);
    };
    void (async () => {
      const Notifications = await import('expo-notifications');
      const Device = await import('expo-device');
      Notifications.setNotificationHandler({
        handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
      });
      if (Platform.OS === 'android') {
        await Notifications.setNotificationChannelAsync('default', { name: 'Bizz', importance: Notifications.AndroidImportance.HIGH });
      }
      subscription = Notifications.addNotificationResponseReceivedListener((response) => open(response.notification.request.content.data));
      const launchedBy = Notifications.getLastNotificationResponse();
      if (launchedBy) open(launchedBy.notification.request.content.data);

      // The push token needs a real device and the EAS project id (set by `eas init`).
      const extra = Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined;
      const projectId = extra?.eas?.projectId ?? Constants.easConfig?.projectId;
      if (!Device.isDevice || !projectId) return;
      let { status } = await Notifications.getPermissionsAsync();
      if (status !== 'granted') status = (await Notifications.requestPermissionsAsync()).status;
      if (status !== 'granted' || cancelled) return;
      const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
      const { error } = await supabase.rpc('register_device_token', { p_token: token, p_platform: Platform.OS === 'ios' ? 'ios' : 'android' });
      if (!error) registeredToken = token;
    })().catch(() => {
      // no push on this device: the app works the same, notifications stay in-app
    });
    return () => {
      cancelled = true;
      subscription?.remove();
    };
  }, [signedIn, router]);
}

export const pushSupported = supported;
