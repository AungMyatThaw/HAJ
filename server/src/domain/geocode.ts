// Turning addresses into coordinates and back (geocoding).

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

// The address matched only a whole country / state / county, not a city.
export class GeocodeTooVagueError extends Error {
  constructor(matchType: string) {
    super(`Location is too vague (matched at "${matchType}" level). Please include a city.`);
    this.name = "GeocodeTooVagueError";
  }
}
