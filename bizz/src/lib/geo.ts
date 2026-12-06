import * as Location from 'expo-location';

export interface Coords {
  lat: number;
  lng: number;
}

/**
 * Asks for the "while using the app" permission (system dialog the first time) and returns the
 * current position, or null when the user refuses or the position cannot be read.
 * `fresh`: skip the position the phone remembers (a button the person pressed on purpose, maybe after moving).
 */
export async function requestPosition({ fresh = false }: { fresh?: boolean } = {}): Promise<Coords | null> {
  try {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') return null;
    const last = fresh ? null : await Location.getLastKnownPositionAsync({ maxAge: 5 * 60_000 }).catch(() => null);
    const position = last ?? (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
    return { lat: position.coords.latitude, lng: position.coords.longitude };
  } catch {
    return null;
  }
}
