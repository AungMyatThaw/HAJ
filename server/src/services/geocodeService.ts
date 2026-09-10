export interface GeocodeResult {
  latitude: number;
  longitude: number;
  displayName: string;
  postalCode: string;
  country: string;
}

interface NominatimResult {
  lat: string;
  lon: string;
  display_name: string;
  addresstype?: string;
  address?: {
    postcode?: string;
    country?: string;
  };
}

const TOO_VAGUE_TYPES = new Set(["country", "state", "region", "county"]);

export class GeocodeTooVagueError extends Error {
  constructor(matchType: string) {
    super(`Location is too vague (matched at "${matchType}" level). Please include a city.`);
    this.name = "GeocodeTooVagueError";
  }
}

export async function geocodeAddress(address: string): Promise<GeocodeResult | null> {
  const url = `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=1&q=${encodeURIComponent(address)}`;

  const res = await fetch(url, {
    headers: {
      "User-Agent": "job-portal-app/1.0 (admin-company-locations)",
    },
  });

  if (!res.ok) throw new Error("Geocoding request failed.");

  const results = (await res.json()) as NominatimResult[];
  if (!results.length) return null;

  const top = results[0];

  if (top.addresstype && TOO_VAGUE_TYPES.has(top.addresstype)) {
    throw new GeocodeTooVagueError(top.addresstype);
  }

  return {
    latitude: parseFloat(top.lat),
    longitude: parseFloat(top.lon),
    displayName: top.display_name,
    postalCode: top.address?.postcode || "",
    country: top.address?.country || "",
  };
}