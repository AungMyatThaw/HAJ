export interface GeocodeResult {
  latitude: number;
  longitude: number;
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

export class GeocodeTooVagueError extends Error {
  constructor(matchType: string) {
    super(`Location is too vague (matched at "${matchType}" level). Please include a city.`);
    this.name = "GeocodeTooVagueError";
  }
}

export async function geocodeAddress(address: string): Promise<GeocodeResult | null> {
  // Read the key inside the function (not at the top of the file) so it is
  // looked up after dotenv has loaded .env
  const apiKey = process.env.GEOCODE_API_KEY;
  if (!apiKey) {
    console.error("GEOCODE_API_KEY is not set in .env");
    throw new Error("Geocoding is not configured.");
  }

  const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(address)}&key=${apiKey}`;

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

  const postalCode =
    top.address_components.find((c) => c.types.includes("postal_code"))?.long_name || "";
  const country =
    top.address_components.find((c) => c.types.includes("country"))?.long_name || "";

  return {
    latitude: top.geometry.location.lat,
    longitude: top.geometry.location.lng,
    displayName: top.formatted_address,
    postalCode,
    country,
  };
}