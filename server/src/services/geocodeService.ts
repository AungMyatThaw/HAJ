export interface GeocodeResult {
  latitude: number;
  longitude: number;
  displayName: string;
  postalCode: string;
  country: string;
}

// Reverse geocoding: the coordinates come from the user, so we only return the address parts.
export interface ReverseGeocodeResult {
  displayName: string;
  postalCode: string;
  country: string;
}

interface GoogleAddressComponent {
  long_name: string;
  short_name: string;
  types: string[];
}

interface GoogleGeocodeResult {
  formatted_address: string;
  types: string[];
  geometry: { location: { lat: number; lng: number } };
  address_components: GoogleAddressComponent[];
}

interface GoogleGeocodeResponse {
  status: string;
  error_message?: string;
  results: GoogleGeocodeResult[];
}

// Google's names for "country / state / county level" matches
const TOO_VAGUE_TYPES = new Set([
  "country",
  "administrative_area_level_1",
  "administrative_area_level_2",
]);

// Google Geocoding API endpoint (JSON output).
const GEOCODE_API_URL = "https://maps.googleapis.com/maps/api/geocode/json";

// Language used for reverse geocoding when the caller does not give one.
const DEFAULT_LANGUAGE = "en";

// Read the key inside a function (not at the top of the file) so it is
// looked up after dotenv has loaded .env
function getApiKey(): string {
  const apiKey = process.env.GEOCODE_API_KEY;
  if (!apiKey) {
    console.error("GEOCODE_API_KEY is not set in .env");
    throw new Error("Geocoding is not configured.");
  }
  return apiKey;
}

// Returns the long name of the first address part with this type, or "".
function findAddressPart(result: GoogleGeocodeResult, type: string): string {
  return result.address_components.find((c) => c.types.includes(type))?.long_name || "";
}

export class GeocodeTooVagueError extends Error {
  constructor(matchType: string) {
    super(`Location is too vague (matched at "${matchType}" level). Please include a city.`);
    this.name = "GeocodeTooVagueError";
  }
}

export async function geocodeAddress(address: string): Promise<GeocodeResult | null> {
  const apiKey = getApiKey();

  const url = `${GEOCODE_API_URL}?address=${encodeURIComponent(address)}&key=${apiKey}`;

  const res = await fetch(url);
  if (!res.ok) throw new Error("Geocoding request failed.");

  const data = (await res.json()) as GoogleGeocodeResponse;

  // Google returns HTTP 200 even on errors, so check the status field
  if (data.status === "ZERO_RESULTS") return null;
  if (data.status !== "OK") {
    // Log the reason, but never the URL (it contains the key)
    console.error(`Geocoding error: ${data.status} ${data.error_message ?? ""}`);
    throw new Error("Geocoding request failed.");
  }

  const top = data.results[0];
  if (!top) return null;

  const vagueType = top.types.find((t) => TOO_VAGUE_TYPES.has(t));
  if (vagueType) {
    throw new GeocodeTooVagueError(vagueType);
  }

  const postalCode = findAddressPart(top, "postal_code");
  const country = findAddressPart(top, "country");

  return {
    latitude: top.geometry.location.lat,
    longitude: top.geometry.location.lng,
    displayName: top.formatted_address,
    postalCode,
    country,
  };
}

// Coordinates in, address out. Same API and key as geocodeAddress.
// `language` controls the language Google writes the address in. It defaults
// to English; callers pass "ja" for pins in Japan.
export async function reverseGeocode(
  latitude: number,
  longitude: number,
  language = DEFAULT_LANGUAGE
): Promise<ReverseGeocodeResult | null> {
  const apiKey = getApiKey();

  const url = `${GEOCODE_API_URL}?latlng=${latitude},${longitude}&language=${encodeURIComponent(language)}&key=${apiKey}`;

  const res = await fetch(url);
  if (!res.ok) throw new Error("Reverse geocoding request failed.");

  const data = (await res.json()) as GoogleGeocodeResponse;

  if (data.status === "ZERO_RESULTS") return null;
  if (data.status !== "OK") {
    // Log the reason, but never the URL (it contains the key)
    console.error(`Reverse geocoding error: ${data.status} ${data.error_message ?? ""}`);
    throw new Error("Reverse geocoding request failed.");
  }

  const top = data.results[0];
  if (!top) return null;

  const postalCode = findAddressPart(top, "postal_code");
  const country = findAddressPart(top, "country");

  return {
    displayName: top.formatted_address,
    postalCode,
    country,
  };
}