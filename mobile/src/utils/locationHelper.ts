import * as Location from 'expo-location';

export type LocationLookupResult =
  | {
      ok: true;
      addressLine: string;
      latitude: number;
      longitude: number;
    }
  | {
      ok: false;
      error: string;
    };

/**
 * Request foreground location permission, fetch GPS coordinates, and reverse-geocode a street address.
 */
export async function detectCurrentAddress(): Promise<LocationLookupResult> {
  try {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') {
      return {
        ok: false,
        error: 'Joylashuvni aniqlash uchun ruxsat berilmadi',
      };
    }

    const pos = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Balanced,
    });
    const { latitude, longitude } = pos.coords;

    let addressLine = '';
    try {
      const places = await Location.reverseGeocodeAsync({
        latitude,
        longitude,
      });
      const first = places[0];
      if (first) {
        const streetPart = [first.street, first.streetNumber]
          .filter(Boolean)
          .join(' ')
          .trim();
        const parts = [
          first.city || first.subregion || first.district,
          streetPart || first.name,
        ].filter((part): part is string => Boolean(part && part.trim()));
        addressLine = Array.from(new Set(parts)).join(', ');
      }
    } catch {
      // Fallback below when offline or geocoder unavailable (e.g. Web / some emulators)
    }

    if (!addressLine) {
      addressLine = `GPS: ${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
    }

    return {
      ok: true,
      addressLine,
      latitude,
      longitude,
    };
  } catch {
    return {
      ok: false,
      error: 'Joriy joylashuvni aniqlab bo‘lmadi',
    };
  }
}
