import { Platform, useWindowDimensions } from 'react-native';

/** From this width on, a browser window is a computer's, not a phone's. */
export const DESKTOP_WIDTH = 900;

/** True in a browser window as wide as a computer screen. Always false in the installed app. */
export function useDesktop(): boolean {
  const { width } = useWindowDimensions();
  return Platform.OS === 'web' && width >= DESKTOP_WIDTH;
}
