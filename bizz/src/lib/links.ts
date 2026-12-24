import * as Linking from 'expo-linking';
import { Platform } from 'react-native';

/**
 * Links shared outside the app. With a web domain (EXPO_PUBLIC_LINK_BASE, e.g. https://bizz.example)
 * they are normal https links that open the app or, without it, the store page. Until the domain
 * exists they are app links: bizz://... in an installed build, exp://... in Expo Go.
 */
const base = (process.env.EXPO_PUBLIC_LINK_BASE ?? '').replace(/\/+$/, '') || null;

export const hasWebLinks = base !== null;
export const postLink = (id: string): string => (base ? `${base}/p/${id}` : Linking.createURL(`/post/${id}`));
export const shopLink = (slug: string): string => (base ? `${base}/s/${slug}` : Linking.createURL(`/shop/${slug}`));

/** Opens the phone's map on an address: Plans on an iPhone, Google Maps elsewhere. The city is added when known. */
export function mapLink(address: string, city?: string | null): string {
  const query = encodeURIComponent([address.trim(), city?.trim()].filter(Boolean).join(', '));
  return Platform.OS === 'ios' ? `https://maps.apple.com/?q=${query}` : `https://www.google.com/maps/search/?api=1&query=${query}`;
}

/** Short form for display under a QR code: no scheme, no long host. */
export function displayLink(link: string): string {
  return link.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '').replace(/^[^/]*\/--\//, '');
}
