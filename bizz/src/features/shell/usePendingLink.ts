import * as Linking from 'expo-linking';
import { usePathname, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';

import { type LinkTarget, targetFromUrl, targetPath } from '@/lib/linkRoutes';

/**
 * On the web, the address is read when this file loads: the router rewrites it to "/" as soon as it
 * finds the account is not loaded yet.
 */
const bootUrl = Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.href : null;

/**
 * A link that opens the app while the account is not loaded (cold start, or signed out) used to
 * land on the home screen: protected screens fall back to it. This hook remembers where the link
 * pointed and goes there once `ready` (signed in, profile loaded), even after a sign-up.
 * Links received while the app is open and signed in are handled by the router itself.
 */
export function usePendingLink(ready: boolean) {
  const router = useRouter();
  const pathname = usePathname();
  const [target, setTarget] = useState<LinkTarget | null>(() => targetFromUrl(bootUrl));
  const readyRef = useRef(ready);
  const done = useRef<LinkTarget | null>(null);

  useEffect(() => {
    readyRef.current = ready;
  }, [ready]);

  useEffect(() => {
    if (Platform.OS !== 'web') {
      void Linking.getInitialURL().then((url) => {
        const first = targetFromUrl(url);
        if (first) setTarget(first);
      });
    }
    const subscription = Linking.addEventListener('url', ({ url }) => {
      const next = targetFromUrl(url);
      if (next && !readyRef.current) setTarget(next);
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (!ready || !target || done.current === target) return;
    done.current = target;
    if (pathname === targetPath(target)) return;
    // after the gate has sent the user to their home screen, so the link opens on top of it
    setTimeout(() => router.push(target), 60);
  }, [ready, target, pathname, router]);
}
