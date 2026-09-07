// server/src/services/geocodeService.ts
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
  address?: {
    postcode?: string;
    country?: string;
  };
}

export async function geocodeAddress(address: string): Promise<GeocodeResult | null> {
  const url = `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=1&q=${encodeURIComponent(address)}`;

  const res = await fetch(url, {
    headers: {
      // Nominatim's usage policy requires a real identifying User-Agent
      "User-Agent": "job-portal-app/1.0 (admin-company-locations)",
    },
  });

  if (!res.ok) throw new Error("Geocoding request failed.");

  const results = (await res.json()) as NominatimResult[];
  if (!results.length) return null;

  const top = results[0];
  return {
    latitude: parseFloat(top.lat),
    longitude: parseFloat(top.lon),
    displayName: top.display_name,
    postalCode: top.address?.postcode || "",
    country: top.address?.country || "",
  };
}