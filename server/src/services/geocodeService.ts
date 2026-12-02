// Geocoding use cases. The web API call lives in infrastructure/google/geocoder.ts.

import {
  GeocodeTooVagueError,
  type GeocodeResult,
  type ReverseGeocodeResult,
} from "../domain/geocode.js";
import { geocoder } from "../domain/ports/geocoder.js";

export { GeocodeTooVagueError };
export type { GeocodeResult, ReverseGeocodeResult };

// Google's names for "country / state / county level" matches
const TOO_VAGUE_TYPES = new Set([
  "country",
  "administrative_area_level_1",
  "administrative_area_level_2",
]);

// Language used for reverse geocoding when the caller does not give one.
const DEFAULT_LANGUAGE = "en";

export async function geocodeAddress(address: string): Promise<GeocodeResult | null> {
  const match = await geocoder.get().findAddress({ address });
  if (!match) return null;

  const vagueType = match.matchTypes.find((t) => TOO_VAGUE_TYPES.has(t));
  if (vagueType) {
    throw new GeocodeTooVagueError(vagueType);
  }

  return {
    latitude: match.latitude,
    longitude: match.longitude,
    displayName: match.displayName,
    postalCode: match.postalCode,
    country: match.country,
  };
}

// Coordinates in, address out. Same API and key as geocodeAddress.
// `language` controls the language Google writes the address in. It defaults
// to English; callers pass "ja" for pins in Japan.
export async function reverseGeocode({
  latitude,
  longitude,
  language = DEFAULT_LANGUAGE,
}: {
  latitude: number;
  longitude: number;
  language?: string;
}): Promise<ReverseGeocodeResult | null> {
  return geocoder.get().findPlace({ latitude, longitude, language });
}
