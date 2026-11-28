import { BarlowCondensed_700Bold, BarlowCondensed_800ExtraBold_Italic } from '@expo-google-fonts/barlow-condensed';
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, Inter_800ExtraBold } from '@expo-google-fonts/inter';
import { useFonts } from 'expo-font';

export const fontMap = {
  BarlowCondensed_700Bold,
  BarlowCondensed_800ExtraBold_Italic,
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  Inter_800ExtraBold,
};

/** Loads every font face used by `theme.fonts`. Returns [loaded, error]. */
export function useAppFonts() {
  return useFonts(fontMap);
}
