// Google Geocoding API implementation of the Geocoder port.

import type { Geocoder } from "../../domain/ports/geocoder.js";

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

// Google Geocoding API endpoint (JSON output).
const GEOCODE_API_URL = "https://maps.googleapis.com/maps/api/geocode/json";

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
function findAddressPart({ result, type }: { result: GoogleGeocodeResult; type: string }): string {
  return result.address_components.find((c) => c.types.includes(type))?.long_name || "";
}

export const googleGeocoder: Geocoder = {
  async findAddress({ address }) {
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

    return {
      latitude: top.geometry.location.lat,
      longitude: top.geometry.location.lng,
      displayName: top.formatted_address,
      postalCode: findAddressPart({ result: top, type: "postal_code" }),
      country: findAddressPart({ result: top, type: "country" }),
      matchTypes: top.types,
    };
  },

  async findPlace({ latitude, longitude, language }) {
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

    return {
      displayName: top.formatted_address,
      postalCode: findAddressPart({ result: top, type: "postal_code" }),
      country: findAddressPart({ result: top, type: "country" }),
    };
  },
};
